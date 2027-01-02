import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { treeIn } from '../../../shared/poe2/build/build-view'
import { mainGemOf } from '../../../shared/poe2/build/main-gem'
import { phaseAtLevel, phasesOf } from '../../../shared/poe2/build/phases'
import {
  CAMPAIGN,
  marksIn,
  NO_MARKS,
  withAllTaken,
  withMark,
  type LevelingPlan,
  type LevelingStep
} from '../../../shared/poe2/leveling'
import { costIn } from '../../../shared/poe2/leveling/guide-points'
import { withTrials } from '../../../shared/poe2/live/ascendancy-gems'
import { askedAt, levelNews } from '../../../shared/poe2/live/level-news'
import { begunPhaseChange, nextPhaseChange } from '../../../shared/poe2/live/phase-change'
import { parsePob2Xml } from '../build/pob-parser'
import { fivePhases } from './five-phases.test-support'
import {
  buildOf,
  data,
  game,
  planOf,
  pointsIn,
  readsGame,
  stepsOf,
  walk,
  type Skill
} from './guide-from-files.test-support'
import { pretendGuide } from './leveling-pretend.test-support'

readsGame()

const parsed = (xml: string): Poe2Build =>
  parsePob2Xml(xml, { kind: 'code', importedAt: '2026-12-25T00:00:00.000Z' })
const nodes = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, at) => from + at)
const rare = (base: string, level: number, line = '+40 to maximum Life'): string =>
  `Rarity: RARE\nInvented ${base}\n${base}\nLevelReq: ${level}\nImplicits: 0\n${line}`
const stepIn = (plan: LevelingPlan, id: string): LevelingStep | undefined =>
  stepsOf(plan).find((step) => step.id === id)
const pieces = (plan: LevelingPlan) =>
  stepsOf(plan).flatMap((step) => (step.kind === 'piece' ? [step] : []))
const sameTree = (build: Poe2Build, one: number, other: number): boolean =>
  [...treeAt(build, one)].join() === [...treeAt(build, other)].join()
/** All that the phase of this level has in its tree. */
function treeAt(build: Poe2Build, level: number): Set<number> {
  const tree = treeIn(build, phaseAtLevel(phasesOf(build), level)!.selection.treeIndex)!
  return new Set([...tree.nodes, ...tree.weaponSet1Nodes, ...tree.weaponSet2Nodes])
}

it('gives back only the points a phase leaves, and never one that only changes of set', () => {
  const { xml } = pretendGuide([
    { title: 'Level 1-65', nodes: nodes(90101, 113), gems: [['Contagion']] },
    { title: 'Level 66-100', nodes: nodes(90126, 113), gems: [['Contagion']] }
  ])
  // The second tree has sets, and the first says nothing of them.
  const withSets = xml.replace(
    /(nodes="90126,[^"]*")\/>/,
    `$1><WeaponSet1 nodes="${nodes(90130, 10).join()}"/><WeaponSet2 nodes="${nodes(90200, 10).join()}"/></Spec>`
  )
  const build = parsed(withSets)
  const turn = pointsIn(planOf(build)).find(({ back, moves }) => back > 0 || moves)
  expect(turn).toMatchObject({ level: 66, back: 25, moves: 20 })
  const five = pointsIn(planOf(fivePhases()))
  expect(five.map(({ back }) => back)).toEqual(five.map(() => 0))
  expect(five.flatMap(({ level, moves }) => (moves ? [[level, moves]] : []))).toEqual([
    [41, 10],
    [66, 20]
  ])
})

it('asks for the piece of each phase until the next one begins, also inside one act', () => {
  const phase = (title: string, base: string, level: number) => ({
    title,
    nodes: nodes(101, 5),
    gems: [['Contagion']],
    pieces: { Helmet: rare(base, level) }
  })
  const { build } = pretendGuide([
    phase('Level 1-7', 'Rusted Greathelm', 1),
    phase('Level 8-64', 'Soldier Greathelm', 8),
    phase('Level 65-74', 'Elite Greathelm', 65),
    phase('Level 75-89', 'Goliath Greathelm', 75),
    phase('Level 90-100', 'Imperial Greathelm', 90)
  ])
  const at = (level: number | null) => pieces(planOf(build, level)).map(({ base }) => base)
  expect(at(null)).toEqual([
    'Rusted Greathelm',
    'Soldier Greathelm',
    'Elite Greathelm',
    'Goliath Greathelm',
    'Imperial Greathelm'
  ])
  expect(at(5)[0]).toBe('Rusted Greathelm')
  expect(at(70)[0]).toBe('Elite Greathelm')
  expect(at(80)[0]).toBe('Goliath Greathelm')
  // What leaves is the one asked for right before it.
  expect(pieces(planOf(build)).map(({ leaves }) => leaves)).toEqual([
    null,
    ...at(null).slice(0, -1)
  ])
})

