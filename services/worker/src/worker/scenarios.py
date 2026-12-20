"""Data-driven scenario & prompt loader backed by `packages/scenarios`."""

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from worker.contracts import GameRulesContract, TurnRequestContract
from worker.llm.schema import CastPromptInput
from worker.tts import get_voice_profile

_DEFAULT_SCENARIOS_DIR = Path(__file__).resolve().parents[4] / "packages" / "scenarios"
_STAGE_ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\Z")
_ALLOWED_LOCALES = frozenset({"th", "en"})


@dataclass(frozen=True)
class CastMemberSpec:
    id: str
    role: str
    name: str
    criterion: str


@dataclass(frozen=True)
class LoadedStage:
    id: str
    title: str
    tagline: str
    cast: tuple[CastMemberSpec, ...]
    situations: dict[str, str]


class ScenarioLoader:
    def __init__(self, scenarios_dir: Path | None = None) -> None:
        self._dir = (scenarios_dir or _DEFAULT_SCENARIOS_DIR).resolve()
        self._stages_root = (self._dir / "stages").resolve()

    @lru_cache(maxsize=1)  # noqa: B019
    def load_rules(self) -> GameRulesContract:
        raw = json.loads((self._dir / "rules.json").read_text(encoding="utf-8"))
        return GameRulesContract.model_validate(raw)

    @lru_cache(maxsize=32)  # noqa: B019
    def load_stage(self, stage_id: str, locale: str = "th") -> LoadedStage:
        if len(stage_id) > 64 or not _STAGE_ID_RE.match(stage_id):
            raise ValueError(f"Invalid stageId: {stage_id!r}")
        if locale not in _ALLOWED_LOCALES:
            raise ValueError(f"Unsupported locale: {locale!r}")

        stage_dir = (self._stages_root / stage_id).resolve()
        if not stage_dir.is_relative_to(self._stages_root) or stage_dir == self._stages_root:
            raise ValueError(f"Stage path escapes scenarios directory: {stage_id!r}")

        stage_path = (stage_dir / "stage.json").resolve()
        if not stage_path.is_relative_to(stage_dir) or not stage_path.exists():
            raise FileNotFoundError(f"Unknown stageId: {stage_id}")
        spec = json.loads(stage_path.read_text(encoding="utf-8"))

        locale_path = (stage_dir / f"{locale}.json").resolve()
        if not locale_path.is_relative_to(stage_dir) or not locale_path.exists():
            locale_path = (stage_dir / "th.json").resolve()
        if not locale_path.is_relative_to(stage_dir):
            raise ValueError(f"Locale path escapes stage directory: {locale!r}")
        content = json.loads(locale_path.read_text(encoding="utf-8"))

        cast_meta = content.get("cast", {})
        cast_members = tuple(
            CastMemberSpec(
                id=c["id"],
                role=c["role"],
                name=cast_meta.get(c["id"], {}).get("name", c["id"]),
                criterion=cast_meta.get(c["id"], {}).get("criterion", "เชื่อ"),
            )
            for c in spec["cast"]
        )
        return LoadedStage(
            id=spec["id"],
            title=content["title"],
            tagline=content["tagline"],
            cast=cast_members,
            situations=dict(content["situations"]),
        )

    def build_cast_prompts(self, req: TurnRequestContract) -> list[CastPromptInput]:
        stage = self.load_stage(req.stageId, req.locale)
        situation_text = stage.situations.get(req.situationId, f"{stage.title}: {stage.tagline}")

        prompts: list[CastPromptInput] = []
        for member in stage.cast:
            profile = get_voice_profile(member.id)
            max_chars = 100 if member.role == "lead" else 90
            tags_hint = " ".join(profile.allowed_tags[:4])
            role_direction = (
                f"You are the main spoken judge. Naturally weave 1-2 vocal reactions ({tags_hint}) "
                "and finish with a playful Forward Hook or teasing jab to keep the banter alive."
                if member.role == "lead"
                else (
                    f"Drop a snappy side roast focusing purely on '{member.criterion}'. "
                    "Do NOT use any bracket audio tags."
                )
            )
            fallback_line = (
                f"{member.name}: เดี๋ยวๆ ขอตั้งสติแป๊บ ข้ออ้างนี้มันล้ำเกิน!"
                if req.locale == "th"
                else f"{member.name}: Hold on, that excuse broke my brain for a second!"
            )
            system_prompt = (
                f"You are '{member.name}' in Excuse Podium stage '{stage.title}'. "
                f"Personality: {profile.style_hint}. "
                f'Voice texture example: "{profile.cadence_sample}". '
                "Mirror whatever language(s) the player speaks (Thai, English, Japanese, Korean, "
                "or natural mid-sentence code-switching) with lively party banter. "
                "Never use *action* stage directions, emojis, bullet lists, or meta phrases like "
                "'As an AI'. "
                f"{role_direction} Keep `line` under {max_chars} characters. "
                "If previous defendants' excuses are provided, tease or compare against them. "
                "Output strict JSON matching the schema: score (0-10), score_delta (-30..30), pose."
            )
            prompts.append(
                CastPromptInput(
                    cast_id=member.id,
                    cast_name=member.name,
                    system_prompt=system_prompt,
                    situation=situation_text,
                    transcript=req.transcript,
                    display_name=req.displayName,
                    previous_turns_summary=tuple(req.previousTurnsSummary),
                    fallback_line=fallback_line,
                )
            )
        return prompts
