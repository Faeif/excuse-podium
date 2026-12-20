from concurrent.futures import ThreadPoolExecutor

from worker.llm.adapters import LLMClient
from worker.llm.schema import CastPromptInput, CastReply


def run_cast_fanout(
    client: LLMClient,
    prompts: list[CastPromptInput],
    timeout_s: float = 5.0,
) -> list[CastReply]:
    """Run all 3 cast evaluations concurrently via ThreadPoolExecutor with per-cast fallback."""
    if not prompts:
        return []
    with ThreadPoolExecutor(max_workers=min(3, len(prompts))) as pool:
        futures = [(p, pool.submit(client.generate_cast_reply, p)) for p in prompts]
        replies: list[CastReply] = []
        for prompt, fut in futures:
            try:
                replies.append(fut.result(timeout=timeout_s))
            except Exception:
                replies.append(
                    CastReply(
                        cast_id=prompt.cast_id,
                        line=prompt.fallback_line[:140],
                        score=5.0,
                        score_delta=0,
                        pose="neutral",
                        provider="timeout-fallback",
                        fallback=True,
                    )
                )
        return replies