it('never says that a piece leaves when nobody could wear it and it was never asked for', () => {
  const phase = (title: string, base: string, level: number) => ({
    title,
    nodes: nodes(101, 5),
    gems: [['Contagion']],
    pieces: { Helmet: rare(base, level) }
  })
  const { build } = pretendGuide([
    phase('Level 65-74', 'Imperial Greathelm', 78),
    phase('Level 75-100', 'Goliath Greathelm', 75)
  ])
  expect(pieces(planOf(build))).toMatchObject([{ base: 'Goliath Greathelm', leaves: null }])
})

it('asks for a gem of the ascendancy only after the trial that gives it', () => {
  const build = fivePhases()
  const plan = planOf(build)
  const steps = stepsOf(plan)
  expect(stepIn(plan, 'gem/into-the-breach')).toMatchObject({
    act: 2,
    level: 22,
    given: { upTo: 2 }
  })
  const all = plan.acts.flatMap((act) => act.steps.map(({ id }) => id))
  expect(all.indexOf('gem/into-the-breach')).toBeGreaterThan(all.indexOf('ascendancy/2'))
  expect(steps.some((step) => step.kind === 'support' && step.skill === 'Into the Breach')).toBe(
    true
  )
  const newsAt = (level: number) => {
    const news = levelNews(build, game.gems, {
      level,
      after: level - 1,
      of: '',
      point: false,
      done: []
    })
    return news?.skills.map(({ name }) => name) ?? []
  }
  expect(newsAt(16)).not.toContain('Into the Breach')
  expect(newsAt(22)).toContain('Into the Breach')
  expect(nextPhaseChange(build, 15)?.gemsIn).not.toContain('Into the Breach')
  // Once the game shows the point that gives it, it is there.
  const taken = new Set([1347, 50098])
  const seen = stepIn(planOf(build, 24, NO_MARKS, { taken }), 'gem/into-the-breach')
  expect(seen?.state).toBe('seen')
})

it('asks for the weapons of both sets, and warns of a gem that comes before its weapon', () => {
  const plan = planOf(fivePhases())
  const weapons = pieces(plan).filter(({ slot }) => slot === 'weapon')
  expect(weapons.map(({ base, level, weaponSet }) => [base, level, weaponSet ?? null])).toEqual([
    ['Wrapped Quarterstaff', 1, null],
    ['Crackling Quarterstaff', 16, null],
    ['Barrier Quarterstaff', 41, null],
    ['Bombard Crossbow', 45, 2],
    ['Aeonic Quarterstaff', 80, 1]
  ])
  expect(stepIn(plan, 'gem/explosive-shot')).toMatchObject({
    level: 41,
    needs: { weapons: ['Crossbow'], from: 45, weaponSet: 2 }
  })
  expect(stepIn(plan, 'gem/ice-strike')).not.toHaveProperty('needs')
})

it('takes what the game shows as done, in the plan and in the notice of the phase', () => {
  const build = fivePhases()
  const at = (level: number, taken: Set<number>) =>
    planOf(build, level, doneBy(build, level), { taken })
  // Nothing was to give back in any of these steps.
  const all = treeAt(build, 70)
  expect(pointsIn(at(70, all)).filter(({ state }) => state !== 'seen')).toMatchObject([
    { level: 80, take: 9 },
    { level: 96, take: 16 }
  ])
  expect(begunPhaseChange(build, 67, [...all])).toMatchObject({
    back: 0,
    taken: 0,
    toEveryWeapon: 0
  })
  // With some of them, only the others are left.
  const some = new Set([...all].slice(0, all.size - 6))
  const due = pointsIn(at(70, some)).find(({ state }) => state !== 'seen')
  // Of the six, their level and the bonus of the endgame gave five: the other comes with the next one.
  expect(due).toMatchObject({ level: 66, take: 5, state: 'now' })
  expect(pointsIn(at(70, some)).filter(({ level }) => level === 72)).toMatchObject([{ take: 1 }])
  // All that level 67 gives is in the tree already.
  expect(begunPhaseChange(build, 67, [...some])?.taken).toBe(0)
  expect(begunPhaseChange(build, 70, [...some])?.taken).toBe(3)
})

