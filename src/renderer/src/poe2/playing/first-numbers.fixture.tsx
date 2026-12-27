// An invented character at its beginning, beside a file of the game's planner that says no pieces.
import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import {
  LIVE_OFF,
  NO_PIECES,
  type LiveState,
  type OwnNumbers,
  type OwnPieces
} from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { useLive as useLog } from '../live/live-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showPlanner } from './planner-file.fixture-data'
import { pretendStats } from './pretend-build.fixture-data'
import { Full, pause, type Story } from './pretend-app.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

const WORN: OwnPieces = {
  ...NO_PIECES,
  whose: 'character',
  worn: [
    { slot: 'Weapon 1', name: 'Doom Chant', base: null, kind: 'wand', rarity: 'rare' },
    { slot: 'Ring 1', name: 'Sapphire Ring', base: null, kind: 'ring', rarity: 'magic' }
  ]
} as OwnPieces

/** As the engine measures this Witch at each level, with one ring of +30 life. */
const MEASURED = {
  2: { life: 84, energyShield: 10, mana: 68, elemental: 0, progress: 'start' },
  40: { life: 540, energyShield: 26, mana: 250, elemental: null, progress: 'unknown' }
} as const

type Moment = {
  readonly level: number
  readonly taken: readonly number[]
  readonly className?: LiveState['className']
  readonly hasPieces?: boolean
}

function numbersAt({ level, hasPieces }: Moment): OwnNumbers {
  if (!hasPieces) {
    return { status: 'not-calculated', reason: 'no-pieces' }
  }
  const { life, energyShield, mana, elemental, progress } = MEASURED[level === 40 ? 40 : 2]
  const stats = pretendStats({ spec: 1 })
  const resistance = (value: number | null) => ({ ...stats.resistances.fire, value, overCap: 0 })
  return {
    status: 'calculated',
    stats: {
      ...stats,
      offence: { ...stats.offence, fullDps: 9, combinedDps: 9, totalDps: 9 },
      resources: {
        life,
        energyShield,
        mana,
        spirit: null,
        spiritReserved: null,
        spiritUnreserved: null
      },
      resistances: {
        fire: resistance(elemental),
        cold: resistance(elemental),
        lightning: resistance(elemental),
        chaos: resistance(0)
      }
    } satisfies Poe2CalculatedStats,
    ownPieces: 2,
    unread: [],
    withoutAscendancy: false,
    progress
  }
}

function show(story: Story, moment: Moment): void {
  const { level, taken, className = 'witch', hasPieces } = moment
  const pieces = hasPieces ? WORN : NO_PIECES
  showPlanner({ canFollow: false, ...story }, pieces)
  const state: LiveState = {
    ...LIVE_OFF,
    on: true,
    ai: 'on',
    className,
    character: { level, taken, source: 'game-log', at: '2026-01-01T00:00:00Z' },
    characters: [{ id: 'invented', className, level, points: taken.length }]
  }
  pretendAlso({
    poe2Live: {
      get: async () => state,
      getPieces: async () => pieces,
      numbers: async () => numbersAt(moment)
    }
  })
  useLog.setState({ state })
}

const at = (story: Story, moment: Moment): ReturnType<typeof defineFixture> =>
  defineFixture({
    setup: () => show(story, moment),
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show(story, moment)
      // The numbers are measured a moment after the last change.
      await pause()
      await pause()
      await pause()
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })

const FIRST = [44871]
/** As the build orders them. */
const FORTY = bigBuild.source.plan.points
  .filter(({ ofAscendancy }) => !ofAscendancy)
  .slice(0, 38)
  .map(({ node }) => node)

/** The last one is beside the others, and in no stage of the build. */
const OFF = [44871, 56216, 9485, 60685, 42736, 4203, 49046, 8569, 7405, 4850]

export const playing = at({ tab: 'playing' }, { level: 2, taken: FIRST })
export const playingEnglish = at({ tab: 'playing', language: 'en' }, { level: 2, taken: FIRST })
export const playingPieces = at({ tab: 'playing' }, { level: 2, taken: FIRST, hasPieces: true })
export const playingForty = at({ tab: 'playing' }, { level: 40, taken: FORTY, hasPieces: true })
export const playingOff = at({ tab: 'playing' }, { level: 11, taken: OFF })
export const playingOther = at(
  { tab: 'playing' },
  { level: 2, taken: [59915], className: 'mercenary' }
)
export const tree = at({ tab: 'tree' }, { level: 2, taken: FIRST })
export const treePieces = at({ tab: 'tree' }, { level: 2, taken: FIRST, hasPieces: true })
export const build = at({ tab: 'build' }, { level: 2, taken: FIRST })
