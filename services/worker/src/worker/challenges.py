"""Deterministic, private challenge choices and timeout picks."""

from __future__ import annotations

import hashlib

from worker.contracts import (
    ChallengePromptContract,
    ChallengeSelectionContract,
    DeckContentContract,
    RoomSnapshotContract,
)


def challenge_options(
    deck: DeckContentContract,
    room_code: str,
    challenge_round: int,
    seat: int,
    limit: int,
) -> list[ChallengePromptContract]:
    seed = f"{room_code}:{challenge_round}:{seat}"
    ranked = sorted(
        deck.challenges,
        key=lambda challenge: (
            hashlib.sha256(f"{seed}:{challenge.id}".encode()).hexdigest(),
            challenge.id,
        ),
    )
    return ranked[:limit]


def auto_pick_missing_challenges(
    snapshot: RoomSnapshotContract,
    deck: DeckContentContract,
) -> tuple[list[ChallengeSelectionContract], list[ChallengeSelectionContract]]:
    selections = list(snapshot.challengeSelections)
    auto_picks: list[ChallengeSelectionContract] = []
    chosen_seats = {selection.seat for selection in selections}
    for player in snapshot.players:
        if (
            player.role != "defendant"
            or not player.connected
            or not 1 <= player.seat <= 16
            or player.seat in chosen_seats
        ):
            continue
        options = challenge_options(
            deck,
            snapshot.code,
            snapshot.challengeRound,
            player.seat,
            snapshot.rules.limits.challengeChoices,
        )
        if not options:
            continue
        selection = ChallengeSelectionContract(
            seat=player.seat,
            challengeId=options[0].id,
            autoPicked=True,
        )
        selections.append(selection)
        auto_picks.append(selection)
    return selections, auto_picks
