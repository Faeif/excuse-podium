import { readFileSync } from 'node:fs'
import { SKILL_IDS, type SkillId } from '@ep/contracts'

export interface Skill {
  /** Tells the AI when to read it. */
  when: string
  text: string
}

function loadSkill(id: SkillId): Skill {
  const file = readFileSync(new URL(`../skills/${id}.md`, import.meta.url), 'utf8')
  const [, when, text] = /^Read this when (.+)\.\n\n([\s\S]+)$/.exec(file) ?? []
  if (!when || !text) throw new Error(`skill ${id} does not start with "Read this when"`)
  return { when, text: text.trim() }
}

export const loadSkills = () =>
  Object.fromEntries(SKILL_IDS.map((id) => [id, loadSkill(id)])) as Record<SkillId, Skill>
