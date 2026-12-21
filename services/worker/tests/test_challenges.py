import json
from pathlib import Path

from worker.challenges import challenge_options
from worker.scenarios import ScenarioLoader

FIXTURE_PATH = (
    Path(__file__).resolve().parents[3]
    / "packages"
    / "contracts"
    / "fixtures"
    / "challenge-choices.valid.json"
)


def test_challenge_choices_match_shared_fixture_and_repeat_for_reconnect():
    fixture = json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))
    deck = ScenarioLoader().load_deck()

    options = challenge_options(
        deck,
        fixture["roomCode"],
        fixture["challengeRound"],
        fixture["seat"],
        fixture["limit"],
    )

    assert [option.id for option in options] == fixture["challengeIds"]
    assert [option.id for option in options] == [
        option.id
        for option in challenge_options(
            deck,
            fixture["roomCode"],
            fixture["challengeRound"],
            fixture["seat"],
            fixture["limit"],
        )
    ]
