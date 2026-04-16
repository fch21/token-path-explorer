import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.responses import JSONResponse

from backend.config import (
    ALLOWED_MODELS,
    CORS_ORIGINS,
    MAX_DEPTH,
    MAX_PROMPT_LENGTH,
    OPENAI_API_KEY,
)
from backend.models import GenerateRequest, GenerateResponse
from backend.services.openai_service import generate_full_response

logger = logging.getLogger(__name__)

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(
    title="Token Path Explorer",
    description="Interactive LLM token prediction API",
    version="1.0.0",
)

app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"detail": "Too many requests. Please wait a moment."},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["POST", "GET", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/generate", response_model=GenerateResponse)
@limiter.limit("15/minute")
def generate(request: Request, req: GenerateRequest):
    if not OPENAI_API_KEY:
        raise HTTPException(status_code=500, detail="API key not configured")

    if not req.prompt or len(req.prompt) > MAX_PROMPT_LENGTH:
        raise HTTPException(status_code=400, detail="Prompt too long")

    if req.model not in ALLOWED_MODELS:
        raise HTTPException(status_code=400, detail="Invalid model")

    if len(req.prefix_words) > MAX_DEPTH:
        raise HTTPException(status_code=400, detail="Prefix too long")

    try:
        words, full_text = generate_full_response(
            prompt=req.prompt,
            prefix_words=req.prefix_words,
            model=req.model,
            top_n=req.top_n,
        )
    except Exception as e:
        logger.error("OpenAI API error: %s", e)
        raise HTTPException(status_code=502, detail="Failed to get response")

    return GenerateResponse(words=words, full_text=full_text)