it('asks at a change of phase for no more points than fit in the level', () => {
  const { build } = pretendGuide([
    { title: 'Level 1-69', nodes: nodes(90101, 60), gems: [['Contagion']] },
    {
      title: 'Level 70-100',
      nodes: [...nodes(90101, 50), ...nodes(90301, 65)],
      gems: [['Contagion']]
    }
  ])
  // Level 70 has 93 points: 50 stay, and the other 22 of the new tree come with the levels.
  const turn = pointsIn(planOf(build)).filter(({ level }) => level! >= 70)
  expect(turn).toMatchObject([
    { level: 70, back: 10, take: 43 },
    { level: 92, back: 0, take: 22 }
  ])
  const road = walk('Monk', 125)
  const idOf = (key: string): number => data.nodes.get(key)!.id
  const file = buildOf('Monk3', [
    { level: 1, points: road.slice(0, 60), skills: [['Ice Strike']] },
    {
      level: 70,
      points: [...road.slice(0, 50), ...road.slice(60, 125)],
      skills: [['Ice Strike']]
    }
  ])
  const held = road.slice(0, 60).map(idOf)
  expect(begunPhaseChange(file, 70, held)).toMatchObject({ back: 10, taken: 44 })
  expect(nextPhaseChange(file, 68)).toMatchObject({ back: 10, taken: 43 })
  // One more may come from the maps, for who the game showed.
  expect(nextPhaseChange(file, 68, held)).toMatchObject({ back: 10, taken: 44 })
})

it('never leads with a cry or a dash because it has more supports', () => {
  const build = fivePhases()
  expect(mainGemOf(build)).toBe('Ice Strike')
  const mains = planOf(build).acts.map(({ skills }) => skills.find(({ main }) => main)?.gem)
  expect(mains).toEqual([
    'Falling Thunder',
    'Falling Thunder',
    ...Array.from({ length: 5 }, () => 'Ice Strike')
  ])
  const asked = askedAt(build, 20, withTrials(build, game.gems))
  expect([...asked.skills.keys()][0]).not.toBe('Infernal Cry')
})

it('warns when what keeps Spirit asks for more than the campaign gave', () => {
  const plan = planOf(fivePhases())
  const warned = stepsOf(plan).filter((step) => 'spirit' in step)
  // Three of 30 each, and 60 of the first and the third acts.
  expect(warned).toMatchObject([
    { gem: 'Wind Dancer', level: 41, spirit: { asks: 90, has: 60, ofPieces: false } }
  ])
})

it('counts the Spirit of the pieces the guide asks for by then', () => {
  const { build } = pretendGuide([
    {
      title: 'Level 45-100',
      nodes: nodes(101, 5),
      gems: [['Contagion'], ['Herald of Ice'], ['Herald of Thunder'], ['Wind Dancer']],
      pieces: { 'Body Armour': rare('Rusted Cuirass', 1, '+30 to Spirit') }
    }
  ])
  const plan = planOf(build)
  expect(stepIn(plan, 'gem/wind-dancer')).not.toHaveProperty('spirit')
  // Before the guide begins there is no such piece yet.
  expect(stepIn(plan, 'ready/wind-dancer')).toMatchObject({ spirit: { asks: 90, has: 0 } })
})

it.each([
  ['with no point told', false],
  ['with the points the game shows', true]
])('has nothing twice, impossible or against the file from 1 to 90, %s', (_, isTold) => {
  const build = fivePhases()
  const phases = phasesOf(build)
  const file =
    build.source.kind === 'planner' ? build.source.plan.points.map(({ node }) => node) : []
  const isPaid = (id: number): boolean => !game.isFree(id)
  for (let level = 1; level <= 90; level = level === 1 ? 5 : level + 5) {
    const tree = treeIn(build, phaseAtLevel(phases, level)!.selection.treeIndex)!
    const mine = treeAt(build, level)
    const taken = new Set([...new Set(file)].filter((id) => mine.has(id)).slice(0, level - 1))
    const plan = planOf(build, level, doneBy(build, level), isTold ? { taken } : {})
    const ids = plan.acts.flatMap(({ steps }) => steps.map(({ id }) => id))
    expect(new Set(ids).size).toBe(ids.length)
    const steps = stepsOf(plan)
    for (const step of steps) {
      const usable =
        step.kind === 'gem' && !step.given
          ? (game.gems.usableFrom({ gemId: '', name: step.gem }) ?? 0)
          : step.kind === 'piece' && step.base
            ? (game.baseLevel(step.base) ?? 0)
            : 0
      expect(step.level ?? Infinity).toBeGreaterThanOrEqual(usable)
    }
    // The skills of the act by its end are those that Playing asks for then.
    for (const { id, skills, to } of plan.acts) {
      const asked = askedAt(build, (to ?? 101) - 1, withTrials(build, game.gems)).skills
      expect([id, ...skills.map(({ gem }) => gem).toSorted()]).toEqual([
        id,
        ...[...asked.keys()].toSorted()
      ])
    }
    if (isTold) {
      // What is left of the phase of now, with what they have, is its whole tree.
      const { weaponSet1Nodes, weaponSet2Nodes } = tree
      const now = {
        key: '',
        level,
        has: new Set([...mine].filter(isPaid)),
        ofOne: new Set(weaponSet1Nodes),
        ofTwo: new Set(weaponSet2Nodes)
      }
      const end =
        phases.find((phase) => phase.level! > level && !sameTree(build, level, phase.level!))
          ?.level ?? 101
      const left = pointsIn(plan)
        .filter((step) => step.state !== 'seen' && (step.level ?? 0) < end)
        .reduce((sum, { take }) => sum + take, 0)
      const lacks =
        costIn(now, now.has) -
        costIn(
          now,
          [...taken].filter((id) => now.has.has(id))
        )
      // What no level gives before the next phase is asked for in it.
      const late = Math.max(0, lacks - left)
      expect([level, left]).toEqual([level, lacks - late])
      expect(late).toBeLessThanOrEqual(2)
    }
  }
})

/** Who took each bonus and passed each trial of the campaign up to this level. */
const doneBy = (build: Poe2Build, level: number) => ({
  ...NO_MARKS,
  steps: Object.fromEntries(
    planOf(build).acts.flatMap(({ steps }) =>
      steps.flatMap((step) =>
        ['bonus', 'ascendancy', 'flask'].includes(step.kind) && (step.level ?? 65) <= level
          ? [[step.id, true] as const]
          : []
      )
    )
  )
})

/** Twelve points of the beginning go out at 50 and come back at 75. */
const comesBack = () =>
  pretendGuide([
    { title: 'Level 1-49', nodes: nodes(90101, 60), gems: [['Contagion']] },
    { title: 'Level 50-74', nodes: nodes(90113, 80), gems: [['Contagion']] },
    { title: 'Level 75-100', nodes: nodes(90101, 105), gems: [['Contagion']] }
  ]).build

it('takes the person as in the tree of their level when a later one has the same points', () => {
  const build = comesBack()
  const at = (level: number, taken: number[]) => {
    const plan = planOf(build, level, doneBy(build, level), { taken: new Set(taken) })
    return { plan, next: pointsIn(plan).find(({ id }) => id === plan.next) }
  }
  const early = at(12, nodes(90101, 12))
  // Eleven levels and four of the campaign.
  expect(early.next).toMatchObject({ act: 1, take: 3, back: 0 })
  expect(
    pointsIn(early.plan).flatMap(({ level, back }) => (back > 0 ? [[level, back]] : []))
  ).toEqual([[50, 12]])
  // One level before the change nobody has to begin it.
  expect(at(49, nodes(90101, 60)).next?.back ?? 0).toBe(0)
  expect(at(50, nodes(90101, 60)).next).toMatchObject({ level: 50, back: 12, take: 15 })
  // Who changed before the level is in the new tree, and not in the one after it.
  const ahead = at(48, nodes(90113, 60))
  expect(ahead.next?.back ?? 0).toBe(0)
  expect(pointsIn(ahead.plan).filter(({ back }) => back > 0)).toMatchObject([])
})

it('gives back and takes in one step when the change of tree is late', () => {
  const { build } = pretendGuide([
    { title: 'Level 1-41', nodes: nodes(90101, 50), gems: [['Contagion']] },
    {
      title: 'Level 42-100',
      nodes: [...nodes(90101, 14), ...nodes(90301, 60)],
      gems: [['Contagion']]
    }
  ])
  const plan = planOf(build, 45, doneBy(build, 45), { taken: new Set(nodes(90101, 50)) })
  const steps = pointsIn(plan).filter(({ state }) => state !== 'seen')
  // Forty-four levels and twelve of the campaign, less the fourteen that stay.
  expect(steps[0]).toMatchObject({ id: plan.next, level: 42, back: 36, take: 42 })
  expect(steps.slice(1).every(({ back }) => back === 0)).toBe(true)
})

it('never holds the way with points that no level gave yet', () => {
  const helmet = { Helmet: rare('Imperial Greathelm', 78) }
  const { build } = pretendGuide([
    { title: 'Level 1-64', nodes: nodes(90101, 80), gems: [['Contagion']] },
    { title: 'Level 65-100', nodes: nodes(90101, 110), gems: [['Contagion']], pieces: helmet }
  ])
  const plan = planOf(build, 80, NO_MARKS, { taken: new Set(nodes(90101, 103)) })
  // Only a bonus nobody knows of would give one more; the piece comes first.
  const next = stepsOf(plan).find(({ id }) => id === plan.next)
  expect(next).toMatchObject({ kind: 'piece', base: 'Imperial Greathelm' })
  // The seven left come with the next seven levels.
  expect(pointsIn(plan).filter(({ state }) => state === 'later')).toMatchObject([
    { level: 87, take: 7 }
  ])
})

it('asks for the weapon of the other set when it becomes the main one, and tells what leaves', () => {
  const [bow, dagger] = [rare('Crude Bow', 1), rare('Glass Shank', 1)]
  const { build } = pretendGuide([
    {
      title: 'Level 1-41',
      nodes: nodes(90101, 50),
      gems: [['Contagion']],
      pieces: { 'Weapon 1': bow, 'Weapon 1 Swap': dagger }
    },
    {
      title: 'Level 42-100',
      nodes: [...nodes(90101, 14), ...nodes(90301, 60)],
      gems: [['Contagion']],
      pieces: { 'Weapon 1': dagger }
    }
  ])
  const weapons = pieces(planOf(build))
  expect(weapons.map(({ base, level, leaves }) => [base, level, leaves ?? null])).toEqual([
    ['Crude Bow', 1, null],
    ['Glass Shank', 1, null],
    ['Glass Shank', 42, 'Crude Bow']
  ])
  // Who is still in the old tree in the next act changes it first, and then the weapon.
  const person = { taken: new Set(nodes(90101, 50)), act: 4, actNow: 4 } as const
  const late = planOf(build, 46, doneBy(build, 46), person)
  expect(stepsOf(late).find(({ id }) => id === late.next)).toMatchObject({ level: 42, back: 36 })
  const marks = doneBy(build, 46)
  const turned = stepsOf(late).find(({ id }) => id === late.next)!
  const then = planOf(build, 46, withMark(marks, turned, true), person)
  expect(stepsOf(then).find(({ id }) => id === then.next)).toMatchObject({
    kind: 'piece',
    base: 'Glass Shank',
    level: 42
  })
})

it('leads with what hits in place before what hits by the way, unless the author says so', () => {
  const guide = [
    {
      title: 'Level 1-100',
      nodes: nodes(90101, 5),
      gems: [
        ['Whirling Blades', 'Rapid Attacks I', 'Prolonged Duration I', 'Rage I'],
        ['Blade Vortex', 'Rapid Attacks I', 'Prolonged Duration I']
      ]
    }
  ]
  const { xml } = pretendGuide(guide)
  // No group is the one the file was saved with.
  const unsaid = xml.replace('mainSocketGroup="1"', 'mainSocketGroup="9"')
  const mainOf = (text: string) => mainGemOf(parsed(unsaid.replace('<Notes>', `<Notes>${text}`)))
  expect(mainOf('')).toBe('Blade Vortex')
  expect(mainOf('Main skill: Whirling Blades')).toBe('Whirling Blades')
  const skills = [guide[0]!.gems[0]!, guide[0]!.gems[1]!] as unknown as Skill[]
  const planned = buildOf('Monk3', [{ level: 1, points: 5, skills }])
  expect(mainGemOf(planned)).toBe('Blade Vortex')
  const at = [...askedAt(planned, 45, withTrials(planned, game.gems)).skills.keys()]
  expect(at[0]).toBe('Blade Vortex')
})

const keyOf = (node: number): string => [...data.nodes].find(([, { id }]) => id === node)![0]
const spiritIn = (plan: LevelingPlan) =>
  stepsOf(plan).flatMap((step) => ('spirit' in step ? [[step.level, step.spirit]] : []))

it('counts what an ascendancy takes off the Spirit that buffs keep', () => {
  const guide = (ascended: readonly number[]) =>
    buildOf('Mercenary1', [
      { level: 1, points: 20, skills: [['Contagion']] },
      {
        level: 41,
        points: [...walk('Mercenary', 70), ...ascended.map(keyOf)],
        skills: [['Herald of Ice'], ['Herald of Thunder'], ['Wind Dancer']]
      }
    ])
  expect(spiritIn(planOf(guide([])))).toEqual([[41, { asks: 90, has: 60, ofPieces: false }]])
  // A Solid Plan: fifteen each, and the sum fits.
  expect(spiritIn(planOf(guide([29162, 15044]))).filter(([level]) => level === 41)).toEqual([])
})

