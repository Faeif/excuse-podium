Read this when the player should use tools, carry things, trade, buy, ask for something, or walk around freely.

Everything a player can own is one kind of thing. It lies in a scene (`put_thing`), or it lies nowhere until somebody hands it over or something is opened (`put_item`). It goes into the bag, can be read there, held up while talking, used, or given away.

- **Start from the want, not the lock.** Somebody misses their glasses; you found glasses. A trade the player can guess is better than a code they cannot.
- **One chain, two or three links**: found thing, trade, tool, hidden thing. Longer chains feel like errands. Never two chains that must both be finished.
- **A tool has a job.** `tool.kind` is only how it looks and sounds (light, uv, look, dust, open, force, listen, spirit). Say in `how` what the player does with it, in one short sentence, and let it open at least two things, one of them only funny.
- **Hide with a hint.** `hidden` without `with` or `code` is found by looking twice. With `with` it takes that tool or key. A `code` has to be readable somewhere else in the story.
- **Pictures know their job.** In the list of things, `tool light` lights up, `lamp` and `turns on` have a switch, `door` leads on. Put one down with its id and place and it works; only a door needs `to`.
- **A locked room**: a scene without options whose door takes a key. Hide the key in a second thing, and let a third thing tell where to look. One lock is a puzzle, two in a row are a queue.
- **A dark room** (`dark: true`) turns finding light into the first small victory. Leave a lamp in it or a torch in the scene before, never far.
- **Radios, televisions and fans** (`turnsOn`) make a place breathe. Let the radio say something that matters later.
- **Somebody to call.** `helper` in set_story is who picks up when the player is stuck, and `tip` is what they say about one thing, in their own voice and never quite the answer.
- **Trades say who somebody is.** In `set_deals`, a proud one swaps, a poor one sells, a frightened one gives it to whoever listens (`byTalk`). Write the `reply` as the moment they decide.
- **A thing given away is gone.** That is a choice when it is also evidence. Never let the only way to an ending be given away without a warning.
- **Money is a meter** that starts near -10 for nothing. Put one thing on sale that they cannot afford, so that they have to choose.
- **Walking around** with `set_map` suits a mystery: three to five places, one closed until something is found (`needs`). Keep a scene off the map when it has to hold the player: a chase, a confession, a goodbye.
- **Always leave a plain way through.** Somebody who trades nothing and opens nothing still reaches an ending, only not the best one.

Run `play_test` afterwards. An item nobody can reach is reported there.
