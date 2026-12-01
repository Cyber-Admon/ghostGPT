import httpx
from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field
from workers import asgi

DEFAULT_MODEL = "gemini-2.5-flash"

SYSTEM_PROMPT = (
    "You are GhostGPT, a helpful, intelligent and direct AI assistant. "
    "Give clear, accurate and useful answers. Explain difficult concepts "
    "step by step when appropriate. Format your responses using markdown: "
    "use **bold** for important emphasis and *italic* for subtle emphasis. "
    "Avoid excessive bullet points, code blocks, headers, or formatting "
    "that doesn't add clarity. Keep answers concise (max 300 tokens)."
)

app = FastAPI(title="GhostGPT API")
Default = asgi.entrypoint(app)


class Message(BaseModel):
    role: str
    content: str = Field(min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=30)


@app.post("/ghostgpt/api/chat")
async def chat(payload: ChatRequest, request: Request):
    env = request.scope["env"]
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

    headers = {
        "x-goog-api-key": env.GEMINI_API_KEY,
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(url, headers=headers, json=body)
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504, detail="The AI took too long to respond."
        )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502, detail="Could not connect to the AI service."
        )

    if response.is_error:
        print("Gemini API error:", response.text)
        raise HTTPException(
            status_code=502,
            detail="GhostGPT could not get a response. Try again.",
        )

    candidates = response.json().get("candidates", [])

    if not candidates:
        raise HTTPException(status_code=502, detail="The AI returned no response.")

    parts = candidates[0].get("content", {}).get("parts", [])
    answer = "".join(part.get("text", "") for part in parts if "text" in part)

    if not answer:
        raise HTTPException(
            status_code=502, detail="The AI returned an empty response."
        )

    return {"reply": answer}