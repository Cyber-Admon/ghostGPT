
import codecs
import json
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import RedirectResponse, StreamingResponse
from js import AbortSignal, Object, fetch as js_fetch
from pyodide.ffi import to_js
from pydantic import BaseModel, Field
from workers import asgi

from chat_service import stream_chat


DEFAULT_MODEL = "gemini-3.8-flash"

maxOutputTokens = 200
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


async def stream_chunks(url: str, api_key: str, body: dict):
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
    if not upstream.ok:
        raise RuntimeError(f"Gemini HTTP {upstream.status}")
    if upstream.body is None:
        return

    reader = upstream.body.getReader()
    decoder = codecs.getincrementaldecoder("utf-8")()
    try:
        while True:
            chunk = await reader.read()
            if chunk.done:
                break
            yield decoder.decode(bytes(chunk.value.to_py()))
        yield decoder.decode(b"", final=True)
    finally:
        reader.releaseLock()


async def fetch_search_json(url: str, api_key: str):
    response = await js_fetch(
        url,
        to_js(
            {
                "headers": {
                    "Accept": "application/json",
                    "X-Subscription-Token": api_key,
                },
                "signal": AbortSignal.timeout(12_000),
            },
            dict_converter=Object.fromEntries,
        ),
    )
    if not response.ok:
        raise RuntimeError(f"Brave Search HTTP {response.status}")
    return json.loads(await response.text())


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
        stream_chat(
            stream_chunks,
            fetch_search_json,
            url,
            env.GEMINI_API_KEY,
            body,
            getattr(env, "BRAVE_SEARCH_API_KEY", None),
            CONTINUE_PROMPT,
            needs_space_before,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )
