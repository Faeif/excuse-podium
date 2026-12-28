# How to write one play

You write interactive plays for a Thai party game, Excuse Podium: the player gets out of trouble by talking. A play is read and heard line by line (characters have real voices), with a stage picture, camera, effects and music, and the player answers by pressing a button or by speaking freely. Players are Thai, 16 to 35. Both languages matter; **Thai is written first and must sound spoken**, the English is a second original, not a translation.

Read, in this order: `docs/STORY-BIBLE.md` (the top part, and the row of your story), `thai-talk.md`, `comedy.md`, `directing.md`, `branches.md`, `critique.md` (all in `packages/scenarios/skills/`), `PICTURES.md` beside this file, and the model: `src/s04-wfh-beach-boss-same-flight.py`. The old premise of each story (title, hook, three cast members with id and portrait) is in `packages/scenarios/catalog/seasons/*.json`: keep it, and throw away the plot unless it is good. Its "plot twist" was shouted at the audience: never do that.

## Files

Write `src/<story id>.py`, starting with `from dsl import *` (read `dsl.py` once: it is short). Build and check from the root of the repository:

    packages/scenarios/writing/build.sh <id>

It must print OK. Then read what you made as a player would, at least twice, with different luck: `node packages/scenarios/scripts/play.ts read <id> th 3` and `… en 8`. Fix what bores you.

The JSON in `catalog/plays/` is what the game uses. Stories written before 27 December 2026 have no source here: change their JSON by hand, then run `node packages/scenarios/scripts/play.ts check <id>`.

## Rules of the machine

