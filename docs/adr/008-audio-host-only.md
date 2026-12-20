# 008. Audio plays from the host screen only; recording phase is silent

Status: accepted (2026-12-20)

**Context.** 30 phones and one projector speaker share room R301. Players record their excuse on phones in the same room, and Soniox accuracy drops with background music.

**Decision.** Music and most SFX play only on the host screen through one Web Audio mixer (music/sfx/voice buses). Music ducks under any voice. The Record phase is fully silent. Phones get only short feedback sounds for their own actions plus haptics. Details: `docs/AUDIO.md`.

**Consequences.** One mixer to build and test. Phone UX relies on visuals and vibration. A phase→mix table becomes part of the director and is unit-tested.
