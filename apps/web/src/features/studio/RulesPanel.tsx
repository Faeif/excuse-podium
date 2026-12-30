import {
  BOX_STYLES,
  type CreatedStory,
  HUD_STYLES,
  CREATED_STORY_LIMITS as LIMITS,
  partyStory,
  STORY_FORMATS,
  type StoryFormat,
  THEME_FONTS,
  type WeeklyPromptView,
} from '@ep/contracts'
import { type Edit, setHelper } from '@ep/contracts/story-edit'
import { normalizeLocale } from '@ep/i18n'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useRoute } from 'wouter'
import { Button, buttonClass } from '../../ui/Button.tsx'
import { Choice } from '../../ui/Choice.tsx'
import { Input } from '../../ui/Field.tsx'
import { Picker } from '../../ui/Picker.tsx'
import { Switch } from '../../ui/Switch.tsx'
import { fetchWeeklyPrompt } from '../solo/extrasApi.ts'
import { Labelled } from './Labelled.tsx'
import { OldLiesEditor } from './OldLiesEditor.tsx'
import { PartEditor } from './PartEditor.tsx'
import { useStudioContext } from './studioContext.ts'

const ROUNDS = ['1', '2', '3', '4', '5'] as const

const patchRules =
  (patch: Partial<CreatedStory['rules']>): Edit =>
  (story) => ({ ...story, rules: { ...story.rules, ...patch } })

/** How hard it is to talk anyone round. */
export function RulesPanel() {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { rules } = story
  return (
    <>
      <Choice
        label={t('rules.judge')}
        value={rules.judge}
        options={(['ai', 'words'] as const).map((value) => ({
          value,
          label: t(`rules.judges.${value}`),
        }))}
        onPick={(judge) => edit(patchRules({ judge }))}
      />
      <p className="text-small text-cream-dim">{t(`rules.judgeHint.${rules.judge}`)}</p>
      <Choice
        label={t('rules.strictness')}
        value={rules.strictness}
        options={(['easy', 'normal', 'strict'] as const).map((value) => ({
          value,
          label: t(`rules.strict.${value}`),
        }))}
        onPick={(strictness) => edit(patchRules({ strictness }))}
      />
      {rules.judge === 'ai' && (
        <Choice
          label={t('rules.rounds')}
          value={ROUNDS[rules.rounds - 1]}
          options={ROUNDS.map((value) => ({ value, label: value }))}
          onPick={(value) => edit(patchRules({ rounds: Number(value) }))}
        />
      )}
      <WordList kind="must" />
      <WordList kind="banned" />
      <OpenUgcSettings />
      <WeeklyPromptRule />
      <PartEditor />
      <OldLiesEditor />
      {rules.judge === 'ai' && <CastRules />}
      <WithFriends />
    </>
  )
}

