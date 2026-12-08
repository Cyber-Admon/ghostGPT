"""Local dev version of main.py for uvicorn testing.

Uses httpx instead of js.fetch and os.environ instead of Workers bindings,
so you can test the API locally without deploying to Cloudflare.

Run from repo root:
    $env:GEMINI_API_KEY = "your-api-key-here"
    # Optional: set BRAVE_SEARCH_API_KEY to enable web search.
    uvicorn local_main:app --port 8787 --reload
"""

import os
import time

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
import httpx
from pydantic import BaseModel, Field

from src.chat_service import stream_chat

DEFAULT_MODEL = "gemini-3.8-flash"

CONTINUE_PROMPT = """
    Continue exactly where you left off.
    Do not repeat anything you already said and do not add any preamble.
    If the text was cut off mid-sentence, begin with a single space.
    """.strip()


def needs_space_before(previous: str, upcoming: str) -> bool:
    """True when a continuation would otherwise fuse two words together."""
    if not previous or not upcoming:
        return False
    if previous[-1].isspace() or upcoming[0].isspace():
        return False
    if previous[-1] in "([{`/":
        return False
    if upcoming[0] in ".,!?;:)]}%":
        return False
    return True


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


# Last-resort limiter for local dev (no Workers binding available locally).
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


async def enforce_rate_limit(request: Request) -> None:
    """Per-IP rate limit using the fallback limiter (local dev only)."""
    ip = request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )

    if not _fallback_allow(ip):
        raise _too_many_requests()


class Message(BaseModel):
    role: str
    content: str = Field(min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=30)


async def stream_chunks(url: str, api_key: str, body: dict):
    async with httpx.AsyncClient(timeout=60.0) as client:
        async with client.stream(
            "POST",
            url,
            headers={"x-goog-api-key": api_key},
            json=body,
        ) as upstream:
            upstream.raise_for_status()
            async for chunk in upstream.aiter_text():
                yield chunk


async def fetch_search_json(url: str, api_key: str):
    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.get(
            url,
            headers={"Accept": "application/json", "X-Subscription-Token": api_key},
        )
        response.raise_for_status()
        return response.json()


@app.post("/ghostgpt/api/chat")
async def chat(payload: ChatRequest, request: Request):
    await enforce_rate_limit(request)

    model = os.environ.get("GEMINI_MODEL", DEFAULT_MODEL)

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
            "maxOutputTokens": 200,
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
            os.environ["GEMINI_API_KEY"],
            body,
            os.environ.get("BRAVE_SEARCH_API_KEY"),
            CONTINUE_PROMPT,
            needs_space_before,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )