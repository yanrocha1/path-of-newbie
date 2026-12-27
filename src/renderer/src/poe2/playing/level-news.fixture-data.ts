// What the main process would tell of an invented character that went up some levels.
import { LIVE_OFF, type LiveState, type OwnNumbers } from '../../../../shared/poe2/live'
import type { LevelDone, LevelNews } from '../../../../shared/poe2/live/level-news'
import { useLive as useLog } from '../live/live-store'
import { pretendStats } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

const measured = (): OwnNumbers => ({
  status: 'calculated',
  stats: pretendStats({ spec: 1 }),
  ownPieces: 9,
  unread: [],
  withoutAscendancy: false,
  progress: 'unknown'
})

export function tellLevel(
  news: Omit<LevelNews, 'of'> | null,
  level: number,
  taken: readonly number[]
): void {
  let state: LiveState = {
    ...LIVE_OFF,
    on: true,
    ai: 'on',
    className: 'witch',
    character: { level, taken, source: 'game-log', at: '2026-01-01T00:00:00Z' },
    characters: [{ id: 'invented', className: 'witch', level, points: taken.length }],
    ...(news && { levelNews: { ...news, of: 'invented' } })
  }
  const done = async (did: LevelDone): Promise<LiveState> => {
    const { levelNews: left, ...rest } = state
    const skills = left?.skills.filter(({ name }) => !did.skills.includes(name)) ?? []
    state =
      left && skills.length > 0
        ? { ...rest, levelNews: { ...left, skills, point: false, stage: null } }
        : rest
    return state
  }
  pretendAlso({
    poe2Live: { get: async () => state, numbers: async () => measured(), levelDone: done }
  })
  useLog.setState({ state })
}

export const ONE_LEVEL: Omit<LevelNews, 'of'> = {
  level: 22,
  after: 21,
  point: true,
  stage: null,
  skills: [
    {
      name: 'Essence Drain',
      isNew: false,
      level: null,
      supports: [{ name: 'Rapid Casting II', instead: 'Rapid Casting I' }]
    },
    {
      name: 'Orb of Storms',
      isNew: true,
      level: 5,
      supports: [
        { name: 'Magnified Area I', instead: null },
        { name: 'Prolonged Duration I', instead: null }
      ]
    }
  ]
}
