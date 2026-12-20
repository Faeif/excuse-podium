import json
from pathlib import Path

import pytest
from pydantic import TypeAdapter, ValidationError

from worker.contracts import (
    PlayerContract,
    RoomSnapshotContract,
    SSEEventContract,
    TurnRequestContract,
    TurnResponseContract,
    sanitize_display_name,
)

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "packages" / "contracts" / "fixtures"
SSE_ADAPTER = TypeAdapter(SSEEventContract)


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
    assert len(events_raw) == 10
    parsed_types = {SSE_ADAPTER.validate_python(item).type for item in events_raw}
    assert len(parsed_types) == 10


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


def test_ops02_optional_hooks_parity():
    base_snap = _load("room-snapshot.valid.json")
    snap = RoomSnapshotContract.model_validate(
        {
            **base_snap,
            "readyPlayerIds": ["p-def-1"],
            "episodeRun": {"episodeId": "classroom-r301", "blockIndex": 0, "blockKind": "scene"},
        }
    )
    assert snap.readyPlayerIds == ["p-def-1"]
    assert snap.episodeRun is not None and snap.episodeRun.blockKind == "scene"

    snap_null_run = RoomSnapshotContract.model_validate({**base_snap, "episodeRun": None})
    assert snap_null_run.episodeRun is None

    burst = SSE_ADAPTER.validate_python(
        {
            "type": "reaction.burst",
            "roomCode": "R327",
            "seq": 11,
            "serverNow": 1767580800000,
            "stickerId": "sticker.cap",
            "count": 8,
            "believabilityPole": -45,
        }
    )
    assert burst.believabilityPole == -45

    with pytest.raises(ValidationError):
        SSE_ADAPTER.validate_python(
            {
                "type": "reaction.burst",
                "roomCode": "R327",
                "seq": 12,
                "serverNow": 1767580800000,
                "stickerId": "sticker.cap",
                "count": 8,
                "believabilityPole": 101,
            }
        )
