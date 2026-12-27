// What the main process would tell of an invented character that just died.
import { LIVE_OFF, OWN_SLOTS, type LiveState, type OwnNumbers } from '../../../../shared/poe2/live'
import { useLive as useLog } from '../live/live-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { endFallen } from './fallen-offer'
import { PRETEND_BUILD, pretendStats } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

const measured = (): OwnNumbers => {
  const stats = pretendStats({ spec: 1 })
  return {
    status: 'calculated',
    stats: {
      ...stats,
      resources: { ...stats.resources, life: 398, energyShield: 121 },
      resistances: {
        ...stats.resistances,
        fire: { value: -8, overCap: 0, max: 75 },
        cold: { value: 31, overCap: 0, max: 75 }
      }
    },
    ownPieces: 11,
    unread: [],
    withoutAscendancy: false,
    progress: 'start'
  }
}

/** `dressed`: the app knows every piece the person wears. */
export function tellDeath(options: {
  readonly dressed?: boolean
  readonly more?: Partial<LiveState>
}): void {
  const { dressed = true, more } = options
  const taken = PRETEND_BUILD.sets.trees[4]!.nodes.slice(1, 32)
  const state: LiveState = {
    ...LIVE_OFF,
    on: true,
    ai: 'on',
    className: 'witch',
    character: { level: 30, taken, source: 'game-log', at: '2026-01-01T00:00:00Z' },
    characters: [{ id: 'invented', className: 'witch', level: 30, points: taken.length }],
    death: '2026/12/01 21:10:00',
    playTime: { level: 38, since: '19:05', isOpen: true },
    ...more
  }
  const slots = dressed ? OWN_SLOTS.slice(0, 11) : []
  const pieces = {
    ...useOwnPieces.getState().pieces,
    whose: 'character' as const,
    character: 'invented',
    worn: slots.map((slot) => ({
      slot,
      name: null,
      base: null,
      kind: null,
      rarity: 'rare' as const
    }))
  }
  pretendAlso({
    poe2Live: {
      get: async () => state,
      getPieces: async () => pieces,
      numbers: async () =>
        dressed ? measured() : { status: 'not-calculated', reason: 'no-pieces' }
    }
  })
  useOwnPieces.setState({ pieces })
  useLog.setState({ state })
  endFallen('2026/12/01 08:00:00')
}
