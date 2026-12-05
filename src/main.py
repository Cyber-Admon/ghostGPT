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
maxSessionTokens = 5000 #Todo: I'd add this as the max token limits after making a conservative cost calculation for the implementation depending on the average usage cost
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
    """Canonical lowercase paths, plus a redirect for old /ghostgpt/chat links."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            path = scope.get("path", "")
            canonical = path.lower()
            if canonical == "/ghostgpt":
                canonical = "/ghostgpt/"

            if canonical.rstrip("/") == "/ghostgpt/chat":
                # The chat page now lives at /ghostgpt/#/chat, which a static
                # host serves without any server-side route.
                response = RedirectResponse(url="/ghostgpt/#/chat", status_code=302)
                await response(scope, receive, send)
                return

            if path != canonical and canonical.startswith("/ghostgpt"):
                query = scope.get("query_string", b"").decode("latin-1")
                location = canonical + (f"?{query}" if query else "")
                response = RedirectResponse(url=location, status_code=308)
                await response(scope, receive, send)
                return

        await self.app(scope, receive, send)


Default = asgi.entrypoint(GhostGPTApp(app))


# Last-resort limiter for the rare case where the Rate Limiting binding is
# unavailable. It only covers one Worker isolate, so the binding remains the
# real limit; this just keeps a broken binding from disabling all protection.
_fallback_hits: dict[str, list[float]] = {}


def _too_many_requests() -> HTTPException:
    return HTTPException(
        status_code=429,
        detail="Too many requests. Please slow down.",
        headers={"Retry-After": "60"},
    )


def _fallback_allow(key: str, limit: int = 4, period: int = 60) -> bool:
    now = time.time()
    recent = [stamp for stamp in _fallback_hits.get(key, []) if now - stamp < period]

    if len(recent) >= limit:
        _fallback_hits[key] = recent
        return False

    recent.append(now)
    _fallback_hits[key] = recent

    if len(_fallback_hits) > 10_000:
        _fallback_hits.clear()

    return True


async def enforce_rate_limit(request: Request, env) -> None:
    """Per-IP rate limit using Cloudflare's rate limiting binding.

    The limit itself (requests / period) is configured in wrangler.jsonc.
    """
    ip = request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )

    limiter = getattr(env, "RATE_LIMITER", None)
    if limiter is None:
        if not _fallback_allow(ip):
            raise _too_many_requests()
        return

    try:
        # The Workers Python SDK wraps