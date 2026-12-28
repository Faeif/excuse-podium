import { episodeSituations, LOCALES, SharedEpisode } from '@ep/contracts'
import { describe, expect, it } from 'vitest'
import { listCatalogSummaries } from './catalog.ts'
import { catalogRoomEpisode } from './catalogRoom.ts'

const NOTES_LIMIT = 1000

describe('a catalogue story played by a group', () => {
  it.each(LOCALES)('fits a room for every story in %s', (locale) => {
    for (const { id } of listCatalogSummaries({})) {
      const room = catalogRoomEpisode(id, locale)
      expect(SharedEpisode.parse(room?.episode), id).toEqual(room?.episode)
      expect(room?.directorNotes.length, id).toBeLessThanOrEqual(NOTES_LIMIT)
      expect(
        room?.episode.cast.filter(({ role }) => role === 'lead'),
        id,
      ).toHaveLength(1)
    }
  })

  it('opens every round with the premise, then a different problem', () => {
    const room = catalogRoomEpisode('s01-summoned-rider-hero', 'en')
    const situations = room ? episodeSituations(room.episode) : []
    expect(new Set(situations).size).toBe(4)
    for (const situation of situations) expect(situation).toContain(room?.episode.text.situation)
  })

  it('keeps the secrets out of what players receive', () => {
    const room = catalogRoomEpisode('s01-summoned-rider-hero', 'en')
    expect(room?.directorNotes).toContain('Uncle Pon')
    expect(JSON.stringify(room?.episode)).not.toContain('perfect alibi')
  })

  it('has nothing for an unknown story', () => {
    expect(catalogRoomEpisode('no-such-story', 'th')).toBeNull()
  })
})
