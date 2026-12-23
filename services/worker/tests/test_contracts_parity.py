import json
from pathlib import Path

import pytest
from pydantic import TypeAdapter, ValidationError

from worker.contracts import (
    EpisodeBgmSpecContract,
    LocalizedEpisodeOverlayContract,
    PlayerContract,
    RemixPolicy,
    RoomSnapshotContract,
    SSEEventContract,
    TurnRequestContract,
    TurnResponseContract,
    sanitize_display_name,
)

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "fixtures"
SSE_ADAPTER = TypeAdapter(SSEEventContract)
BGM_ADAPTER = TypeAdapter(EpisodeBgmSpecContract)
REMIX_ADAPTER = TypeAdapter(RemixPolicy)


def _load(name: str):
    return json.loads((FIXTURES_DIR / name).read_text(encoding="utf-8"))


def test_valid_golden_fixtures_parse_with_pydantic_v2():
    snap = RoomSnapshotContract.model_validate(_load("room-snapshot.valid.json"))
    assert snap.code == "R327"
    assert snap.rules.seconds.prep == 30

    req = TurnRequestContract.model_validate(_load("turn-request.valid.json"))
    assert req.displayName == "บีม"

    res = TurnResponseContract.model_validate(_load("turn-response.valid.json"))
    assert len(res.replies) == 3

    events_raw = _load("sse-events.valid.json")
    assert len(events_raw) == 15
    parsed_types = {SSE_ADAPTER.validate_python(item).type for item in events_raw}
    assert len(parsed_types) == 15


def test_invalid_golden_fixtures_rejected_strictly():
    invalid = _load("invalid-payloads.json")

    for payload in invalid["invalidPlayers"]:
        with pytest.raises(ValidationError):
            PlayerContract.model_validate(payload)

    for payload in invalid["invalidTurnRequests"]:
        with pytest.raises(ValidationError):
            TurnRequestContract.model_validate(payload)

    for payload in invalid["invalidTurnResponses"]:
        with pytest.raises(ValidationError):
            TurnResponseContract.model_validate(payload)

    for payload in invalid["invalidRoomSnapshots"]:
        with pytest.raises(ValidationError):
            RoomSnapshotContract.model_validate(payload)

    for payload in invalid["invalidSseEvents"]:
        with pytest.raises(ValidationError):
            SSE_ADAPTER.validate_python(payload)


def test_sanitize_display_name_preserves_word_break_on_newline():
    assert sanitize_display_name("  \u200bบีม\n\u200cสุดหล่อ  ") == "บีม สุดหล่อ"


def test_episode_extension_golden_fixtures_parity():
    valid = _load("episode-extensions.valid.json")
    for policy in valid["remixPolicies"]:
        assert REMIX_ADAPTER.validate_python(policy) in ("off", "template", "full")
    for bgm in valid["bgmSpecs"]:
        parsed_bgm = BGM_ADAPTER.validate_python(bgm)
        assert parsed_bgm.kind in ("preset", "youtube", "uploaded")
    for overlay in valid["localizedOverlays"]:
        parsed_overlay = LocalizedEpisodeOverlayContract.model_validate(overlay)
        assert parsed_overlay.episodeId == "classroom-r301"

    invalid = _load("episode-extensions.invalid.json")
    for policy in invalid["invalidRemixPolicies"]:
        with pytest.raises(ValidationError):
            REMIX_ADAPTER.validate_python(policy)
    for bgm in invalid["invalidBgmSpecs"]:
        with pytest.raises(ValidationError):
            BGM_ADAPTER.validate_python(bgm)
    for overlay in invalid["invalidLocalizedOverlays"]:
        with pytest.raises(ValidationError):
            LocalizedEpisodeOverlayContract.model_validate(overlay)
