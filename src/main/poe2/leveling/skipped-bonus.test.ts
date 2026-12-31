import { expect, it } from 'vitest'
import {
  CAMPAIGN,
  guideActs,
  LEVELING_ACTS,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  withMark,
  type LevelingActId,
  type LevelingMarks,
  type LevelingPerson
} from '../../../shared/poe2/leveling'
import { bonusesKnown } from '../../../shared/poe2/leveling/bonuses-known'
import { pointsLeft } from '../../../shared/poe2/leveling/points-left'
import { withNotes, type CampaignSigns } from '../live/campaign-signs'
import { pointsBySigns, visitsBySigns } from '../live/point-rewards'
import { game, readsGame } from './guide-from-files.test-support'
import { pretendGuide } from './leveling-pretend.test-support'

readsGame()

/** Where each bonus of points is, and whether it is given there or only in the town after it. */
const PLACES: Readonly<Record<string, readonly [area: string, given: 'there' | 'town']>> = {
  'a1-pontos-1': ['G1_11', 'there'],
  'a1-pontos-2': ['G1_13_1', 'town'],
  'a2-pontos-1': ['G2_4_1', 'there'],
  'a2-pontos-2': ['G2_8', 'town'],
  'a3-pontos-1': ['G3_3', 'there'],
  'a3-pontos-2': ['G3_16', 'there'],
  'a4-pontos-1': ['G4_2_2', 'town'],
  'a4-pontos-2': ['G4_4_3', 'there'],
  'a5-pontos-1': ['G5_6', 'town'],
  'a5-pontos-2': ['G5_4', 'there'],
  'a6-pontos-1': ['G6_5', 'there'],
  'a6-pontos-2': ['G_Endgame_Town', 'there']
}
const IS_BOOK = (id: string): boolean =>
  PLACES[id]![1] === 'there' && !['a3-pontos-2', 'a6-pontos-2'].includes(id)
const BONUSES = CAMPAIGN.rewards.flatMap(({ id, act, level, gives }) =>
  gives.points && level !== null ? [{ id, act, level, points: gives.points }] : []
)
const nodes = (count: number): number[] => Array.from({ length: count }, (_, at) => 90101 + at)
const guideOf = (phases: readonly (readonly [title: string, points: number])[]) =>
  pretendGuide(
    phases.map(([title, points]) => ({ title, nodes: nodes(points), gems: [['Contagion']] }))
  ).build
const GUIDES = {
  1: () => guideOf([['Level 1-100', 123]]),
  2: () =>
    guideOf([
      ['Campaign 1-64', 90],
      ['Mapping 65-100', 123]
    ]),
  4: () =>
    guideOf([
      ['Level 1-30', 50],
      ['Level 31-50', 75],
      ['Level 51-64', 90],
      ['Level 65-100', 123]
    ])
} as const
type Phases = keyof typeof GUIDES

/** The level each one does a bonus at. */
const PLAYERS = {
  'on time': (level: number) => level,
  'skipped the first': (level: number, at: number) => (at === 0 ? Infinity : level),
  'skipped three': (level: number, at: number) => ([0, 4, 7].includes(at) ? Infinity : level),
  'skipped one, back at 70': (level: number, at: number) => (at === 0 ? 70 : level),
  '2 levels early': (level: number) => level - 2,
  '2 levels late': (level: number) => level + 2,
  '4 levels late': (level: number) => level + 4
} as const
type Player = keyof typeof PLAYERS

/** What the app reads: all of the log, in a language that says the points or not, or what came after a
 *  level. */
type Log = { readonly from: number; readonly isWhole: boolean; readonly isEnglish?: true }
const LOGS = {
  'whole, Portuguese': { from: 1, isWhole: true },
  'whole, English': { from: 1, isWhole: true, isEnglish: true },
  'cut, from 30': { from: 30, isWhole: false },
  'cut, from 1': { from: 1, isWhole: false }
} as const satisfies Record<string, Log>

type Counted = {
  /** Levels that end with a point the person has, and nothing on the screen says so. */
  readonly silent: readonly number[]
  /** Asked for as sure without the person having it. */
  readonly wrong: readonly string[]
  /** Times the line came to who has none, who says so each time. */
  readonly asked: number
  /** Of those, the ones that came for going into the place, with nothing done there yet. */
  readonly onEntry: number
}

