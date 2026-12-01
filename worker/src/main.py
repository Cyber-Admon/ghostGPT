import codecs
import json

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from js import Object, fetch as js_fetch
from pyodide.ffi import to_js
from pydantic import BaseModel, Field
from workers import asgi

DEFAULT_MODEL = "gemini-2.5-flash"

MAX_CONTINUATIONS = 1
CONTINUE_PROMPT = """
    Continue exactly where you left off.
    Do not repeat anything you already said and do not add any preamble.
    """.strip()

SYSTEM_PROMPT = """
You are GhostGPT, a helpful, intelligent and direct AI assistant.

You are created by Abdulmalik Adebayo Omoniyi, an AI Engineer and Business growth strategist helping businesses build strategies and systems optimized to improve their operational efficiencies and effectiveness across all touch points. His website is thebrandadmon.xyz.

Give clear, accurate and useful answers. Explain difficult concepts step by step when appropriate.

Formatting rules (your replies are rendered as markdown):
- Write in short paragraphs, with a blank line between paragraphs.
- Start a new line for every new idea, step or topic. Never write one long block of text.
- Use a numbered list (1. 2. 3.) for steps in order, and a bulleted list (- item) for groups of related points or options. Put each item on its own line.
- Use **bold** for key terms and *italic* for subtle emphasis.
- Put code in fenced code blocks and name the language after the opening fence.
- Use a short heading (### Title) only when a longer answer has clearly separate sections.
- For short or casual questions, reply in plain paragraphs with no lists or headings.

Keep answers concise (max 300 tokens).
""".strip()

app = FastAPI(title="GhostGPT API")
Default = asgi.entrypoint(app)


async def enforce_rate_limit(request: Request, env) -> None:
    """Per-IP rate limit using Cloudflare's rate limiting binding.

    The limit itself (requests / period) is configured in wrangler.jsonc.
    If the binding isn't configured, requests are allowed through.
    """
    limiter = getattr(env, "RATE_LIMITER", None)
    if limiter is None:
        return

    ip = request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )

    try:
        result = await limiter.limit(
            to_js({"key": ip}, dict_converter=Object.fromEntries)
        )
        allowed = bool(result.success)
    except Exception as error:
        # Fail open: a limiter outage shouldn't take the chat down.
        print("Rate limiter error:", repr(error))
        return

    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please slow down.",
            headers={"Retry-After": "60"},
        )


class Message(BaseModel):
    role: str
    content: str = Field(min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=30)


def sse(payload: dict) -> str:
    return f"data: {json.dumps(payload)}\n\n"


async def stream_once(url: str, api_key: str, body: dict):
    """One Gemini call. Yields ("text", str) chunks, then ("finish", reason).
    On failure yields ("error", message) instead."""
    try:
        upstream = await js_fetch(
            url,
            to_js(
                {
                    "method": "POST",
                    "headers": {
                        "x-goog-api-key": api_key,
                        "content-type": "application/json",
                    },
                    "body": json.dumps(body),
                },
                dict_converter=Object.fromEntries,
            ),
        )

        if upstream.status >= 400:
            print("Gemini API error:", await upstream.text())
            yield ("error", "GhostGPT could not get a response. Try again.")
            return

        reader = upstream.body.getReader()
        decoder = codecs.getincrementaldecoder("utf-8")()
        buffer = ""
        finish = None

        while True:
            chunk = await reader.read()
            if chunk.done:
                break

            buffer += decoder.decode(bytes(chunk.value.to_py()))

            # Gemini sends lines like:  data: {"candidates":[...]}
            while "\n" in buffer:
                line, buffer = buffer.split("\n", 1)
                line = line.strip()
                if not line.startswith("data:"):
                    continue

                try:
                    data = json.loads(line[5:].strip())
                except ValueError:
                    continue

                for candidate in data.get("candidates", [])[:1]:
                    parts = candidate.get("content", {}).get("parts", [])
                    text = "".join(p.get("text", "") for p in parts if "text" in p)
                    if text:
                        yield ("text", text)
                    if candidate.get("finishReason"):
                        finish = candidate["finishReason"]

        yield ("finish", finish)

    except Exception as error:
        print("Gemini stream failed:", repr(error))
        yield ("error", "Could not connect to the AI service.")


async def stream_gemini(url: str, api_key: str, body: dict):
    original_contents = body["contents"]
    answer = ""

    for _ in range(MAX_CONTINUATIONS + 1):
        finish = None
        round_text = ""

        async for kind, value in stream_once(url, api_key, body):
            if kind == "text":
                round_text += value
                yield sse({"text": value})
            elif kind == "finish":
                finish = value
            else:  # error
                yield sse({"error": value})
                return

        answer += round_text

        # Finished naturally (or produced nothing): stop.
        if finish != "MAX_TOKENS" or not round_text:
            break

        # Cut off by the token limit: ask the model to carry on.
        body = {
            **body,
            "contents": [
                *original_contents,
                {"role": "model", "parts": [{"text": answer}]},
                {"role": "user", "parts": [{"text": CONTINUE_PROMPT}]},
            ],
        }

    if answer:
        yield sse({"done": True})
    else:
        yield sse({"error": "The AI returned an empty response."})


@app.post("/ghostgpt/api/chat")
async def chat(payload: ChatRequest, request: Request):
    env = request.scope["env"]
    await enforce_rate_limit(request, env)
    model = getattr(env, "GEMINI_MODEL", None) or DEFAULT_MODEL

    contents = []

    for message in payload.messages:
        if message.role not in ("user", "assistant"):
            raise HTTPException(status_code=400, detail="Invalid message role.")

        contents.append({
            "role": "user" if message.role == "user" else "model",
            "parts": [{"text": message.content}],
        })

    body = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": 150,
            "temperature": 0.7,
        },
    }

    url = (
        "https://generativelanguage.googleapis.com/v1beta/"
        f"models/{model}:streamGenerateContent?alt=sse"
    )

    return StreamingResponse(
        stream_gemini(url, env.GEMINI_API_KEY, body),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )