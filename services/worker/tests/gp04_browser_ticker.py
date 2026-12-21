"""Run the production deadline ticker against the isolated browser fixture database."""

import sys
from threading import Event

from redis import Redis

from worker.fsm_ticker import FsmDeadlineTicker, run_ticker_loop

if __name__ == "__main__":
    run_ticker_loop(FsmDeadlineTicker(Redis.from_url(sys.argv[1])), Event())
