from pydantic import BaseModel, Field

from backend.config import DEFAULT_MODEL


class GenerateRequest(BaseModel):
    prompt: str = Field(description="The user's original prompt")
    prefix_words: list[str] = Field(
        default_factory=list,
        description="Words chosen so far (for branching from a point)",
    )
    model: str = Field(default=DEFAULT_MODEL)
    top_n: int = Field(default=4, ge=1, le=10)


class WordAlternative(BaseModel):
    word: str
    probability: float


class WordPosition(BaseModel):
    chosen: WordAlternative
    alternatives: list[WordAlternative]


class GenerateResponse(BaseModel):
    words: list[WordPosition]
    full_text: str
