# Excuse Podium V3

Party game: three defendants talk their way out of a scene, AI characters react, the room votes.
Course 240-229 Software Defined Architecture, group 4.

## Setup

Requires Node 24, pnpm 10, uv, and gitleaks.

```sh
make setup   # install deps + git hooks
make check   # every gate CI runs
```

Copy `.env.example` to `.env` for local services. Defaults run with `LLM_MODE=mock` and `VOICE_MODE=mock`.

See `AGENTS.md` for rules and `docs/PLAN.md` for the build plan.
