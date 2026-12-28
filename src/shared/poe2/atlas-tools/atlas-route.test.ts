import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  atlasWithin,
  findAtlasPoints,
  planSteps,
  pointsUsed,
  readAtlasPackage,
  type AtlasPackage,
  type AtlasPlan
} from '../atlas'
import { stepsProblem } from '../atlas/atlas-steps-check'
import { madeUpAtlas } from '../atlas/made-up-atlas.test-fixture'
import { findPoints, type AtlasNow } from './find-points'
import { routeFromWish, type RouteResult, type RouteWish } from './make-route'
import { mainTreeOf, mechanicPlan, recommendedPlan } from './ready-routes'
import { safeWords } from './safe-words'

function bundled(file: string): AtlasPackage {
  const url = new URL(`../../../../resources/poe2-atlas/${file}`, import.meta.url)
  const read = readAtlasPackage(readFileSync(url, 'utf8'))
  if (!read.ok) {
    throw new Error(read.problem)
  }
  return read.atlas
}

const EN = bundled('en.json')
const PT = bundled('pt-BR.json')
const MADE_UP = madeUpAtlas()

type Now = {
  placed?: Record<string, number[]>
  options?: Record<string, Record<string, string>>
  plans?: Record<string, AtlasPlan>
  spoilers?: boolean
}

function around(mine: AtlasPackage, english: AtlasPackage, now: Now = {}) {
  const { placed = {}, options = {}, plans = {}, spoilers = false } = now
  const state: AtlasNow = {
    mine: atlasWithin(mine, spoilers),
    other: atlasWithin(english, spoilers),
    nowIn: (tree) => ({
      placed: placed[tree] ?? [],
      options: options[tree] ?? {},
      plan: plans[tree] ?? null
    })
  }
  return {
    ...state,
    english,
    language: 'pt' as const,
    isSafe: spoilers ? () => true : safeWords([mine, english])
  }
}

const wish = (part: Partial<RouteWish>): RouteWish => ({
  name: 'Rota',
  why: '',
  points: [],
  trees: [],
  drop: [],
  limits: [],
  back: false,
  ...part
})
const want = (point: string, more: { tree?: string; option?: string; why?: string } = {}) => ({
  point,
  tree: '',
  option: '',
  why: '',
  ...more
})
function made(result: RouteResult) {
  if (!result.ok) {
    throw new Error(result.told)
  }
  return result.route
}
const pointsOf = (plan: AtlasPlan | undefined): number[] =>
  planSteps(plan ?? null).map(({ point }) => point)

describe('a route made of what the AI asked for', () => {
  it('counts once a placed point that nothing ties to the start any more', () => {
    // 103 to 108 are loose: the ones before them are not there.
    const placed = { main: [103, 104, 105, 106, 107, 108] }
    const route = made(
      routeFromWish(around(MADE_UP, MADE_UP, { placed }), wish({ points: [want('#109')] }))
    )
    const tree = MADE_UP.trees.find(({ id }) => id === 'main')!
    const out = pointsOf(route.plans.main).filter((id) => !placed.main.includes(id))
    expect(pointsUsed(tree, [...placed.main, ...out])).toBe(16)
    expect(route.told).toContain(`main: ${pointsUsed(tree, out)} points of 16`)
  })

  it('puts a whole mechanic together from names in either language, without a known total', () => {
    const now = around(PT, EN)
    const route = made(
      routeFromWish(now, wish({ points: [want('Moment of Risk'), want('Ferimento da Realidade')] }))
    )
    const [breach] = route.changed
    const tree = EN.trees.find(({ id }) => id === breach)!
    expect(tree.name.text).toBe('Breach')
    expect(stepsProblem(tree, planSteps(route.plans[breach!]!), [])).toBeNull()
    expect(pointsOf(route.plans[breach!])).toHaveLength(32)
    expect(route.told).toContain('Fenda: 32 points, in this order')
  })
  it('begins with the mechanic said first', () => {
    const route = made(routeFromWish(around(PT, EN), wish({ trees: ['Delirium', 'Breach'] })))
    const names = route.changed.map((id) => EN.trees.find((one) => one.id === id)!.name.text)
    expect(names).toEqual(['Delirium', 'Breach'])
    expect(route.told.indexOf('Delirium: ')).toBeLessThan(route.told.indexOf('Fenda: '))
  })

  it('counts points for the AI, and not the ones the game gives', () => {
    const { told } = made(routeFromWish(around(PT, EN), wish({ trees: ['main'] })))
    const numbers = [...told.matchAll(/(\d+)\. /g)].map((one) => Number(one[1]))
    expect(told).toContain('75 points')
    expect(numbers.at(-1)! + Number(/and (\d+) more/.exec(told)?.[1])).toBe(75)
  })

  it('says every wrong name at once, with the ones like it, and makes nothing', () => {
    const result = routeFromWish(
      around(PT, EN),
      wish({ points: [want('Momment of Risk'), want('Super Loot 9000'), want('Reality Wound')] })
    )
    expect(result.ok).toBe(false)
    const { told } = result as { told: string }
    expect(told).toContain('Moment of Risk')
    expect(told).toContain('"Super Loot 9000"')
  })

  it('leaves out what does not fit, and says so', () => {
    const route = made(
      routeFromWish(
        around(MADE_UP, MADE_UP),
        wish({
          points: [want('#109'), want('#209')],
          limits: [{ tree: 'main', points: 10 }]
        })
      )
    )
    // Arm 1 to its end costs 8 (one is free); arm 2's end is one more, through the ring.
    expect(pointsOf(route.plans.main)).toContain(109)
    expect(route.told).toContain('main: 10 points of 16')
    const tight = made(
      routeFromWish(
        around(MADE_UP, MADE_UP),
        wish({ points: [want('#109'), want('#409')], limits: [{ tree: 'main', points: 9 }] })
      )
    )
    expect(tight.told).toMatch(/DID NOT FIT in main: Test Point 4-9 \(#409\) \(needs 3\)/)
  })

  it('begins from the placed points, and counts the total of the tree with them', () => {
    const placed = { main: [101, 102, 103, 104, 105, 106, 107, 108, 201, 202, 203, 204] }
    const route = made(
      routeFromWish(around(MADE_UP, MADE_UP, { placed }), wish({ points: [want('#109')] }))
    )
    const steps = pointsOf(route.plans.main)
    expect(steps[0]).toBe(109)
    expect(steps.some((id) => placed.main.includes(id))).toBe(false)
    expect(route.told).toContain('main: 5 points of 16')
  })

  it('asks again for a placed point whose option is another one', () => {
    const now = { placed: { main: [101, 102, 103, 104] }, options: { main: { 104: 'safer' } } }
    const route = made(
      routeFromWish(
        around(MADE_UP, MADE_UP, now),
        wish({ points: [want('Test Point 1-4', { option: 'Test More' }), want('#104')] })
      )
    )
    expect(planSteps(route.plans.main!)[0]).toEqual({ point: 104, option: 'more' })
    const wrong = routeFromWish(
      around(MADE_UP, MADE_UP, now),
      wish({ points: [want('#104', { option: 'Best' })] })
    )
    expect(wrong).toMatchObject({ ok: false })
    expect((wrong as { told: string }).told).toContain(
      '1) Test More; 2) Test Safer; 3) hidden name'
    )
  })

  it('keeps the trees nobody spoke of, and takes one out for another', () => {
    const main = recommendedPlan(EN, 'pt')!
    const ritual = mechanicPlan(EN, 'tree-4', 'Ritual')!
    const now = around(PT, EN, { plans: { main, 'tree-4': ritual } })
    const route = made(routeFromWish(now, wish({ trees: ['Expedition'], drop: ['ritual'] })))
    expect(Object.keys(route.plans).toSorted()).toEqual(['main', 'tree-5'])
    expect(route.plans.main).toBe(main)
    expect(route.changed).toEqual(['tree-5', 'tree-4'])
  })

  it('makes one route in two trees, and the first ten points already count', () => {
    const route = made(
      routeFromWish(
        around(EN, EN),
        wish({ points: [want('Divine Power'), want('Scattered Relics'), want('Moment of Risk')] })
      )
    )
    expect(route.changed).toEqual(['main', 'tree-2'])
    // The dear one was the most important, and the cheap one still comes first.
    const main = mainTreeOf(EN)!
    expect(main.nodes[pointsOf(route.plans.main)[0]!]?.name.text).toBe('Scattered Relics')
    expect(new Set(pointsOf(route.plans.main)).size).toBe(pointsOf(route.plans.main).length)
  })

  it('never shows a hidden name, in the search, the answer or the card', () => {
    const now = around(EN, EN)
    const hidden = EN.trees.flatMap((tree) =>
      Object.values(tree.nodes).flatMap(({ name }) => (name.safe ? [] : [name.text]))
    )
    const route = made(
      routeFromWish(
        now,
        wish({
          name: 'Rota de Xesht',
          why: 'Vruun larga mais itens.',
          trees: ['main', 'breach', 'abyss'],
          points: [want('Moment of Risk', { why: 'Dá mais monstros raros.' })]
        })
      )
    )
    const said = [
      route.told,
      findPoints(now, { text: 'breach', tree: '' }),
      findPoints(now, { text: '', tree: 'main' }),
      findPoints(now, { text: 'boss', tree: '' })
    ].join('\n')
    expect(hidden.filter((name) => said.includes(name))).toEqual([])
    expect(route.name).toEqual({ text: 'Rota de Xesht', neutral: 'Rota de Breach + Abyss' })
    expect(route.why?.safe).toBeUndefined()
    const risk = planSteps(route.plans['tree-2']!).find(({ reason }) => reason)
    expect(risk?.reason?.safe).toBe(true)
  })
})

describe('the search', () => {
  it('finds by effect in every tree, with the way and its price', () => {
    const said = findPoints(around(EN, EN), { text: 'rare monsters', tree: '' })
    expect(said).toContain('Moment of Risk')
    expect(said).toMatch(/costs \d+, path #\d+/)
  })
  it('says when nothing has the words', () => {
    expect(findPoints(around(PT, EN), { text: 'zzzz', tree: '' })).toContain('No point has "zzzz"')
  })
})

describe('the Temple tree', () => {
  const NAMES = ['Incursion', 'Incursão', 'incursao', 'Temple', 'Templo']

  it('is called as the game calls it, and keeps its code and drawing', () => {
    const [en, pt] = [EN, PT].map(({ trees }) => trees.find(({ id }) => id === 'tree-7')!)
    expect([en!.name.text, pt!.name.text]).toEqual(['Temple', 'Templo'])
    expect([en!.icon, pt!.icon]).toEqual(['incursion', 'incursion'])
  })

  it.each(NAMES)('answers to %s in the tools of the AI and in the search of the tab', (name) => {
    for (const [mine, english, shown] of [
      [PT, EN, 'Templo'],
      [EN, EN, 'Temple']
    ] as const) {
      const now = around(mine, english)
      expect(findPoints(now, { text: name, tree: '' })).toMatch(new RegExp(`^${shown}: `))
      expect(findPoints(now, { text: '', tree: name })).toMatch(new RegExp(`^${shown}: `))
      expect(made(routeFromWish(now, wish({ trees: [name] }))).changed).toEqual(['tree-7'])
      const tree = now.mine.find(({ id }) => id === 'tree-7')!
      expect(findAtlasPoints(tree, name).length).toBeGreaterThan(5)
    }
  })
})

describe('the options of a route of the AI', () => {
  const optionsIn = (point: Parameters<typeof want>, now: Now = {}) => {
    const route = made(routeFromWish(around(EN, EN, now), wish({ points: [want(...point)] })))
    const steps = planSteps(route.plans.main!)
    return { told: route.told, of: (id: number) => steps.find((step) => step.point === id) }
  }

  it('takes the option by its number, and the recommended one when none was said', () => {
    const said = optionsIn(['Evolving Throngs', { option: '1', why: 'Because.' }])
    expect(said.of(52474)).toMatchObject({ option: '1', reason: { text: 'Because.' } })
    expect(said.told).toMatch(/Evolving Throngs \(#52474\), option 1/)
    // Not said, and only on the way or in the rest: the app's own, with its reason.
    expect(said.of(16758)).toMatchObject({ option: '3', reason: { safe: true } })
    expect(optionsIn(['Evolving Throngs']).of(52474)).toMatchObject({ option: '2' })
    const wrong = routeFromWish(
      around(EN, EN),
      wish({ points: [want('Evolving Throngs', { option: '3' })] })
    )
    expect(wrong).toMatchObject({ ok: false })
  })

  it('never asks again for the option of a placed point nobody spoke of', () => {
    // Loose: no path ties it to the start, so the way still goes through it.
    const { of } = optionsIn(['Civil Turmoil'], { placed: { main: [52474] } })
    expect(of(52474)?.option).toBeUndefined()
  })
})