it('counts a Blasphemy by its curses, and says once what all of a level ask for', () => {
  const guide = (...curses: string[]) =>
    buildOf('Monk3', [
      {
        level: 42,
        points: 60,
        skills: [['Blasphemy', ...curses], ['War Banner'], ['Convalescence']] as Skill[]
      }
    ])
  const at = (build: Poe2Build) => spiritIn(planOf(build)).filter(([level]) => level === 42)
  expect(at(guide())).toEqual([[42, { asks: 120, has: 60, ofPieces: false }]])
  expect(at(guide('Despair'))).toEqual([[42, { asks: 120, has: 60, ofPieces: false }]])
  expect(at(guide('Despair', 'Enfeeble'))).toEqual([[42, { asks: 180, has: 60, ofPieces: false }]])
})

it('puts a gem of the ascendancy in the trial that pays for it, with its points in the file or not', () => {
  const skills: Skill[] = [['Ice Strike'], ['Archon of Chayula']]
  for (const ascended of [[], [1347, 34567]]) {
    const points = [...walk('Monk', 70), ...ascended.map(keyOf)]
    const plan = planOf(buildOf('Monk3', [{ level: 16, points, skills }]))
    expect(stepIn(plan, 'gem/archon-of-chayula')).toMatchObject({ level: 38, given: { upTo: 4 } })
  }
})

/** One tree that only grows, and somebody with the first of its points. */
const oneTree = () =>
  pretendGuide([
    { title: 'Level 1-60', nodes: nodes(90101, 83), gems: [['Contagion']] },
    { title: 'Level 61-100', nodes: nodes(90101, 110), gems: [['Contagion']] }
  ]).build
const withPoints = (count: number) => ({ taken: new Set(nodes(90101, count)) })
const nextOf = (plan: LevelingPlan): LevelingStep | undefined =>
  plan.acts.flatMap(({ steps }) => steps).find(({ id }) => id === plan.next)

it('asks for the bonus that gives the points, and never for points the person does not have', () => {
  const build = oneTree()
  // The two of act 1 are done and the first of act 2 is not: 20 levels and 4 points, all spent.
  const marks = doneBy(build, 20)
  const absent = new Set(['a2-pontos-1'])
  expect(nextOf(planOf(build, 21, marks, { ...withPoints(24), absent }))).toMatchObject({
    kind: 'bonus',
    id: 'bonus/a2-pontos-1'
  })
  // With one still to spend, one is asked for, and not three.
  const one = planOf(build, 21, marks, withPoints(23))
  expect(pointsIn(one).find(({ level }) => level === 21)).toMatchObject({ take: 1 })
  const all = doneBy(build, 23)
  expect(nextOf(planOf(build, 21, all, withPoints(24)))).toMatchObject({ kind: 'points', take: 2 })
  // Who skipped them all reads which one is missing, and not 24 points.
  const others = Object.fromEntries(
    Object.entries(doneBy(build, 70).steps).filter(([id]) => !id.includes('ponto'))
  )
  const none = { ...NO_MARKS, steps: others }
  const skipped = { ...withPoints(61), absent: new Set(CAMPAIGN.rewards.map(({ id }) => id)) }
  expect(nextOf(planOf(build, 62, none, skipped))?.id).toBe('bonus/a1-pontos-1')
  // With nobody to say it, no bonus is asked for, and the point is only said beside the next step.
  const unsaid = planOf(build, 62, none, withPoints(61))
  expect(unsaid.next).toBeNull()
  expect(stepIn(unsaid, unsaid.spare!)).toMatchObject({ kind: 'points', take: 1, isMaybe: true })
})

it('asks for more points in a later level after the person marked those of an earlier one', () => {
  const build = oneTree()
  const begun = doneBy(build, 8)
  const campaign = { ...begun, steps: { ...begun.steps, 'gem/contagion': true } }
  const early = nextOf(planOf(build, 4, campaign, withPoints(2)))!
  expect(early).toMatchObject({ kind: 'points', take: 1 })
  const marks = withMark(campaign, early, true)
  expect(nextOf(planOf(build, 4, marks, withPoints(2)))?.id).not.toBe(early.id)
  expect(nextOf(planOf(build, 8, marks, withPoints(4)))).toMatchObject({ kind: 'points', take: 3 })
  // The file keeps it, and one of before it was kept asks again.
  expect(marksIn(JSON.parse(JSON.stringify(marks)))).toEqual(marks)
  const old = { ...NO_MARKS, steps: marks.steps }
  expect(nextOf(planOf(build, 8, old, withPoints(4)))).toMatchObject({ kind: 'points', take: 3 })
})

