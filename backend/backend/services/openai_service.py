import logging
import math

from openai import OpenAI

from backend.config import OPENAI_API_KEY
from backend.models import WordAlternative, WordPosition

logger = logging.getLogger(__name__)

_client = OpenAI(api_key=OPENAI_API_KEY)

SYSTEM_PROMPT = (
    "Answer concisely in up to 50 words. Write only the continuation, "
    "do not repeat what is already written. Plain text, no markdown."
)


def generate_full_response(
    prompt: str,
    prefix_words: list[str],
    model: str,
    top_n: int,
) -> tuple[list[WordPosition], str]:
    """Generate a response using Question/Answer format."""
    prefix_text = " ".join(prefix_words) if prefix_words else ""
    user_content = f"Question: {prompt}\nAnswer: {prefix_text}"

    response = _client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
        ],
        max_completion_tokens=100,
        temperature=0,
        logprobs=True,
        top_logprobs=top_n,
    )

    choice = response.choices[0]
    continuation = choice.message.content or ""
    logprobs_content = choice.logprobs.content if choice.logprobs else []

    if prefix_text:
        full_text = prefix_text + " " + continuation.lstrip()
    else:
        full_text = continuation

    words = _tokens_to_words(logprobs_content, top_n)
    return words, full_text


def _tokens_to_words(logprobs_content: list, top_n: int) -> list[WordPosition]:
    words: list[WordPosition] = []
    current_word_tokens: list[str] = []
    current_first_token_prob: float = 1.0
    current_alts_at_start: list[dict] = []

    for i, item in enumerate(logprobs_content):
        token = item.token
        prob = math.exp(item.logprob)

        starts_new_word = (
            i == 0
            or token.startswith(" ")
            or token.startswith("\n")
        )

        if starts_new_word and current_word_tokens:
            word_text = "".join(current_word_tokens).strip()
            if word_text:
                words.append(_make_word_position(
                    word_text, current_first_token_prob, current_alts_at_start, top_n
                ))

            current_word_tokens = [token]
            current_first_token_prob = prob
            current_alts_at_start = [
                {"token": alt.token, "logprob": alt.logprob}
                for alt in item.top_logprobs
                if alt.token != item.token
            ]
        else:
            current_word_tokens.append(token)
            # Don't multiply — keep only first token's probability
            # so it's comparable with alternative (single-token) probabilities

    if current_word_tokens:
        word_text = "".join(current_word_tokens).strip()
        if word_text:
            words.append(_make_word_position(
                word_text, current_first_token_prob, current_alts_at_start, top_n
            ))

    return words


def _make_word_position(
    word: str,
    probability: float,
    alt_tokens: list[dict],
    top_n: int,
) -> WordPosition:
    chosen = WordAlternative(word=word, probability=round(probability, 4))

    alternatives = []
    for alt in alt_tokens[:top_n - 1]:
        alt_word = alt["token"].strip()
        if not alt_word or alt_word == word:
            continue
        alt_prob = math.exp(alt["logprob"])
        alternatives.append(WordAlternative(
            word=alt_word,
            probability=round(alt_prob, 4),
        ))

    return WordPosition(chosen=chosen, alternatives=alternatives[:3])
