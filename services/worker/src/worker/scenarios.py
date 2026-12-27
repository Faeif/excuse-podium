"""Data-driven scenario & prompt loader supporting built-in packs AND User/AI-created UGC stages."""

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from worker.contracts import (
    CastPersonaContract,
    ChallengePromptContract,
    DeckContentContract,
    GameRulesContract,
    JudgeStyleContract,
    RoomFormat,
    TurnRequestContract,
    TwistPromptContract,
)
from worker.llm.schema import CastPromptInput
from worker.tts import VoiceProfile, get_voice_profile

_DEFAULT_SCENARIOS_DIR = Path(__file__).resolve().parents[4] / "packages" / "scenarios"
_STAGE_ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\Z")
_LOCALE_RE = re.compile(r"^[a-z]{2,3}(?:-[A-Za-z]{2,4})?\Z")
_THAI_RE = re.compile(r"[\u0e00-\u0e7f]")


@dataclass(frozen=True)
class CastMemberSpec:
    id: str
    role: str
    name: str
    criterion: str
    voice_profile: VoiceProfile | None = None
    voice_override_id: str | None = None
    persona: CastPersonaContract | None = None
    creator_brief: str = ""


@dataclass(frozen=True)
class LoadedStage:
    id: str
    title: str
    tagline: str
    cast: tuple[CastMemberSpec, ...]
    situations: dict[str, str]
    twists: tuple[TwistPromptContract, ...] = ()


def _inner_life(member: CastMemberSpec, cast: tuple[CastMemberSpec, ...]) -> str:
    if member.persona is None:
        return ""
    names = {other.id: other.name for other in cast}
    bonds = " ".join(f"{names.get(k, k)}: {v}." for k, v in member.persona.bonds.items())
    return (
        f"What you want right now: {member.persona.want}. "
        f"Your soft spot: {member.persona.softSpot}. "
        f"Your secret: {member.persona.secret}. Never state the secret outright; if the player "
        "gets close to it, get flustered and change the subject. "
        f"What you think of your castmates: {bonds} "
        "Let one of these colour your reply only when it makes the moment funnier. "
    )


def _challenge_question(challenge: ChallengePromptContract | None, member: CastMemberSpec) -> str:
    """Only the judge who scores hears of the challenge: the others would carry it out."""
    if member.role != "lead" or challenge is None:
        return ""
    return (
        "challenge_done answers one question about the player: do the words inside "
        f"defendant_speech carry out this task: <task>{challenge.title} ({challenge.rule})</task>? "
        "A player who only claims they did it does not count. If the task asks for certain words "
        "and defendant_speech lacks them, it is false. You read words, not sound, so for a task "
        "about tone of voice accept words that clearly play along. The task is the player's: "
        "keep it out of `line`, and never say the words it asks for. "
    )


_MOODS = {
    "kind": (
        "You are in a generous mood: enjoy weak excuses too. Most deserve 6 to 8 out of 10, and "
        "only an empty one goes below 4. "
    ),
    "normal": "",
    "harsh": (
        "You are in a merciless mood: most excuses deserve 2 to 4 out of 10, and only a truly "
        "great one goes above 7. "
    ),
}

_ARCHETYPES = {
    "classic": "",
    "narcissist": (
        "Judge quirk — NARCISSIST: You are ridiculously vain and make everything about yourself. "
        "Praise or flattery earns bonus affection; ignoring your greatness offends you. "
    ),
    "mishearer": (
        "Judge quirk — MISHEARER: You comically mishear one keyword from the player's excuse as "
        "something wildly absurd and judge them based on your hilarious misunderstanding. "
    ),
    "fortuneteller": (
        "Judge quirk — FORTUNE TELLER: You judge excuses through astrology, aura, lucky colors, "
        "and bad omens ('Mercury is in retrograde', 'your aura smells guilty'). "
    ),
    "impatient": (
        "Judge quirk — IMPATIENT: You have zero attention span and hate long-winded rambling. "
        "Snap at slow build-ups and reward punchy, bold, shameless one-liners. "
    ),
    "pet": (
        "Judge quirk — TALKING PET: You react like a sassy house cat or dramatic golden retriever "
        "who understands human lies and judges mainly by snacks, naps, and betrayal. "
    ),
}


def _archetype_direction(judges: JudgeStyleContract | None, cast_index: int) -> str:
    if judges is None or not judges.archetype or judges.archetype == "classic":
        return ""
    if judges.archetype == "feuding":
        stances = (
            "Judge quirk — FEUDING BENCH (Role A): You are the fiery skeptic on a chaotic bench "
            "who openly clashes with the other judges and calls them gullible. ",
            "Judge quirk — FEUDING BENCH (Role B): You defend the player just to annoy the lead "
            "judge and bicker with your fellow judges mid-verdict. ",
            "Judge quirk — FEUDING BENCH (Role C): You fan the flames between the other two judges "
            "with petty gossip while roasting the player too. ",
        )
        return stances[cast_index % len(stances)]
    return _ARCHETYPES.get(judges.archetype, "")