it('keeps the points of the next tree while nothing is missing in the one of now', () => {
  const { build } = pretendGuide([
    { title: 'Level 1-49', nodes: nodes(90101, 60), gems: [['Contagion']] },
    { title: 'Level 50-74', nodes: nodes(90113, 60), gems: [['Contagion']] },
    { title: 'Level 75-100', nodes: nodes(90101, 105), gems: [['Contagion']] }
  ])
  const at = (level: number, count: number) =>
    planOf(build, level, doneBy(build, level), withPoints(count))
  // The whole tree of 50, and the twelve of the beginning that 75 brings back.
  expect(pointsIn(at(70, 72)).filter(({ level }) => (level ?? 0) < 75 && level! >= 50)).toEqual(
    pointsIn(at(70, 72)).filter(
      ({ level, state }) => level! >= 50 && level! < 75 && state === 'seen'
    )
  )
  expect(nextOf(at(70, 72))).toBeUndefined()
})

it('says once that the two weapons change place, and keeps both in use', () => {
  const [bow, dagger] = [rare('Crude Bow', 1), rare('Glass Shank', 1)]
  const phase = (title: string, first: string, second: string) => ({
    title,
    nodes: nodes(90101, 50),
    gems: [['Contagion'], ['Lightning Arrow']],
    pieces: { 'Weapon 1': first, 'Weapon 1 Swap': second }
  })
  const plan = planOf(
    pretendGuide([phase('Level 1-29', bow, dagger), phase('Level 30-100', dagger, bow)]).build
  )
  expect(pieces(plan).filter(({ level }) => level === 30)).toMatchObject([
    {
      id: 'piece/weapon/swap-glass-shank',
      base: 'Glass Shank',
      weaponSet: 1,
      swaps: { unique: null, base: 'Crude Bow' }
    }
  ])
  expect(pieces(plan)).toHaveLength(3)
  // The bow is still there for the gem that needs one.
  expect(JSON.stringify(plan)).not.toContain('"needs"')
})

it('leads with the skill that deals damage even before it has a support', () => {
  const skills: Skill[] = [['Frozen Locus', 'Rapid Attacks I'], ['Ice Strike']]
  expect(mainGemOf(buildOf('Monk3', [{ level: 1, points: 5, skills }]))).toBe('Ice Strike')
})

it('warns of what the campaign lacks when the guide leaves the Spirit of a piece without a number', () => {
  const at = (line: string) => {
    const pieces = { Amulet: rare('Crimson Amulet', 1, line) }
    const gems = [['Contagion'], ['Herald of Ice'], ['Herald of Thunder']]
    return spiritIn(
      planOf(
        pretendGuide([
          { title: 'Level 1-9', nodes: nodes(90101, 5), gems: [['Contagion']] },
          { title: 'Level 10-100', nodes: nodes(90101, 9), gems, pieces }
        ]).build
      )
    )
  }
  const open = [[10, { asks: 60, has: 0, ofPieces: false, isOpen: true }]]
  expect(at('# to Spirit')).toEqual(open)
  expect(at('+# to Spirit')).toEqual(open)
  expect(at('+30 to Spirit')).toEqual([[10, { asks: 60, has: 30, ofPieces: true }]])
  expect(at('+60 to Spirit')).toEqual([])
  // Out of a list somebody wrote.
  expect(at('1. +60 to Spirit')).toEqual([])
  expect(at('2) +30 to Spirit')).toEqual([[10, { asks: 60, has: 30, ofPieces: true }]])
  // Of what skills keep it says nothing sure.
  expect(at('#% increased Reservation Efficiency of Skills')).toEqual([])
})

/** Seventy points in one part and a hundred and ten in the other. */
const twoParts = () =>
  pretendGuide([
    { title: 'Level 1-64', nodes: nodes(90101, 70), gems: [['Contagion']] },
    { title: 'Level 65-100', nodes: nodes(90101, 110), gems: [['Contagion']] }
  ]).build