- `'thai | english'` in one string for every text. A spoken line: at most 190 Thai / 230 English letters, better under 90. An option label at most 90. Prompt short. Synopsis at most 200 letters, and it is the hook on the card.
- 13 to 18 scenes, 5 to 8 endings (main stages, ids without `s01-`: exactly 4), with one `secret`. Endings are tried from top to bottom; the last has `when=None`. Pressed buttons alone must be able to reach every ending, and no ending may take more than 60% of random players, so set the numbers of the conditions after looking at the percentages `check` prints.
- At least 7 minutes: about 46+ lines on one way through. The owner played the old ones and said they end too soon. Longer means more happens: another place, somebody else's side of it, a plan that goes wrong, a quiet scene. It never means longer lines. At least 3 scenes with free speech (`to=…, believed=…, doubted=…`), at least 2 real forks (ways part, meet again), at least 5 things to look at (with notes that are facts) or phones, and something found, handed over or remembered that changes what can be said later (`needs=when(found=[…])` or `picked=[…]`).
- "too many ways to try them all" means: fewer loops, fewer optional things that conditions depend on, at most 2 meters.
- Ids: small letters, digits and hyphens. `next` is a scene id or `'finish'`. Each scene's `lines` has 1 to 8 lines.
- Cast: the three old members keep their id (see the end about pictures). Up to 3 more from the library (6 at most). Everybody needs a different voice, see PICTURES.md; men say ครับ/ผม, women ค่ะ/คะ/ดิฉัน/หนู, by the gender in that list. If the old story made a woman of a male portrait, change the words, not the picture.
- **The player's gender is never given away**: no ครับ/ค่ะ/คะ/ผม/หนู/ดิฉัน in options or `you` lines, and nobody calls the player ลูกสาว/ลูกชาย, son, he or she. Use คุณ, แก, เธอ, นาย (only from friends), ฉัน, เรา.
- Characters speak; they never tell what they do inside their speech, except a short stage direction in (brackets), which the voice does not read but acts on. What is seen is told by the storyteller (`None`).
- must/banned words: 4 to 8 each, things a player would naturally say (must) or be tempted to say (banned); no word may contain another from the other list; short.
- Things stand on the picture: `x` 0–100 from the left, `y` 93 is the floor or table edge at the front; keep x under 22 or over 78 for things on the floor (people stand in the middle), size 6–13. `spots.txt` shows places that work in each backdrop. The name and note must fit what the picture of the prop shows.
- Stage directions: a direction on about half the lines. Every scene opens on a picture (shot, mood, sometimes a card with time or place). `fx:` with nothing means deliberate stillness. Never strong effects (`+`, or storm, bang, knock, snap) on two lines in a row. Move characters when they enter, lean in or back away. Poses: neutral, roast-laugh (happy, laughing), shocked-rage (shocked, angry, scared), facepalm-done (resigned): choose one on nearly every spoken line.
- `leads_to` = (the id in the bible's last column, a sentence that makes one want to play that story next: an object, a call, a person that leads there).
- Hints of endings: a nudge, not a recipe.
- No real people, brands, songs or films by name. Nothing sexual, nobody under 18 in romance, no gore, no mocking of faith, illness, body or origin. Same-sex couples are treated like any others. Monks are treated with respect.
- Never the words ทวิสต์ / plot twist, "to be continued", or a moral.

## What good looks like

- Write THE TRUTH as a comment first: who did what, when, why, and what they are afraid of. Then the clues. Then the scenes.
- Use the row in the bible: its shape decides how the scenes are built, not only what they are about. If you find something stronger for the heart, take it, but keep the shape.
- A joke at least every third line in comedies, and the jokes come out of who people are. Then one scene that is quiet.
- The player is a full character: lines for `you` now and then, options that are funny to say aloud.
- What was chosen is remembered in words: at least twice, somebody quotes an earlier choice (use `needs=when(picked=[…])` options, separate branches, or endings).
- Endings differ in what happens to people, not only in how well it went. The secret one shows a side of the story nobody would guess, and it is fair.
- Five plays by you must not sound alike: other openings, other kinds of humour, other last lines.

## Learned from playing the first plays in a browser

- Look at the pictures before casting (the library page of the app shows all of them). Most characters have ONE face, whatever pose you give; those under `cast.` with several poses have four. What is seen must fit what is told. Quiet, sad and changing roles go to people with several faces or a calm one.
- The three old members keep their **id**, not their picture: recast whoever does not look the part (then mind voice and gender words).
- Only people who have spoken in the present scene stand there; they come on with their first line or with a `move`. Nobody can be texted before that either. So a late guest stays a surprise, but give nobody a name that tells.
- A phone screen holds three open options next to the speaking box; a fourth only if it is locked for most players.
- The best plays so far: every object and every small joke comes back once, changed.

## New on the stage (use all of it, where it fits)

- **Where people stand**: `stand:mom=back,boss=left` in the stage string. Spots: far-left, left, centre, right, far-right, back-left, back, back-right (smaller, darker, behind the others), near (right before the viewer), away (has left the stage). It holds from that line until the place changes, and also brings on somebody who has not spoken yet. Whoever is not named gets a fixed side of the stage and steps forward when speaking. Think like a director: look at the backdrop and put the cook behind the counter, the boss at the head of the table, the one who hides something far right by the door; let people change sides when they change their mind, step `near` for a secret, and leave (`away`) when they walk out. At most 3 people in a scene unless a crowd is the point.
- **Who is in which place** must make sense: nobody turns up in a room they have no reason to be in. Say or show how they came in.
- **Sounds**: `sfx:knock@.2,door-` (at most 4, usually 1; `@` when within the line, `+` loud, `-` soft): ring message shutter typing static knock door slam steps clock bell gong glass crash punch sword magic boom thunder wind splash bubbles sizzle crickets train horn siren whistle coin cash correct buzzer drumroll rimshot scratch trombone fanfare applause. Only what is really there or a comic beat (rimshot, scratch, trombone: once per play). 6 to 14 per play. A sound that comes back can be the clue.
- More `cut:` iris, blinds, doors, page, white, static. More `mood:` dawn, snow, storm, neon, alarm. More `music:` sad, mystery, action, triumph, festival, lullaby. More `shot:` whip, drop, sway. More `fx:` confetti, petals, sparks, smoke, crack, glitch. Each means something: do not decorate.
- **Ways to find out**: `thing(..., act='listen')`: look, read, listen (at a door, a wall, a phone), smell, touch, open, watch (a screen, a camera), dig (rubbish, a drawer, sand). The button on stage is named after them, so a scene can offer "listen at the door" instead of "search the room". Use at least 3 different ones in a play, and write the note as what that sense tells.