/** Open UGC discovery format, tags, box/HUD theme, and asymmetric multiplayer roleBriefs. */
function OpenUgcSettings() {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const theme = story.theme ?? {
    boxStyle: 'showtime' as const,
    font: 'display' as const,
    hudStyle: 'podium' as const,
  }
  const roleBriefs = story.roleBriefs ?? []

  return (
    <div className="flex flex-col gap-3 rounded-card border-2 border-cream/15 bg-ink-soft p-3.5">
      <strong className="font-display text-caption font-black text-marquee">
        {t('openUgc.formatHeading')}
      </strong>
      <Picker
        label={t('openUgc.formatLabel')}
        value={story.format ?? ''}
        options={[
          { value: '', label: t('openUgc.formatNone') },
          ...STORY_FORMATS.map((f) => ({ value: f, label: f })),
        ]}
        onPick={(next) =>
          edit((current) => {
            if (!next) {
              const { format: _, ...rest } = current
              return rest
            }
            return { ...current, format: next as StoryFormat }
          })
        }
      />
      <Labelled label={t('openUgc.tagsLabel')}>
        <Input
          value={(story.tags ?? []).join(', ')}
          placeholder={t('openUgc.tagsPlaceholder')}
          onChange={(e) => {
            const tags = e.target.value
              .split(',')
              .map((s) => s.trim().slice(0, LIMITS.tag))
              .filter(Boolean)
              .slice(0, LIMITS.tags)
            edit(
              (current) => ({ ...current, tags: tags.length > 0 ? tags : undefined }),
              'story-tags',
            )
          }}
        />
      </Labelled>

      <strong className="mt-1 font-display text-caption font-black text-marquee">
        {t('openUgc.themeHeading')}
      </strong>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Picker
          label={t('openUgc.boxStyle')}
          value={theme.boxStyle}
          options={BOX_STYLES.map((v) => ({ value: v, label: v }))}
          onPick={(boxStyle) => edit((cur) => ({ ...cur, theme: { ...theme, boxStyle } }))}
        />
        <Picker
          label={t('openUgc.font')}
          value={theme.font}
          options={THEME_FONTS.map((v) => ({ value: v, label: v }))}
          onPick={(font) => edit((cur) => ({ ...cur, theme: { ...theme, font } }))}
        />
        <Picker
          label={t('openUgc.hudStyle')}
          value={theme.hudStyle}
          options={HUD_STYLES.map((v) => ({ value: v, label: v }))}
          onPick={(hudStyle) => edit((cur) => ({ ...cur, theme: { ...theme, hudStyle } }))}
        />
      </div>

      <strong className="mt-1 font-display text-caption font-black text-marquee">
        {t('openUgc.rolesHeading')}
      </strong>
      {roleBriefs.map((brief) => (
        <div
          key={brief.seat}
          className="flex flex-col gap-2 rounded-md border border-cream/15 bg-ink p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-caption font-bold text-marquee">
              {t('openUgc.seat', { seat: brief.seat })}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                edit((cur) => ({
                  ...cur,
                  roleBriefs: (cur.roleBriefs ?? []).filter((b) => b.seat !== brief.seat),
                }))
              }
            >
              {t('openUgc.removeRole')}
            </Button>
          </div>
          <Input
            aria-label={t('openUgc.roleTitle')}
            value={brief.title}
            maxLength={60}
            placeholder={t('openUgc.roleTitle')}
            onChange={(e) =>
              edit(
                (cur) => ({
                  ...cur,
                  roleBriefs: (cur.roleBriefs ?? []).map((b) =>
                    b.seat === brief.seat ? { ...b, title: e.target.value } : b,
                  ),
                }),
                `role-${brief.seat}-title`,
              )
            }
          />
          <Input
            aria-label={t('openUgc.roleSecret')}
            value={brief.secret}
            maxLength={220}
            placeholder={t('openUgc.roleSecret')}
            onChange={(e) =>
              edit(
                (cur) => ({
                  ...cur,
                  roleBriefs: (cur.roleBriefs ?? []).map((b) =>
                    b.seat === brief.seat ? { ...b, secret: e.target.value } : b,
                  ),
                }),
                `role-${brief.seat}-secret`,
              )
            }
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        disabled={roleBriefs.length >= 16}
        onClick={() => {
          const nextSeat = roleBriefs.reduce((max, b) => Math.max(max, b.seat), 0) + 1
          edit((cur) => ({
            ...cur,
            roleBriefs: [
              ...(cur.roleBriefs ?? []),
              { seat: nextSeat, title: `Role ${nextSeat}`, secret: 'Secret mission' },
            ],
          }))
        }}
      >
        {t('openUgc.addRole')}
      </Button>
    </div>
  )
}

/** Lets creators opt their story into the active weekly writing prompt (same field as Story Chat & MCP). */
function WeeklyPromptRule() {
  const { story, edit } = useStudioContext()
  const { t, i18n } = useTranslation('studio')
  const locale = normalizeLocale(i18n.language)
  const [prompt, setPrompt] = useState<WeeklyPromptView | null>(null)

  useEffect(() => {
    let active = true
    fetchWeeklyPrompt(locale)
      .then((view) => active && setPrompt(view))
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [locale])

  if (!prompt) return null
  const isJoined = story.promptWeek === prompt.week
  return (
    <section className="flex flex-col gap-2 rounded-card border-2 border-marquee/60 bg-ink-soft p-3">
      <p className="font-display text-caption font-bold text-marquee">{t('rules.weeklyHeading')}</p>
      <p className="font-display text-label font-black text-cream">{prompt.title}</p>
      <Switch
        isOn={isJoined}
        onChange={(isOn) =>
          edit((current) => {
            if (isOn) return { ...current, promptWeek: prompt.week }
            const { promptWeek: _, ...rest } = current
            return rest
          })
        }
      >
        <strong className="block font-display text-label">
          {t('rules.weeklyToggle', { week: prompt.week })}
        </strong>
        <span className="text-small text-cream-dim">{t('rules.weeklyHint')}</span>
      </Switch>
      {story.promptWeek && story.promptWeek !== prompt.week && (
        <p className="text-caption text-cream-dim">
          {t('rules.weeklyTagged', { week: story.promptWeek })}
        </p>
      )}
    </section>
  )
}

/** What the cast does around a question, unless the story is better without it. */
function CastRules() {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const { witness = true, bets = true, stake = '' } = story.rules
  return (
    <>
      <Picker
        label={t('rules.helper')}
        value={story.helper ?? ''}
        options={[
          { value: '', label: t('rules.noHelper') },
          ...story.cast.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        onPick={(who) => edit(setHelper(who || undefined))}
      />
      <p className="text-small text-cream-dim">{t('rules.helperHint')}</p>
      <Switch isOn={witness} onChange={(isOn) => edit(patchRules({ witness: isOn }))}>
        <strong className="block font-display text-label">{t('rules.witness')}</strong>
        <span className="text-small text-cream-dim">{t('rules.witnessHint')}</span>
      </Switch>
      <Switch isOn={bets} onChange={(isOn) => edit(patchRules({ bets: isOn }))}>
        <strong className="block font-display text-label">{t('rules.bets')}</strong>
        <span className="text-small text-cream-dim">{t('rules.betsHint')}</span>
      </Switch>
      {bets && (
        <Labelled label={t('rules.stake')}>
          <Input
            value={stake}
            maxLength={LIMITS.stake}
            placeholder={t('rules.stakeExample')}
            onChange={({ target }) => edit(patchRules({ stake: target.value }))}
          />
        </Labelled>
      )}
    </>
  )
}

/** What a group gets out of the same story, so nobody has to make it twice. */
function WithFriends() {
  const { story } = useStudioContext()
  const [, params] = useRoute('/create/:slug')
  const slug = params?.slug && params.slug !== 'new' ? params.slug : null
  const { t } = useTranslation('studio')
  const party = useMemo(() => partyStory('preview', story)?.episode, [story])
  return (
    <section
      aria-labelledby="with-friends"
      className="flex flex-col gap-3 rounded-card border-2 border-logic p-4"
    >
      <h3 id="with-friends" className="font-display text-lead font-black">
        {t('friends.heading')}
      </h3>
      <p className="text-small text-cream-dim">{t(party ? 'friends.hint' : 'friends.none')}</p>
      <ol className="flex flex-col gap-2">
        {party?.roundSituations?.map((round, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rounds are only ever listed in order
          <li key={index} className="flex gap-3 text-label">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-pill bg-logic font-display font-black">
              {index + 1}
            </span>
            {round}
          </li>
        ))}
      </ol>
      {party && (
        <p className="text-small text-cream-dim">
          {t('friends.cast', {
            names: party.cast.map(({ id }) => party.text.cast[id]?.name).join(', '),
          })}
        </p>
      )}
      {party && slug && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href={`/room/new/setup?stage=${slug}&preset=duo&format=alibi-sync`}
            className={buttonClass('secondary', 'sm')}
          >
            {t('friends.launchDuo')}
          </Link>
          <Link
            href={`/room/new/setup?stage=${slug}&format=courtroom-duel`}
            className={buttonClass('secondary', 'sm')}
          >
            {t('friends.launchDuel')}
          </Link>
        </div>
      )}
    </section>
  )
}

function WordList({ kind }: { kind: 'must' | 'banned' }) {
  const { story, edit } = useStudioContext()
  const { t } = useTranslation('studio')
  const [word, setWord] = useState('')
  const words = story.words[kind]
  const set = (next: string[]) =>
    edit((current) => ({ ...current, words: { ...current.words, [kind]: next } }))
  const isFull = words.length >= LIMITS.words
  const add = word.trim()
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!add || isFull || words.includes(add)) return
        set([...words, add])
        setWord('')
      }}
      className="flex flex-col gap-2"
    >
      <Labelled label={t(`rules.${kind}`)}>
        <span className="flex gap-2">
          <Input
            value={word}
            maxLength={LIMITS.word}
            disabled={isFull}
            onChange={(event) => setWord(event.target.value)}
          />
          <Button type="submit" size="sm" variant="secondary" disabled={!add || isFull}>
            {t('rules.addWord')}
          </Button>
        </span>
      </Labelled>
      <ul className="flex flex-wrap gap-2">
        {words.map((item) => (
          <li key={item}>
            <button
              type="button"
              aria-label={t('rules.removeWord', { word: item })}
              onClick={() => set(words.filter((other) => other !== item))}
              className={`min-h-11 cursor-pointer rounded-pill border-2 px-3 text-label focus-visible:outline-3 focus-visible:outline-cream ${kind === 'must' ? 'border-saved text-saved' : 'border-onair text-onair'}`}
            >
              {item} ✕
            </button>
          </li>
        ))}
      </ul>
    </form>
  )
}