it('never sends to a bonus nobody knows of, and asks once whether they took them all', () => {
  const build = twoParts()
  // Both of act 1 done, and nothing marked: the points spent say how many, and one is left.
  const both = planOf(build, 16, NO_MARKS, withPoints(18))
  expect(nextOf(both)).toMatchObject({ kind: 'points', take: 1 })
  expect(nextOf(both)).not.toHaveProperty('isMaybe')
  expect(both.asks).toBe(true)
  // The first skipped and the second done: neither is the next step, nor a point they do not have.
  const one = planOf(build, 15, NO_MARKS, withPoints(16))
  expect(nextOf(one)?.kind).not.toBe('bonus')
  expect(pointsIn(one).filter(({ isMaybe, state }) => state !== 'seen' && !isMaybe)).toEqual(
    pointsIn(one).filter(({ level, isMaybe }) => !isMaybe && level! > 15)
  )
  expect(one.asks).toBe(true)
  // With the log whole it is known which.
  const log = { rewards: new Set(['a1-pontos-2']), absent: new Set(['a1-pontos-1']) }
  const known = planOf(build, 15, NO_MARKS, { ...withPoints(16), ...log })
  expect(known).toMatchObject({ next: 'bonus/a1-pontos-1' })
  expect(known).not.toHaveProperty('asks')
  // A log that says fewer than the points spent lacks something: it is not believed.
  const wrong = { absent: new Set(CAMPAIGN.rewards.map(({ id }) => id)) }
  const doubted = planOf(build, 16, NO_MARKS, { ...withPoints(19), ...wrong })
  expect(nextOf(doubted)?.kind).not.toBe('bonus')
  expect(doubted.asks).toBe(true)
})

it('leaves behind no bonus that the points spent prove', () => {
  const build = twoParts()
  const behind = (level: number, count: number) =>
    planOf(build, level, NO_MARKS, withPoints(count)).left.filter((id) => id.includes('pontos'))
  // Level 32 gives 31: four bonuses were due by then, and seven points more need all four.
  expect(behind(32, 38)).toEqual([])
  expect(behind(32, 37)).toContain('bonus/a1-pontos-1')
  // With the points not read, or fewer than the levels give, nothing is proven.
  expect(behind(32, 20)).toContain('bonus/a1-pontos-1')
})

it('takes one yes for all the bonuses up to the level, and never asks again', () => {
  const build = twoParts()
  const said = { ...NO_MARKS, steps: { 'bonus/a3-pontos-1': false } }
  const yes = withAllTaken(said, 66, true)
  const plan = planOf(build, 66, yes, withPoints(87))
  expect(plan).not.toHaveProperty('asks')
  // The one they said they do not have stays so.
  expect(plan.left.filter((id) => id.startsWith('bonus/'))).toEqual(['bonus/a3-pontos-1'])
  const no = withAllTaken(said, 66, false)
  expect(no).toEqual({ ...said, asked: true, notAll: 7 })
  expect(planOf(build, 66, no, withPoints(87))).not.toHaveProperty('asks')
  expect(marksIn(JSON.parse(JSON.stringify(yes)))).toEqual(yes)
})

it('takes no yes for a bonus the person may not have reached yet', () => {
  const build = oneTree()
  const late = [
    ['a1-pontos-2', 12],
    ['a2-pontos-1', 21],
    ['a2-pontos-2', 28],
    ['a3-pontos-2', 44],
    ['a4-pontos-1', 47]
  ] as const
  for (const [missing, at] of late) {
    const yes = withAllTaken(NO_MARKS, at, true)
    expect(yes.steps, missing).not.toHaveProperty(`bonus/${missing}`)
    const given = CAMPAIGN.rewards
      .filter(({ id, level }) => id !== missing && level !== null && level < at)
      .reduce((sum, { gives }) => sum + (gives.points ?? 0), 0)
    for (let level = at; level < at + 8; level++) {
      // Every point they have is spent.
      const next = nextOf(planOf(build, level, yes, withPoints(level - 1 + given)))
      expect(next?.kind === 'points' && !next.isMaybe, `${missing} at ${level}`).toBe(false)
    }
  }
})

it('never has a gem or a piece of a level still to come as the next step', () => {
  const helmet = { Helmet: rare('Imperial Greathelm', 78) }
  const { build } = pretendGuide([
    { title: 'Level 1-64', nodes: nodes(90101, 60), gems: [['Contagion']] },
    { title: 'Level 65-100', nodes: nodes(90101, 60), gems: [['Comet']], pieces: helmet }
  ])
  for (const level of [20, 40, 60, 70]) {
    const next = nextOf(planOf(build, level, doneBy(build, level), withPoints(60)))
    const isPart = next?.kind === 'gem' || next?.kind === 'piece'
    expect(isPart ? next.level : 0).toBeLessThanOrEqual(level)
  }
})
