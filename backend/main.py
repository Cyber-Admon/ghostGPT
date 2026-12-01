import os
import re

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


def clean_markdown(text: str) -> str:
    """Remove structural markdown (headers, lists, code blocks) while preserving **bold** and *italic* markers."""
    # Remove code blocks (``` ... ```) entirely
    text = re.sub(r"```[\s\S]*?```", "", text)
    # Remove inline code (`text`)
    text = re.sub(r"`[^`]+`", "", text)
    # Remove markdown headers (# ## ###) — keep the text content, strip the #s
    text = re.sub(r"^#+\s+", "", text, flags=re.MULTILINE)
    # Remove bullet points (- • *) — keep the text after the marker
    text = re.sub(r"^[-\*]\s+", "", text, flags=re.MULTILINE)
    # Remove numbered lists 1. 2. 3. — keep the text after the marker
    text = re.sub(r"^\d+\.\s+", "", text, flags=re.MULTILINE)
    # Remove horizontal rules ---
    text = re.sub(r"^---+\s*$", "", text, flags=re.MULTILINE)
    # At this point, **bold** and *italic* should still be in the text.
    # We just need to clean up any extra whitespace from the removals above.
    text = re.sub(r"\n\s*\n", "\n\n", text)
    text = text.strip()
    return text


load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

if not API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing.")

app = FastAPI(title="GhostGPT API")

# Local development only. Restrict this to your deployed
# frontend origin when you publish the application.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex="https?://(localhost|127\.0\.0\.1):5500",
    allow_credentials=False,
    allow_methods=["POST"],
    allow_headers=["Content-Type"],
)


class Message(BaseModel):
    role: str
    content: str = Field(min_length=1, max_length=10000)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=30)


@app.get("/")
async def home():
    return {"message": "GhostGPT API is running."}


@app.post("/chat")
async def chat(request: ChatRequest):

    # Convert browser conversation format into Gemini format.
    contents = []

    for message in request.messages:
        if message.role not in ("user", "assistant"):
            raise HTTPException(
                status_code=400,
                detail="Invalid message role."
            )

        role = "user" if message.role == "user" else "model"

        contents.append({
            "role": role,
            "parts": [{"text": message.content}]
        })

    payload = {
        "system_instruction": {
            "parts": [{
                "text": (
                    "You are GhostGPT, a helpful, intelligent and "
                    "direct AI assistant. Give clear, accurate and "
                    "useful answers. Explain difficult concepts "
                    "step by step when appropriate. "
                    "Format your responses using markdown: use **bold** "
                    "for important emphasis and *italic* for subtle "
                    "emphasis. Avoid excessive bullet points, code "
                    "blocks, headers, or formatting that doesn't add "
                    "clarity. Keep answers concise (max 300 tokens)."
                )
            }]
        },
        "contents": contents,
        "generationConfig": {
            "maxOutputTokens": 150,
            "temperature": 0.7
        }
    }

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/"
        f"models/{MODEL}:generateContent"
    )

    headers = {
        "x-goog-api-key": API_KEY,
        "Content-Type": "application/json"
    }

    try:
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                url,
                headers=headers,
                json=payload
            )

        if response.is_error:
            # Keep provider details out of public error messages.
            print("Gemini API error:", response.text)
            raise HTTPException(
                status_code=502,
                detail="GhostGPT could not get a response. Try again."
            )

        data = response.json()

        candidates = data.get("candidates", [])
        if not candidates:
            raise HTTPException(
                status_code=502,
                detail="The AI returned no response."
            )

        parts = candidates[0].get("content", {}).get("parts", [])
        answer = "".join(
            part.get("text", "")
            for part in parts
            if "text" in part
        )

        if not answer:
            raise HTTPException(
                status_code=502,
                detail="The AI returned an empty response."
            )

        return {"reply": answer}

    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="The AI took too long to respond."
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Could not connect to the AI service."
        )