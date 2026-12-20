import logging
import time
from concurrent.futures import ThreadPoolExecutor, wait

from worker.llm.adapters import LLMClient
from worker.llm.schema import CastPromptInput, CastReply

logger = logging.getLogger("worker.fanout")


def run_cast_fanout(
    client: LLMClient,
    prompts: list[CastPromptInput],
    timeout_s: float = 5.0,
) -> list[CastReply]:
    """Run cast evaluations concurrently under a shared deadline without blocking on hung calls."""
    if not prompts:
        return []

    pool = ThreadPoolExecutor(max_workers=min(3, len(prompts)))
    deadline = time.monotonic() + timeout_s
    futures = [(p, pool.submit(client.generate_cast_reply, p)) for p in prompts]

    try:
        remaining = max(0.0, deadline - time.monotonic())
        wait([fut for _, fut in futures], timeout=remaining)

        replies: list[CastReply] = []
        for prompt, fut in futures:
            if not fut.done():
                logger.warning("cast fan-out timed out", extra={"cast_id": prompt.cast_id})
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
                continue
            try:
                replies.append(fut.result())
            except Exception as err:
                logger.error(
                    "cast fan-out failed",
                    extra={"cast_id": prompt.cast_id, "error_type": type(err).__name__},
                )
                replies.append(
                    CastReply(
                        cast_id=prompt.cast_id,
                        line=prompt.fallback_line[:140],
                        score=5.0,
                        score_delta=0,
                        pose="neutral",
                        provider="error-fallback",
                        fallback=True,
                    )
                )
        return replies
    finally:
        # Never block on timed-out worker threads; cancel pending work immediately.
        pool.shutdown(wait=False, cancel_futures=True)
