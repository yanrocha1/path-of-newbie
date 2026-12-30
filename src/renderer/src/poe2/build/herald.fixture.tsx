// An invented monk whose damage is the explosion of a Herald, or cannot be calculated, and who takes no
// chaos damage. The numbers are the ones the engine and the app give for the build of
// src/main/poe2/engine/herald-explosion.test.ts.
import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import type { OwnNumbers } from '../../../../shared/poe2/live'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { showMonk } from '../live/own-and-goal.fixture-data'
import { Full, pause, type Story } from '../playing/pretend-app.fixture-data'
import { pretendStats } from '../playing/pretend-build.fixture-data'
import { pretendAlso } from '../playing/pretend-main.fixture-data'
import { Poe2Shell } from '../shell/Poe2Shell'
import { showGearOf, showWeaponSet } from './gear-view'

const HERALD: NonNullable<Poe2CalculatedStats['offence']['herald']> = {
  name: 'Herald of Chayula',
  level: 20,
  source: 'Whirling Assault',
  decay: 108,
  increased: 1.92,
  decayPerHit: 207.36,
  hitSet: 1,
  scale: 1.9494,
  explosionSet: 1,
  full: 1076,
  rest: 0.6,
  usualHits: 0.369,
  usualCycle: 14.7,
  hits: 0.369,
  cycle: 14.7,
  stored: 1078.82,
  explosion: 2103.05,
  damagePerSecond: 143.06,
  attack: 58.8,
  attackSkill: 'Whirling Assault',
  isShown: true
}
const resistance = (value: number) => ({ value, overCap: 0, max: 75 })
type Stage = Parameters<typeof pretendStats>[0]

type Kind = 'explosion' | 'part' | 'beside' | 'slow'
/** What the engine and the app give for the same monk, with each kind of damage. */
const OF: Record<Kind, readonly [string, number, Partial<Poe2CalculatedStats['offence']>]> = {
  explosion: ['Herald of Chayula', 143.06, { herald: HERALD }],
  part: ['Blood Hunt', 19.8, { unknown: 'stored', unknownSkill: 'Blood Hunt' }],
  beside: [
    'Whirling Assault',
    3742,
    { herald: { ...HERALD, damagePerSecond: 126.7, attack: 3742, isShown: false } }
  ],
  slow: [
    'Herald of Chayula',
    26.3,
    { herald: { ...HERALD, usualHits: 0.059, hits: 0.059, usualCycle: 168.8, cycle: 168.8 } }
  ]
}

function statsOf(stage: Stage, kind: Kind): Poe2CalculatedStats {
  const stats = pretendStats(stage)
  const [mainSkill, damage, facts] = OF[kind]
  return {
    ...stats,
    phase: {
      ...stats.phase,
      level: 92,
      className: 'Monk',
      ascendancy: 'Acolyte of Chayula',
      mainSkill
    },
    offence: {
      ...stats.offence,
      fullDps: null,
      combinedDps: damage,
      totalDps: damage,
      ...facts
    },
    resources: { ...stats.resources, life: 1, energyShield: 3120 },
    resistances: {
      fire: resistance(61),
      cold: resistance(75),
      lightning: resistance(58),
      chaos: resistance(-56)
    },
    chaosImmune: true
  }
}

const monk = (
  story: Story,
  shown: { readonly kind?: Kind; readonly isOpen?: true; readonly whose?: 'goal' } = {}
): ReturnType<typeof defineFixture> => {
  const { kind = 'explosion', isOpen, whose = 'own' } = shown
  const show = (): void => {
    showMonk(story)
    const own: OwnNumbers = {
      status: 'calculated',
      stats: statsOf({ spec: 5, itemSet: 1, skillSet: 5 }, kind),
      ownPieces: 6,
      unread: [],
      withoutAscendancy: false,
      attributes: { free: 0, fixed: { str: 24, dex: 31, int: 103 }, said: false },
      progress: 'end'
    }
    const calculated = { status: 'calculated' as const, phaseKey: 'pretend' }
    pretendAlso({
      poe2Live: { numbers: async () => own },
      poe2Engine: {
        selectPhase: async (stage) => ({
          ...calculated,
          fromCache: false,
          stats: statsOf(stage, kind)
        }),
        numbersAt: async (stage) => ({ ...calculated, values: statsOf(stage, kind) })
      }
    })
    showGearOf(whose)
    showWeaponSet(1)
  }
  return defineFixture({
    setup: show,
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      await pause()
      if (isOpen) {
        const line = document.querySelector<HTMLElement>('.bd-herald button')!
        line.click()
        await pause()
        line.scrollIntoView({ block: 'center' })
        await pause()
      }
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

export const build = monk({ tab: 'build' })
export const buildGoal = monk({ tab: 'build' }, { whose: 'goal' })
export const buildOpen = monk({ tab: 'build' }, { isOpen: true })
export const buildOpenEnglish = monk({ tab: 'build', language: 'en' }, { isOpen: true })
export const playing = monk({ tab: 'playing' })
export const tree = monk({ tab: 'tree' })
export const unknown = monk({ tab: 'build' }, { kind: 'part' })
export const unknownPlaying = monk({ tab: 'playing' }, { kind: 'part' })
export const beside = monk({ tab: 'build' }, { kind: 'beside', isOpen: true })
export const slow = monk({ tab: 'build' }, { kind: 'slow', isOpen: true })
