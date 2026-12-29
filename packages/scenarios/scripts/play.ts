/**
 * For whoever writes a play:
 *   node packages/scenarios/scripts/play.ts check <id>...
 *   node packages/scenarios/scripts/play.ts read <id> [th|en] [seed]   one way through, as a script
 *   node packages/scenarios/scripts/play.ts all <id> [th|en]           every scene and ending, as a script
 */
import {
  advanceStory,
  type CreatedStory,
  compileCreatedStory,
  findNode,
  type Locale,
  playTest,
  possibleInputs,
  startStory,
} from '../../contracts/src/index.ts'
import { playProblems } from '../src/playCheck.ts'
import { getPlay } from '../src/plays.ts'

const [task, first = '', ...rest] = process.argv.slice(2)
const print = (line: string) => process.stdout.write(`${line}\n`)

type Line = CreatedStory['scenes'][number]['lines'][number]
const scripted =
  ({ cast }: CreatedStory) =>
  ({ who, say, pose, stage }: Line) => {
    const name = who === 'you' ? 'YOU' : (cast.find(({ id }) => id === who)?.name ?? '—')
    const { voice, effects, shots, mood, music, cut, card, show, moves, ms, sounds, stand } =
      stage ?? {}
    const seen = [
      pose,
      ...(effects ?? []).map(({ id }) => id),
      ...(shots ?? []),
      mood && `mood:${mood}`,
      music && `music:${music}`,
      cut && `cut:${cut}`,
      card && `card:"${card}"`,
      show && `show:${show}`,
      sounds && `sound:${sounds.map(({ id }) => id).join('+')}`,
      stand && `stand:${stand.map(({ who, spot }) => `${who}=${spot}`).join('+')}`,
      moves && `moves:${moves.map(({ who }) => who)}`,
      voice && `voice:${Object.values(voice).join('/')}`,
      ms && `${ms}ms`,
    ].filter(Boolean)
    return `  ${name}: ${say}${seen.length > 0 ? `   {${seen.join(', ')}}` : ''}`
  }

function readAll(story: CreatedStory) {
  const line = scripted(story)
  print(`# ${story.title}\n${story.tagline}\n${story.synopsis}`)
  for (const { id, name, about, secret } of story.cast)
    print(`* ${id} ${name}: ${about} | ${secret}`)
  for (const { id, name, backdrop, things = [], deals = [], lines, after } of story.scenes) {
    print(`\n## ${id} · ${name} · ${backdrop}`)
    for (const thing of things)
      print(
        `  [${thing.id}] ${thing.act ? `(${thing.act}) ` : ''}${thing.name}: ${thing.note ?? ''}`,
      )
    for (const spoken of lines) print(line(spoken))
    for (const { id, who, wants, gives, reply } of deals)
      print(
        `  <deal ${id}> ${who} takes ${wants ?? '-'} gives ${gives ?? '-'}: ${reply?.say ?? ''}`,
      )
    if (after.kind === 'go') print(`  -> ${after.next}`)
    else if (after.kind === 'ask') {
      print(`  ? ${after.prompt}`)
      for (const { label, reply, next, change, needs } of after.options)
        print(
          `   > ${label} ${needs ? '(locked) ' : ''}${JSON.stringify(change ?? {})} -> ${next}\n     ${reply ? line(reply).trim() : ''}`,
        )
      if (after.say)
        for (const [how, { reply, next }] of Object.entries({
          believed: after.say.believed,
          doubted: after.say.doubted,
        }))
          print(`   ~ ${after.say.to} ${how} -> ${next}: ${reply ? line(reply).trim() : ''}`)
    } else {
      print(`  [${after.kind}] ${after.prompt}`)
    }
  }
  for (const { id, tone, title, text, lines } of story.endings) {
    print(`\n== ${id} (${tone}) ${title}\n   ${text}`)
    for (const spoken of lines) print(line(spoken))
  }
}

function readOnce(story: CreatedStory, seed: number) {
  const graph = compileCreatedStory(story)
  const line = scripted(story)
  let luck = seed
  const next = () => {
    luck = (luck * 1103515245 + 12345) % 2 ** 31
    return luck / 2 ** 31
  }
  let state = startStory(graph)
  let node = findNode(graph, state.nodeId)
  for (let step = 0; node.kind !== 'ending' && step < 200; step++) {
    const inputs = possibleInputs(node, state)
    const input = inputs[Math.floor(next() * inputs.length)]
    if (!input) break
    if (node.kind === 'scene') {
      print(`\n[${graph.places.find(({ id }) => id === (node as { place: string }).place)?.name}]`)
      for (const spoken of node.lines) print(line(spoken))
    } else if (node.kind === 'choice' || node.kind === 'speak') {
      const reply =
        input.kind === 'choice' && node.kind === 'choice'
          ? node.options[input.option]
          : input.kind === 'verdict'
            ? (node.kind === 'speak' ? node : node.say)?.[input.believed ? 'believed' : 'doubted']
            : undefined
      print(`  ? ${node.prompt}`)
      print(`  >> ${reply && 'label' in reply ? reply.label : JSON.stringify(input)}`)
      if (reply?.reply) print(line(reply.reply))
    }
    state = advanceStory(graph, state, input)
    node = findNode(graph, state.nodeId)
  }
  if (node.kind === 'ending') print(`\n== ${node.tone}: ${node.title}\n   ${node.text}`)
}

if (task === 'check') {
  for (const id of [first, ...rest]) {
    const problems = playProblems(id)
    print(`${problems.length === 0 ? 'OK ' : 'FIX'} ${id}`)
    for (const problem of problems) print(`   ${problem}`)
    const play = problems.length === 0 && getPlay(id, 'th')
    if (play) {
      const { endings, lines, choices } = playTest(play.story)
      print(
        `   ${lines} lines, ${choices} choices, ${endings.map((e) => `${e.id} ${e.share}%`).join(', ')}`,
      )
    }
  }
} else {
  const play = getPlay(first, (rest[0] ?? 'th') as Locale)
  if (!play) print(`no play ${first}`)
  else if (task === 'all') readAll(play.story)
  else readOnce(play.story, Number(rest[1] ?? Date.now() % 9973))
}
