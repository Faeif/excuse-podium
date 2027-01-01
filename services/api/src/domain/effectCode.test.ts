import { expect, test } from 'vitest'
import { codeError, rigCodeError, widgetCodeError } from './effectCode.ts'

test('code is read but never run, and mistakes are named with their line', () => {
  expect(codeError('function draw(ctx, stage) {}')).toBeUndefined()
  expect(codeError('throw new Error("ran")\nfunction draw() {}')).toBeUndefined()
  expect(codeError('const a = 1\nfunction draw( {')).toMatch(/line 2: /)
  expect(codeError('const a = 1')).toContain('needs a function draw')
})

test('rigCodeError & widgetCodeError enforce entrypoints, size cap, and security patterns', () => {
  expect(
    rigCodeError('function drawActor(ctx, actor) { EP.limb(ctx, {x:0,y:0}, {x:10,y:10}) }'),
  ).toBeUndefined()
  expect(rigCodeError('function draw() {}')).toContain('needs a function drawActor')
  expect(rigCodeError('function drawActor() { fetch("https://evil.example") }')).toContain(
    'network APIs',
  )
  expect(rigCodeError('function drawActor() { eval("1") }')).toContain('eval()')
  expect(rigCodeError('function drawActor() { while (true) {} }')).toContain('while(true)')
  expect(rigCodeError(`function drawActor() {}${' '.repeat(33_000)}`)).toContain('exceeds 32000')

  expect(
    widgetCodeError('function drawGame(ctx, g) { g.finish("win", 10) }', 'minigame'),
  ).toBeUndefined()
  expect(
    widgetCodeError('function drawGame(ctx, g) { ctx.fillRect(0,0,10,10) }', 'minigame'),
  ).toContain('finish')
  expect(rigCodeError('function drawActor(ctx) { window.alert(1) }')).toContain('DOM globals')
  expect(widgetCodeError('function drawDevice(ctx, d) {}', 'device')).toBeUndefined()
  expect(widgetCodeError('function drawGame() {}', 'device')).toContain(
    'needs a function drawDevice',
  )
})
