import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pathTo, planSteps, readAtlasPackage, type AtlasPackage, type AtlasStep } from '../atlas'
import { stepsProblem } from '../atlas/atlas-steps-check'
import { madeUpAtlas } from '../atlas/made-up-atlas.test-fixture'
import type { Prices } from '../prices'
import {
  appWordsIn,
  mainTreeOf,
  mechanicPlan,
  recommendedIn,
  recommendedPlan
} from './ready-routes'
import { NOTHING_KNOWN, type AboutPlayer } from './recommended-options'
import { RECOMMENDED_CHOICES, RECOMMENDED_MAIN } from './recommended-order'
import { postponed } from './route-maker'

const [EN, PT] = ['en', 'pt-BR'].map((language) => {
  const url = new URL(`../../../../resources/poe2-atlas/${language}.json`, import.meta.url)
  const read = readAtlasPackage(readFileSync(url, 'utf8'))
  if (!read.ok) {
    throw new Error(read.problem)
  }
  return read.atlas
}) as [AtlasPackage, AtlasPackage]
const main = mainTreeOf(EN)!
const idOf = (name: string): number =>
  Object.values(main.nodes).find((node) => node.name.text === name)!.id
const stepsFor = (placed: readonly number[] = [], about?: AboutPlayer): readonly AtlasStep[] =>
  planSteps(recommendedPlan(EN, 'pt', { placed, options: {} }, about))
const stepAt = (name: string, ...now: Parameters<typeof stepsFor>): AtlasStep | undefined =>
  stepsFor(...now).find(({ point }) => point === idOf(name))

describe('the recommended order of the main tree', () => {
  it('has every name and every choice point in the Atlas of the app', () => {
    expect(recommendedIn(main, 'pt').missing).toEqual([])
    const choices = Object.values(main.nodes).filter(({ point }) => point === 'choice')
    expect(Object.keys(RECOMMENDED_CHOICES)).toEqual(choices.map(({ id }) => String(id)))
    for (const { id, name, options } of choices) {
      const choice = RECOMMENDED_CHOICES[id]!
      expect(choice.name).toBe(name.text)
      const numbers = [choice.pick, choice.strong?.pick, ...Object.values(choice.byAttribute ?? {})]
      for (const number of numbers.filter((one) => typeof one === 'number')) {
        expect(options[number - 1]).toBeDefined()
      }
      expect([undefined, options.length]).toContain(choice.byPrice?.of.length)
      const beside = choice.byTaken?.of.flat() ?? []
      expect(recommendedIn(main, 'pt').missing.concat(beside.filter((one) => !idOf(one)))).toEqual(
        []
      )
    }
  })

  it('fills the 75 points, each touching one before it, the first 20 as they are listed', () => {
    const steps = stepsFor()
    expect(stepsProblem(main, steps, [])).toBeNull()
    expect(steps.filter(({ point }) => main.nodes[point]?.point !== 'free')).toHaveLength(75)
    const names = steps.map(({ point }) => main.nodes[point]!.name.text)
    expect(names.slice(0, 20)).toEqual(RECOMMENDED_MAIN.slice(0, 20))
    expect(names.filter((name) => RECOMMENDED_MAIN.includes(name))).toHaveLength(28)
  })

  it('never goes through Divine Power to the two powers beside it, from any start', () => {
    const [last, ...sides] = ['Divine Power', "Matriarch's Power", "Patriarch's Power"].map(idOf)
    const all = stepsFor().map(({ point }) => point)
    for (let count = 0; count < all.length; count += 1) {
      const placed = all.slice(0, count).filter((id) => id !== last && !sides.includes(id))
      const order = stepsFor(placed).map(({ point }) => point)
      expect(Math.max(...sides.map((side) => order.indexOf(side)))).toBeLessThan(
        order.indexOf(last!)
      )
    }
  })

  it('skips a name a new Atlas no longer has, and recommends nothing for another game', () => {
    const gone = main.nodes[idOf('Fellow Outcasts')]!
    const nodes = { ...main.nodes, [gone.id]: { ...gone, name: { text: 'Another' } } }
    const next: AtlasPackage = { ...EN, trees: [{ ...main, nodes }, ...EN.trees.slice(1)] }
    expect(recommendedIn(next.trees[0]!, 'en').missing).toEqual(['Fellow Outcasts'])
    expect(stepsProblem(main, planSteps(recommendedPlan(next, 'en')), [])).toBeNull()
    expect(recommendedPlan(madeUpAtlas(), 'en')).toBeNull()
  })

  it('goes on without a point the game does not give yet, and comes back to it', () => {
    const steps = stepsFor()
    const later = postponed(main, steps, [steps[0]!.point], steps[1]!.point)
    expect(stepsProblem(main, later, [])).toBeNull()
    expect(later).toHaveLength(steps.length)
    expect(later.findIndex(({ point }) => point === steps[1]!.point)).toBe(4)
  })
})

const NOW = Date.UTC(2026, 11, 27, 12)
const RUIN = 'Greater Essence of Ruin'
const essences = (more: Record<string, number> = {}): Record<string, number> => ({
  ...Object.fromEntries(
    (RECOMMENDED_CHOICES[63810]!.byPrice?.of ?? []).flatMap((names) =>
      (names ?? []).map((name) => [name, 2])
    )
  ),
  [RUIN]: 5,
  ...more
})
const about = (prices: Record<string, number>, at = NOW): AboutPlayer => ({
  ...NOTHING_KNOWN,
  now: NOW,
  prices: {
    is: 'ready',
    league: 'Test',
    at,
    rates: { chaos: 3, exalted: 1, divine: 300 },
    prices: {},
    stacks: { at, currency: 'exalted', prices }
  } satisfies Prices
})