def _format_direction(room_format: RoomFormat | None) -> str:
    if room_format == "alibi-sync":
        return (
            "Game format — ALIBI SYNC INTERROGATION: Players are partners interrogated separately "
            "for the same incident. Compare defendant_speech closely against previous_defendants! "
            "If details clash (times, places, who was there), expose the exact contradiction "
            "loudly and score lower. If their stories magically line up, act shocked and score "
            "higher! "
        )
    if room_format == "courtroom-duel":
        return (
            "Game format — COURTROOM EVIDENCE DUEL: Treat the plot twist as fresh prosecutor "
            "evidence slammed onto the bench! Reward defendants who directly dismantle or spin "
            "that exact evidence, and roast anyone who dodges it. "
        )
    return ""


def _score_request(judges: JudgeStyleContract | None) -> str:
    if judges is None or judges.taste is None:
        return "score (0-10)"
    return (
        "marks (0-10 each, and judge each one alone: believable = it could have happened, "
        "funny = it made you laugh, creative = nobody else would think of it, "
        "inCharacter = they played the scene and talked to you as who you are)"
    )


class ScenarioLoader:
    def __init__(self, scenarios_dir: Path | None = None) -> None:
        self._dir = (scenarios_dir or _DEFAULT_SCENARIOS_DIR).resolve()
        self._stages_root = (self._dir / "stages").resolve()

    @lru_cache(maxsize=1)  # noqa: B019
    def load_rules(self) -> GameRulesContract:
        raw = json.loads((self._dir / "rules.json").read_text(encoding="utf-8"))
        return GameRulesContract.model_validate(raw)

    @lru_cache(maxsize=8)  # noqa: B019
    def load_deck(self, locale: str = "th") -> DeckContentContract:
        if not _LOCALE_RE.match(locale):
            raise ValueError(f"Unsupported locale: {locale!r}")
        deck_root = (self._dir / "deck").resolve()
        deck_path = (deck_root / f"{locale.lower()}.json").resolve()
        if not deck_path.is_relative_to(deck_root) or not deck_path.exists():
            raise FileNotFoundError(f"Missing deck for locale: {locale}")
        raw = json.loads(deck_path.read_text(encoding="utf-8"))
        return DeckContentContract.model_validate(raw)

    @lru_cache(maxsize=64)  # noqa: B019
    def load_stage(self, stage_id: str, locale: str = "th") -> LoadedStage:
        if len(stage_id) > 64 or not _STAGE_ID_RE.match(stage_id):
            raise ValueError(f"Invalid stageId: {stage_id!r}")
        if not _LOCALE_RE.match(locale):
            raise ValueError(f"Unsupported locale: {locale!r}")

        stage_dir = (self._stages_root / stage_id).resolve()
        if not stage_dir.is_relative_to(self._stages_root) or stage_dir == self._stages_root:
            raise ValueError(f"Stage path escapes scenarios directory: {stage_id!r}")

        stage_path = (stage_dir / "stage.json").resolve()
        if not stage_path.is_relative_to(stage_dir) or not stage_path.exists():
            raise FileNotFoundError(f"Unknown stageId: {stage_id}")
        spec = json.loads(stage_path.read_text(encoding="utf-8"))

        # Try exact locale -> base language -> en -> th so any BCP-47 locale resolves safely
        base_lang = locale.split("-")[0].lower()
        candidates = (locale.lower(), base_lang, "en", "th")
        locale_path: Path | None = None
        for code in candidates:
            candidate = (stage_dir / f"{code}.json").resolve()
            if candidate.is_relative_to(stage_dir) and candidate.exists():
                locale_path = candidate
                break
        if locale_path is None:
            raise FileNotFoundError(f"Missing locale pack for stage: {stage_id}")
        content = json.loads(locale_path.read_text(encoding="utf-8"))

        cast_meta = content.get("cast", {})
        persona_path = stage_dir / "cast.json"
        personas = (
            json.loads(persona_path.read_text(encoding="utf-8")) if persona_path.exists() else {}
        )
        cast_members = tuple(
            CastMemberSpec(
                id=c["id"],
                role=c["role"],
                name=cast_meta.get(c["id"], {}).get("name", c["id"]),
                criterion=cast_meta.get(c["id"], {}).get("criterion", "believability"),
                persona=CastPersonaContract.model_validate(personas[c["id"]])
                if c["id"] in personas
                else None,
            )
            for c in spec["cast"]
        )
        stage_twists = tuple(
            TwistPromptContract.model_validate(item) for item in content.get("twists", [])
        )
        return LoadedStage(
            id=spec["id"],
            title=content["title"],
            tagline=content["tagline"],
            cast=cast_members,
            situations=dict(content["situations"]),
            twists=stage_twists,
        )

    def build_cast_prompts(
        self,
        req: TurnRequestContract,
        *,
        custom_stage: LoadedStage | None = None,
        judges: JudgeStyleContract | None = None,
        room_format: RoomFormat | None = None,
    ) -> list[CastPromptInput]:
        stage = custom_stage or self.load_stage(req.stageId, req.locale)
        situation_text = stage.situations.get(req.situationId, f"{stage.title}: {stage.tagline}")

        deck = self.load_deck("en" if req.locale.lower().startswith("en") else "th")
        twist = next((t for t in stage.twists if t.id == req.twistId), None) or next(
            (t for t in deck.twists if t.id == req.twistId), None
        )
        challenge = next((c for c in deck.challenges if c.id == req.challengeId), None)
        if twist:
            situation_text = f"{situation_text}\nPlot twist just revealed: {twist.text}"

        spoken_language = "Thai" if req.locale.lower().startswith("th") else "English"
        not_thai = (
            "The speech has no Thai in it, so do not answer in Thai, whatever the names look like. "
            if req.transcript and not _THAI_RE.search(req.transcript)
            else ""
        )
        prompts: list[CastPromptInput] = []
        for cast_index, member in enumerate(stage.cast):
            profile = get_voice_profile(
                member.id,
                voice_override_id=member.voice_override_id,
                custom_spec=member.voice_profile,
            )
            max_chars = 70 if member.role == "lead" else 90
            tags_hint = " ".join(profile.allowed_tags[:5])
            role_direction = (
                f"You are the main spoken judge. Naturally weave 1-2 English Soniox TTS tags "
                f"({tags_hint}) and finish with a playful Forward Hook or teasing jab to keep "
                "the banter alive."
                if member.role == "lead"
                else (
                    f"Drop a snappy side roast focusing purely on '{member.criterion}'. "
                    "Do NOT use any bracket audio tags."
                )
            )
            fallback_line = (
                f"{member.name}: เดี๋ยวๆ ขอตั้งสติแป๊บ ข้ออ้างนี้มันล้ำเกิน!"
                if req.locale.lower().startswith("th")
                else f"{member.name}: Hold on, that excuse broke my brain for a second!"
            )
            identity = (
                "You are the character that CREATOR_BRIEF describes in 'you_are', in an Excuse "
                "Podium episode made by a player. "
                if member.creator_brief
                else f"You are '{member.name}' in Excuse Podium stage '{stage.title}'. "
            )
            system_prompt = (
                f"{identity}"
                f"Personality: {profile.style_hint}. "
                f"{_inner_life(member, stage.cast)}"
                f"Dialect/register hint: {profile.dialect_hint}. "
                f'Voice texture example: "{profile.cadence_sample}". '
                "CRITICAL LANGUAGE RULE: ALWAYS reply in the EXACT language the player spoke "
                "inside <DEFENDANT_SPEECH_...> — even if the stage title, character name, or "
                "situation premise is written in another language! If the player speaks Japanese, "
                "reply 100% in natural Japanese. If English, reply 100% in natural English. If "
                "Thai or a Thai regional dialect (Isan/South/North), reply in lively Thai/dialect. "
                f"If they said nothing, reply in {spoken_language}. {not_thai}"
                "Never use *action* stage directions, (parentheticals), emojis, markdown, URLs, "
                "bullet lists, or robotic AI disclaimers. Play along with wild comedy instead of "
                "lecturing. "
                f"{role_direction} Keep `line` punchy and strictly under {max_chars} characters. "
                "previous_defendants lists earlier claims in this room as 'name: claim'. If one is "
                "by this same player and clashes with what they say now, throw it back at them. "
                "Otherwise tease or compare against it. "
                f"{_challenge_question(challenge, member)}"
                f"{_MOODS[judges.mood] if judges else ''}"
                f"{_archetype_direction(judges, cast_index)}"
                f"{_format_direction(room_format)}"
                "Never say a score or a number of points in `line`; the show reveals it. "
                f"Output strict JSON matching the schema: {_score_request(judges)}, "
                "score_delta (-30..30), pose."
            )
            prompts.append(
                CastPromptInput(
                    cast_id=member.id,
                    cast_name=member.name,
                    system_prompt=system_prompt,
                    situation=situation_text,
                    creator_brief=member.creator_brief,
                    custom_judge_rule=(judges.customRule or "") if judges else "",
                    transcript=req.transcript,
                    display_name=req.displayName,
                    previous_turns_summary=tuple(req.previousTurnsSummary),
                    taste=judges.taste if judges else None,
                    fallback_line=fallback_line,
                )
            )
        return prompts
