Read this when the player's own words should come back at them, or a story is played more than once.

The game is about lying well. A lie that is never heard of again was free, so make every one cost something later.

- **The old lie.** `set_old_lies` holds up to six questions somebody asks the player before the curtain rises; each play uses one of them. They answer in their own words, by phone, or by letter in a world without phones. That sentence then stands wherever a line says `{lie}`.
- **Ask for something short and silly.** "Where were you all day yesterday?" gets a better answer than "Explain your debts". The answer has to fit into a sentence as a noun or a short clause, so ask so that people reply that way.
- **Quote it late, and once or twice at most**: from the mouth of whoever should not know it, at the worst moment, or in an ending where it turns out to be true. Never in the opening, before the player has met anyone.
- **Leave room around it.** You do not know what they will say. "So '{lie}', was it?" works with anything; "I hate {lie}" does not.
- **ideas** are for those who cannot think of one. Make them funny enough to be tempting, each a different kind of lie.
- **Witnesses.** At a question with `say`, the player can ask anybody else on stage to back them up. So put people there who want different things: a scene with only the listener in it has no witnesses. Switch it off with rules `witness: false` where being alone is the point.
- **Bets.** Before such a question the cast bets in a group chat on whether the player gets away with it. That shows who is on their side. `stake` is what they play for: a pack of noodles, one gold coin, who does the dishes. Switch it off with rules `bets: false` when the mood would not stand it, such as at a deathbed.