describe('the option of each choice point', () => {
  it('has a reason a person without spoilers may read, and never stronger monsters', () => {
    const toEnglish = appWordsIn('en', [])
    const hidden = [EN, PT].flatMap(({ trees }) =>
      trees.flatMap(({ nodes }) =>
        Object.values(nodes).flatMap(({ name }) => (name.safe ? [] : [name.text.toLowerCase()]))
      )
    )
    const steps = stepsFor().filter(({ point }) => RECOMMENDED_CHOICES[point])
    expect(steps).toHaveLength(30)
    for (const { point, option, reason } of steps) {
      for (const text of [reason!, toEnglish(reason!)].map((one) => one.text)) {
        expect(hidden.filter((name) => text.toLowerCase().includes(name))).toEqual([])
      }
      const { name, effects } = main.nodes[point]!.options.find(({ id }) => id === option) ?? {}
      const said = [name, ...(effects ?? [])].map((one) => one?.text ?? '').join(' ')
      expect(said).not.toMatch(
        /Effectiveness of|have an additional Modifier|chance of Monster Modifiers|are Powerful|applied to the Boss/
      )
    }
    expect(stepAt('The Journey Ahead')).toMatchObject({ option: '3' })
    expect(stepAt('The Journey Ahead')!.reason!.text).toContain('Pegue a 1: mais monstros')
    // Any of them is fine: with one chosen, another would look like a mistake.
    expect(stepAt('Unseen Rivers')).not.toHaveProperty('option')
  })

  it('takes the one worth the most only with a price of now for all of them', () => {
    const now = stepAt('Essence Dowsing', [], about(essences()))
    expect(now).toMatchObject({ option: '8' })
    expect(now!.reason!.text).toBe('Pelos preços de 27/12/2026, é a que vale mais.')
    // The average of the two of the fifth: 6 against 5.
    const two = { 'Greater Essence of Flames': 9, 'Greater Essence of Insulation': 3 }
    expect(stepAt('Essence Dowsing', [], about(essences(two)))).toMatchObject({ option: '5' })
    const { 'Greater Essence of the Mind': _none, ...missing } = essences(two)
    const old = about(essences(two), NOW - 49 * 60 * 60_000)
    for (const unsure of [about(missing), old, about(essences({ ...two, [RUIN]: 6 })), undefined]) {
      const step = stepAt('Essence Dowsing', [], unsure)
      expect(step).toMatchObject({ option: '8' })
      expect(step!.reason!.text).not.toMatch(/vali|vale/)
    }
    // Ends in the dearer orb: one chaos is worth three exalted here.
    expect(stepAt('Swamp Mastery', [], about({}))).toMatchObject({ option: '2' })
  })

  it('follows the gear of the build, and says no number without it', () => {
    const attribute = 'dexterity' as const
    const step = stepAt("Craftsman's Creed", [], { ...NOTHING_KNOWN, attribute })
    expect(step).toMatchObject({ option: '2' })
    const none = stepAt("Craftsman's Creed")
    expect(none).not.toHaveProperty('option')
    expect(none!.reason!.text).toContain('atributo do equipamento')
  })

  it('goes with the points the person has, and by the list with both or none', () => {
    const [desert, mountain] = ['Desert Adept', 'Mountain Adept'].map(idOf) as [number, number]
    const optionWith = (placed: readonly number[]): string | undefined =>
      stepAt('History of the Faridun', placed)?.option
    expect([[], [desert], [mountain], [desert, mountain]].map(optionWith)).toEqual([
      '2',
      '1',
      '2',
      '2'
    ])
  })

  it('says a kept reason in the language of now, also one of an older version', () => {
    const [pt, en] = [appWordsIn('pt', []), appWordsIn('en', [])]
    for (const known of [NOTHING_KNOWN, about(essences())]) {
      for (const { reason } of stepsFor([idOf('Desert Adept')], known).filter(
        (one) => one.reason
      )) {
        expect(en(reason!).text).not.toBe(reason!.text)
        expect(pt(en(reason!))).toEqual(reason)
      }
    }
    const before = { text: 'No jogo, escolha raridade.', safe: true as const }
    expect(en(before).text).toBe('In the game, choose rarity.')
  })
})

/** A small way of picking that is the same each time. */
function picker(seed: number): () => number {
  let now = seed
  return () => {
    now = (now * 1_103_515_245 + 12_345) % 2_147_483_648
    return now / 2_147_483_648
  }
}

describe('every tree, from any start', () => {
  it.each(EN.trees.map((tree) => [tree.name.text, tree] as const))(
    '%s goes one point at a time to the last one',
    (_, tree) => {
      const all = Object.values(tree.nodes).filter(({ point }) => point !== 'start')
      const next = picker(7)
      for (const share of [0, 0.03, 0.1, 0.3, 0.6, 0.9, 0.97]) {
        // As the person marks them: any point they press comes with the way to it.
        let placed: readonly number[] = []
        while (placed.length < all.length * share) {
          const { id } = all[Math.floor(next() * all.length)]!
          placed = [...placed, ...(pathTo(tree, placed, id) ?? [])]
        }
        const now = { placed, options: {} }
        const plan =
          tree.kind === 'main'
            ? recommendedPlan(EN, 'pt', now)
            : mechanicPlan(EN, tree.id, 'x', now)
        const steps = planSteps(plan).map(({ point }) => point)
        const has = new Set([...tree.starts, ...placed])
        for (const step of steps) {
          expect(has.has(step)).toBe(false)
          expect(tree.nodes[String(step)]?.edges.some((edge) => has.has(edge))).toBe(true)
          has.add(step)
        }
        expect(all.filter(({ id }) => !has.has(id))).toEqual([])
      }
    }
  )
})