const guides: Partial<Record<Phases, ReturnType<typeof guideActs>>> = {}

/** Somebody who plays all the campaign and does what the screen says. In the town, they answer before they
 *  are given what they came for. `idleVisits`: how many times they go into each place, do nothing and come
 *  back, before the one that counts. `isHeld`: what falls in a place is a book, which they only use a level
 *  after saying that they have no point. `isMistaken`: they say so once with each new point in hand. */
function play(
  phases: Phases,
  player: Player,
  log: Log,
  {
    idleVisits = 0,
    isHeld = false,
    isMistaken = false
  }: {
    readonly idleVisits?: number
    readonly isHeld?: boolean
    readonly isMistaken?: boolean
  } = {}
): Counted {
  const guide = (guides[phases] ??= guideActs(GUIDES[phases](), game))
  const { from } = log
  let signs: CampaignSigns = { isWhole: log.isWhole, upTo: null, area: null, list: [] }
  let marks: LevelingMarks = NO_MARKS
  let clock = 0
  let level = from
  let act: LevelingActId = 1
  let has = 0
  let held = 0
  const wrongs = new Set<number>()
  const silent: number[] = []
  const wrong: string[] = []
  let asked = 0
  let onEntry = 0
  const note = (one: { is: 'place'; code: string } | { is: 'points' }): void => {
    clock += 1
    const at = new Date(Date.UTC(2026, 0, 1) + clock * 1000).toISOString()
    signs = withNotes(signs, [
      one.is === 'place' ? { ...one, at, level, seed: `${clock}` } : { ...one, at }
    ])
  }
  const person = (): Partial<LevelingPerson> => {
    const read = pointsBySigns(signs.list, {
      isCut: !log.isWhole,
      act,
      lost: new Set(),
      area: signs.area
    })
    return {
      act,
      actNow: act,
      rewards: new Set(read.taken),
      absent: new Set(read.absent),
      taken: new Set(nodes(held)),
      clues: {
        going: read.going,
        been: visitsBySigns(signs.list, { area: signs.area, lost: new Set() })
      }
    }
  }
  /** Looks at the screen and answers until it has nothing more to say. */
  const look = (isEntry = false): void => {
    held = Math.max(held, Math.min(has, 1))
    for (let turn = 0; ; turn += 1) {
      const now = { ...NOBODY, level, ...person() }
      const sure = [
        ...pointsLeft(
          LEVELING_ACTS.flatMap((one) => guide[one].points ?? []),
          { ...now, bonuses: bonusesKnown(marks, now, game.isFree), isFree: game.isFree }
        ).values()
      ].find(({ isSure }) => isSure)
      const plan = makePlan({
        build: 'a',
        path: '',
        guide,
        edits: NO_EDITS,
        marks,
        person: now,
        isFree: game.isFree,
        said: null
      })
      const steps = plan.acts.flatMap((one) => one.steps)
      const spare = steps.find(({ id }) => id === plan.spare)
      if (turn > 80) {
        wrong.push(`${level}: never ends`)
        return
      }
      if (sure) {
        if (sure.take > has - held) {
          wrong.push(`${level}: asks for ${sure.take}, with ${has - held} to spend`)
          return
        }
        held += sure.take
        continue
      }
      // Gems, pieces and the rest are done as they come: only the points are counted here.
      const others = steps.filter(
        ({ id, kind, level: when }) =>
          kind !== 'points' && !id.includes('ponto') && !(id in marks.steps) && (when ?? 0) <= level
      )
      if (others.length > 0) {
        const done = Object.fromEntries(others.map(({ id }) => [id, true]))
        marks = { ...marks, steps: { ...marks.steps, ...done } }
        continue
      }
      if (!spare) {
        return
      }
      if (has > held && isMistaken && !wrongs.has(has - level)) {
        wrongs.add(has - level)
        marks = withMark(marks, spare, true)
        continue
      }
      if (has > held) {
        held += 1
        continue
      }
      asked += 1
      onEntry += Number(isEntry)
      marks = withMark(marks, spare, true)
    }
  }
  const isDone = new Set<string>()
  let books = 0
  const doneAt = (at: number): number => PLAYERS[player](BONUSES[at]!.level, at)
  BONUSES.forEach((one, at) => {
    if (doneAt(at) < from) {
      isDone.add(one.id)
    }
  })
  const giveOf = (points: number): void => {
    has += points
    if (log.isEnglish) {
      note({ is: 'points' })
    }
  }
  has = from - 1 + 2 * isDone.size
  held = has
  for (level = from; level <= 100; level += 1) {
    has += Number(level > from)
    act = Math.max(...BONUSES.filter((one) => one.level <= level).map((one) => one.act), 1) as never
    const inTown = `G${act}_town`
    if (level > 66) {
      note({ is: 'place', code: 'MapPretend' })
    }
    look()
    while (books > 0) {
      books -= 1
      giveOf(2)
      look()
    }
    BONUSES.forEach((one, at) => {
      if (isDone.has(one.id) || doneAt(at) !== level) {
        return
      }
      isDone.add(one.id)
      const [area, given] = PLACES[one.id]!
      for (let visit = 0; visit <= idleVisits; visit += 1) {
        note({ is: 'place', code: area })
        look(area !== 'G_Endgame_Town')
        const isTheOne = visit === idleVisits
        if (isTheOne && given === 'there') {
          if (isHeld && IS_BOOK(one.id)) {
            books += 1
          } else {
            giveOf(one.points)
          }
        }
        note({ is: 'place', code: area === 'G_Endgame_Town' ? 'MapPretend' : inTown })
        look()
        if (isTheOne && given === 'town') {
          giveOf(one.points)
        }
        look()
        note({ is: 'place', code: 'G9_field' })
        look()
      }
    })
    if (held > 0 && has > held) {
      silent.push(level)
    }
  }
  return { silent, wrong, asked, onEntry }
}

