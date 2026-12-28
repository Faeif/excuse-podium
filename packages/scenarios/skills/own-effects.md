Read this when the creator wants an effect, animation or transition that the stage does not have, or wants one of the story's own effects changed.

You write JavaScript that paints on a canvas lying over the stage, under the words. It runs alone in a closed box: no page, no network, no files, no imports, no timers. It is given everything it may use.

```js
// Runs once: put what should stay the same between frames here.
const petals = Array.from({ length: 40 }, () => ({
  x: Math.random(),
  y: Math.random(),
  spin: Math.random() * 6,
}))

// Runs for every frame. The canvas is empty each time.
function draw(ctx, stage) {
  const { t, ms, width, height, speaker, place, knobs, taps } = stage
}
```

- `t` goes from 0 to 1 over the effect, `ms` is the time since it began. Compute everything from them; never count frames.
- `width` and `height` are the size of the stage. Phones are tall, screens are wide: place things in parts of it, never at fixed numbers.
- `speaker` is null or `{ image, x, y, width, height }`: the picture of whoever speaks and where it stands. `place` is null or `{ image }`. Paint them with `ctx.drawImage`, for example to cut them into pieces.
- `knobs` holds the values of the knobs you declare, by id. Give 1 to 4 of what the creator will want to turn: amount, speed, size, `hue` 0-360 for a colour.
- `taps` is a list of `{ x, y, ms }` where the player touched. Only use it when the creator wants the effect to answer the player; it must also look right without any.

What makes it good:

- **Begin and end with nothing.** Fade or fly out before `t` is 1, or it is cut off in the middle.
- **Anticipation, hit, settle.** A short gather, a fast hit, a slow rest. Ease with `1 - (1 - t) ** 3`; straight lines look dead.
- **Leave the face and the words readable.** Do not cover the whole stage longer than a moment.
- **At most three flashes a second.** Bright flicker makes some people ill.
- **Stay light.** Fewer than about 300 shapes a frame, no `filter`, no `getImageData`. If a frame takes too long the effect is stopped.

Write it with put_effect, then let the line where it belongs play it with direct_line, under `own`, with `at` for when it starts. You cannot see it, so say in one sentence what it should look like and which knob to turn if it is too much.
