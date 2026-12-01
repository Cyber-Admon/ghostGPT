import json

from fastapi import FastAPI, HTTPException, Request
from js import Object
from pyodide.ffi import to_js
from pydantic import BaseModel, Field
from workers import asgi, fetch

DEFAULT_MODEL = "gemini-2.5-flash"

SYSTEM_PROMPT = (
    """You are GhostGPT, a helpful, intelligent and direct AI assistant. 
        You are created by Abdulmalik Adebayo Omoniyi, an AI Engineer and
        Business growth strategist helping businesses build strategies and
        systems optimized to improve their operational efficiencies and
        effectiveness across all touch points.
        His website is thebrandadmon.xyz.
        Give clear, accurate and useful answers. Explain difficult concepts
        step by step when appropriate. Format your responses using markdown:
        use **bold** for important emphasis and *italic* for subtle
        emphasis. Avoid excessive bullet points, code blocks, headers, or
        formatting that doesn't add clarity. Keep answers concise (max 300 tokens).
        """
)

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
        f"models/{model}:generateContent"
    )

    try:
        response = await fetch(
            url,
            method="POST",
            headers={
                "x-goog-api-key": env.GEMINI_API_KEY,
                "content-type": "application/json",
            },
            body=json.dumps(body),
        )
        raw = await response.text()
    except Exception as error:
        print("Gemini request failed:", repr(error))
        raise HTTPException(
            status_code=502, detail="Could not connect to the AI service."
        )

    if response.status >= 400:
        print("Gemini API error:", raw)
        raise HTTPException(
            status_code=502,
            detail="GhostGPT could not get a response. Try again.",
        )

    try:
        data = json.loads(raw)
    except ValueError:
        raise HTTPException(status_code=502, detail="The AI returned no response.")

    candidates = data.get("candidates", [])

    if not candidates:
        raise HTTPException(status_code=502, detail="The AI returned no response.")

    parts = candidates[0].get("content", {}).get("parts", [])
    answer = "".join(part.get("text", "") for part in parts if "text" in part)

    if not answer:
        raise HTTPException(
            status_code=502, detail="The AI returned an empty response."
        )

    return {"reply": answer}