/** The most times the line may come to who has no point left, by what the app reads. */
const MOST_ASKED = {
  'whole, Portuguese': 5,
  'whole, English': 1,
  'cut, from 30': 21,
  'cut, from 1': 29
} as const satisfies Record<keyof typeof LOGS, number>
const CASES = ([1, 2, 4] as const).flatMap((phases) =>
  (Object.keys(PLAYERS) as Player[]).flatMap((player) =>
    (Object.keys(LOGS) as (keyof typeof LOGS)[]).map((log) => ({ phases, player, log }))
  )
)

it.each(CASES)(
  'counts each bonus by itself until level 100: $phases phases, $player, log $log',
  ({ phases, player, log }) => {
    const { asked, ...rest } = play(phases, player, LOGS[log])
    expect(rest).toEqual({ silent: [], wrong: [], onEntry: 0 })
    expect(asked).toBeLessThanOrEqual(MOST_ASKED[log])
  }
)

/** The most levels that may end silent for who does not do as the screen asks, by what the app reads. */
const MOST_SILENT = {
  'whole, Portuguese': { isHeld: 6, isMistaken: 34, idleVisits: 4 },
  'whole, English': { isHeld: 0, isMistaken: 0, idleVisits: 0 },
  'cut, from 30': { isHeld: 4, isMistaken: 22, idleVisits: 4 },
  'cut, from 1': { isHeld: 6, isMistaken: 34, idleVisits: 4 }
} as const satisfies Record<keyof typeof LOGS, unknown>

it.each(Object.keys(LOGS) as (keyof typeof LOGS)[])(
  'comes back to who said no and has the point later, log %s',
  (log) => {
    const ways = { isHeld: true, isMistaken: true, idleVisits: 2 } as const
    for (const way of ['isHeld', 'isMistaken', 'idleVisits'] as const) {
      const { silent, wrong } = play(2, 'on time', LOGS[log], { [way]: ways[way] })
      expect(wrong).toEqual([])
      expect(silent.length).toBeLessThanOrEqual(MOST_SILENT[log][way])
    }
  }
)

it('asks no more of who does all on time and is right', () => {
  const askedIn = (log: keyof typeof LOGS): number => play(2, 'on time', LOGS[log]).asked
  expect((Object.keys(LOGS) as (keyof typeof LOGS)[]).map(askedIn)).toEqual([5, 0, 11, 17])
})

it('asks once for each time they leave the place, and once more after the town that gives it', () => {
  const asked = (idle: number): number =>
    play(2, 'on time', LOGS['cut, from 1'], { idleVisits: idle }).asked
  // Seven fall in the place and four are given in the town after it. The town of the endgame is new once.
  expect(asked(2) - asked(1)).toBe(7 + 4 * 2)
})
