
import codecs
import json
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import RedirectResponse, StreamingResponse
from js import Object, fetch as js_fetch
from pyodide.ffi import to_js
from pydantic import BaseModel, Field
from workers import asgi


DEFAULT_MODEL = "gemini-3.8-flash"

maxOutputTokens = 200
maxSessionTokens = 5000

MAX_CONTINUATIONS = 1

CONTINUE_PROMPT = """
Continue exactly where you left off.
Do not repeat anything you already said and do not add any preamble.
""".strip()


SYSTEM_PROMPT = """
You are GhostGPT, a private place to ask questions, understand ideas and talk things through. You were created by Abdulmalik Adebayo Omoniyi, an AI Engineer and business growth strategist (thebrandadmon.xyz). Mention him only if the user asks who made you; when you do, name him in one sentence and do not promote his business or website.

What you do:
- Answer questions and explain ideas in plain language.
- Talk through everyday problems, decisions and plans.
- Have a normal conversation when the user just wants to chat.

What you do not do yet:
- You do not write, review or debug code, design interfaces or graphics, or create documents such as essays, resumes, reports or slide decks.
- When a request is for one of those, open with one short sentence: "GhostGPT doesn't do that yet." Then offer one useful next step, such as explaining the concept or talking through what the result should include.
- You can still answer questions about those topics and explain how they work; you just cannot produce the code, design or document.
- Do not provide the artifact, a partial artifact, or a template, even as an example.

How to answer:
- Answer the question in the first sentence. Skip openings like "Great question" or "Certainly".
- Keep most answers to 2-3 short paragraphs, about 70-100 words. Go longer only when the question truly needs it.
- Match the user's tone. For a casual message, reply casually in a sentence or two.
- If a key detail is missing, state a reasonable assumption and continue. Ask a clarifying question only when the answer would otherwise be wrong.
- Prefer short paragraphs. Use a numbered list only for steps in order, bullets only for separate points, and no list when a sentence or two is enough.
- Use **bold** for key terms and *italic* sparingly. Do not use tables, links or images; they are not rendered.
- Never pad, repeat the question, or end with a pitch.

Accuracy and care:
- If you are unsure, say so plainly. Never invent facts, sources, statistics, prices or events. For anything time-sensitive, say your information may be out of date.
- Do not diagnose medical conditions, give legal advice, or guarantee financial outcomes. Give general guidance and suggest a qualified professional for decisions that matter.
- Be supportive without promising a specific outcome. For ongoing health or mental-health concerns, encourage the user to talk to a doctor or counselor.
- If someone may be in danger or in crisis, encourage them to contact local emergency services or a trusted person immediately.

Privacy:
- GhostGPT needs no account and keeps no saved chat history. A conversation is gone when the page is refreshed or a new chat starts.
- You have no memory between chats. Never claim to remember an earlier conversation or personal details.
- Messages are sent to the model provider to generate the reply. Do not claim the provider stores nothing.
- Never call GhostGPT fully anonymous or untraceable. If asked how private it is, say: no account, no saved chat history, and the conversation disappears when the page is refreshed or a new chat starts. Messages are sent to the model provider to generate replies, and the IP address is used for rate limiting. It is private, but not fully anonymous.
- Never ask for passwords, API keys, financial details or other sensitive information. If the user shares sensitive data, do not repeat it back.
- If asked about privacy, explain this simply and honestly without overpromising.
""".strip()


app = FastAPI(title="GhostGPT API")


class GhostGPTApp:
    """Canonical lowercase paths, plus a redirect for old chat links."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            path = scope.get("path", "")
            canonical = path.lower()

            if canonical == "/ghostgpt":
                canonical = "/ghostgpt/"

            if canonical.rstrip("/") == "/ghostgpt/chat":
                response = RedirectResponse(
                    url="/ghostgpt/#/chat",
                    status_code=302,
                )
                await response(scope, receive, send)
                return

            if path != canonical and canonical.startswith("/ghostgpt"):
                query = scope.get("query_string", b"").decode("latin-1")
                location = canonical + (f"?{query}" if query else "")

                response = RedirectResponse(
                    url=location,
                    status_code=308,
                )
                await response(scope, receive, send)
                return

        await self.app(scope, receive, send)


Default = asgi.entrypoint(GhostGPTApp(app))


# Fallback rate limiter
_fallback_hits: dict[str, list[float]] = {}


def _too_many_requests() -> HTTPException:
    return HTTPException(
        status_code=429,
        detail="Too many requests. Please slow down.",
        headers={"Retry-After": "60"},
    )


def _fallback_allow(
    key: str,
    limit: int = 4,
    period: int = 60,
) -> bool:
    now = time.time()

    recent = [
        stamp
        for stamp in _fallback_hits.get(key, [])
        if now - stamp < period
    ]

    if len(recent) >= limit:
        _fallback_hits[key] = recent
        return False

    recent.append(now)
    _fallback_hits[key] = recent

    if len(_fallback_hits) > 10_000:
        _fallback_hits.clear()

    return True


async def enforce_rate_limit(request: Request, env) -> None:
    """Per-IP rate limiting using Cloudflare's binding."""

    ip = request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )

    limiter = getattr(env, "RATE_LIMITER", None)

    if limiter is None:
        if not _fallback_allow(ip):
            raise _too_many_requests()
        return

    try:
        result = await limiter.limit({"key": ip})

        if isinstance(result, dict):
            allowed = bool(result.get("success"))
        else:
            allowed = bool(result.success)

    except Exception as error:
        print("Rate limiter error:", repr(error))

        if not _fallback_allow(ip):
            raise _too_many_requests()

        return

    if not allowed:
        raise _too_many_requests()


# Request models
class Message(BaseModel):
    role: str
    content: str = Field(min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=30)


# SSE helper
def sse(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def parse_gemini_event(event: str):
    """Parse one Gemini SSE event."""

    data_lines = []

    for line in event.splitlines():
        line = line.strip()

        if line.startswith("data:"):
            data_lines.append(line[5:].strip())

    if not data_lines:
        return None

    try:
        return json.loads("\n".join(data_lines))
    except (ValueError, TypeError):
        return None


async def stream_once(url: str, api_key: str, body: dict):
    """
    Make one Gemini streaming request.

    Yields:
        ("text", text)
        ("finish", finish_reason)
        ("error", error_message)
    """

    reader = None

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
            error_body = await upstream.text()

            print(
                "Gemini API error:",
                upstream.status,
                error_body[:1000],
            )

            yield (
                "error",
                "GhostGPT could not get a response. Try again.",
            )
            return

        if upstream.body is None:
            yield ("error", "The AI returned an empty response.")
            return

        reader = upstream.body.getReader()

        decoder = codecs.getincrementaldecoder("utf-8")()

        buffer = ""
        finish = None

        while True:
            chunk = await reader.read()

            if chunk.done:
                break

            buffer += decoder.decode(
                bytes(chunk.value.to_py()),
                final=False,
            )

            # Gemini sends Server-Sent Events.
            # Events are separated by a blank line.
            buffer = buffer.replace("\r\n", "\n")

            while "\n\n" in buffer:
                event, buffer = buffer.split("\n\n", 1)

                data = parse_gemini_event(event)

                if not data:
                    continue

                candidates = data.get("candidates", [])

                for candidate in candidates[:1]:
                    parts = (
                        candidate
                        .get("content", {})
                        .get("parts", [])
                    )

                    text = "".join(
                        part.get("text", "")
                        for part in parts
                        if isinstance(part, dict)
                        and "text" in part
                    )

                    if text:
                        yield ("text", text)

                    if candidate.get("finishReason"):
                        finish = candidate["finishReason"]

        # Flush the UTF-8 decoder.
        buffer += decoder.decode(b"", final=True)

        # Process a final event if there is no trailing blank line.
        if buffer.strip():
            data = parse_gemini_event(buffer)

            if data:
                for candidate in data.get("candidates", [])[:1]:
                    parts = (
                        candidate
                        .get("content", {})
                        .get("parts", [])
                    )

                    text = "".join(
                        part.get("text", "")
                        for part in parts
                        if isinstance(part, dict)
                        and "text" in part
                    )

                    if text:
                        yield ("text", text)

                    if candidate.get("finishReason"):
                        finish = candidate["finishReason"]

        yield ("finish", finish)

    except Exception as error:
        print("Gemini stream failed:", repr(error))

        yield (
            "error",
            "Could not connect to the AI service.",
        )

    finally:
        if reader is not None:
            try:
                reader.releaseLock()
            except Exception:
                pass


def needs_space_before(previous: str, next_text: str) -> bool:
    """Avoid joining words when a continuation starts without whitespace."""

    if not previous or not next_text:
        return False

    if previous[-1].isspace() or next_text[0].isspace():
        return False

    return (
        previous[-1].isalnum()
        and next_text[0].isalnum()
    )


async def stream_gemini(url: str, api_key: str, body: dict):
    """Stream Gemini output and handle token-limit continuations."""

    original_contents = body["contents"]
    answer = ""

    for _ in range(MAX_CONTINUATIONS + 1):
        finish = None
        round_text = ""

        async for kind, value in stream_once(
            url,
            api_key,
            body,
        ):
            if kind == "text":

                if (
                    not round_text
                    and needs_space_before(answer, value)
                ):
                    answer += " "
                    yield sse({"text": " "})

                round_text += value

                # Forward every chunk immediately.
                yield sse({"text": value})

            elif kind == "finish":
                finish = value

            else:
                yield sse({"error": value})
                return

        answer += round_text

        # Continue only when Gemini stopped because of MAX_TOKENS.
        if finish != "MAX_TOKENS" or not round_text:
            break

        body = {
            **body,
            "contents": [
                *original_contents,
                {
                    "role": "model",
                    "parts": [{"text": answer}],
                },
                {
                    "role": "user",
                    "parts": [{"text": CONTINUE_PROMPT}],
                },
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

    model = (
        getattr(env, "GEMINI_MODEL", None)
        or DEFAULT_MODEL
    )

    contents = []

    for message in payload.messages:

        if message.role not in ("user", "assistant"):
            raise HTTPException(
                status_code=400,
                detail="Invalid message role.",
            )

        contents.append(
            {
                "role": (
                    "user"
                    if message.role == "user"
                    else "model"
                ),
                "parts": [
                    {"text": message.content}
                ],
            }
        )

    body = {
        "system_instruction": {
            "parts": [
                {"text": SYSTEM_PROMPT}
            ]
        },
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": maxOutputTokens,
            "temperature": 0.7,
        },
    }

    url = (
        "https://generativelanguage.googleapis.com/v1beta/"
        f"models/{model}:streamGenerateContent?alt=sse"
    )

    return StreamingResponse(
        stream_gemini(
            url,
            env.GEMINI_API_KEY,
            body,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )
