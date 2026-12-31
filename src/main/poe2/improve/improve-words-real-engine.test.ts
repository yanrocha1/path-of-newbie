import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ImproveAbout, ImproveState, ImproveStep } from '../../../shared/poe2/improve'
import { ENGLISH_WORDS } from '../../../shared/poe2/game-language'
import {
  FIREBALL_WITCH,
  HAMMER_WARRIOR,
  LOW_MERCENARY,
  POISON_RANGER,
  witchWearing
} from '../engine/wish-builds.test-support'
import { OWN_SLOTS } from '../../../shared/poe2/live'
import type { TradeQuery } from '../../../shared/poe2/trade/trade-link'
import type { PersonToImprove } from './improve-engine'
import { openRealImprove, type RealImprove } from './improve-real.test-support'

/** What the screen says, in Portuguese. By its place, for the types of the window are not of the main process. */
type Said = {
  readonly title: readonly [string, string]
  readonly text: string
  readonly short: string
  readonly cost?: string
}
type Words = {
  readonly stepWords: (
    step: ImproveStep,
    known: object,
    of: ImproveAbout['of'],
    about: Pick<ImproveAbout, 'level'>
  ) => Said
  readonly aboutWords: (about: ImproveAbout, known: object) => readonly string[]
}
const SCREEN = '../../../renderer/src/poe2'

const least = (search: TradeQuery): Readonly<Record<string, number | undefined>> =>
  Object.fromEntries(
    search.stats.flatMap((group) =>
      group.type === 'and' ? group.filters.map(({ id, value }) => [id, value?.min]) : []
    )
  )
const FIRE = 'pseudo.pseudo_total_fire_resistance'
const COLD = 'pseudo.pseudo_total_cold_resistance'

// The bundled Lua runtime is Windows DLLs, so nothing outside Windows can load it.
describe.runIf(process.platform === 'win32')('what the steps say, with the real engine', () => {
  let real: RealImprove
  let say: (step: ImproveStep, level?: number) => Said & { readonly whole: string }
  let notes: (state: ImproveState & { status: 'ready' }) => readonly string[]

  beforeAll(async () => {
    const words = (await import(`${SCREEN}/improve/found-words`)) as Words
    const { textsIn } = (await import(`${SCREEN}/i18n/texts`)) as {
      textsIn: (language: 'pt') => object
    }
    const known = {
      texts: textsIn('pt'),
      words: ENGLISH_WORDS,
      pointName: String,
      kindIn: () => null,
      list: (names: readonly string[]) => new Intl.ListFormat('pt').format(names)
    }
    say = (step, level) => {
      const said = words.stepWords(step, known, 'build', { level: level ?? null })
      return { ...said, whole: [...said.title, said.text].join(' ') }
    }
    notes = ({ about }) => words.aboutWords(about, known)
    real = await openRealImprove()
  })
  afterAll(() => real.close())

  const ofKind = <K extends ImproveStep['kind']>(steps: readonly ImproveStep[], kind: K) =>
    steps.filter((step): step is Extract<ImproveStep, { kind: K }> => step.kind === kind)

  it('raises the quality of the gem first, and it can be accepted', async () => {
    const { state } = await real.improve(HAMMER_WARRIOR)
    const [first] = ofKind(state.steps, 'plan')
    expect(say(first!).title).toEqual(['Suba a qualidade de', 'Boneshatter'])
    expect(state.about.missed).toBe(false)
    expect(await real.plans.accept(first!.plan, 1)).toMatchObject({ state: { taken: 1 } })
  }, 300_000)

  it('without pieces of the person, says the numbers are of the build and never theirs', async () => {
    const xml = witchWearing({ level: 80, penalty: 60 }, ['+90% to Fire Resistance'])
    const { state } = await real.improve(xml)
    expect(state.about.of).toBe('build')
    expect(ofKind(state.steps, 'resistance')).toHaveLength(1)
    expect(notes(state)[0]).toBe('Números da build que você segue, não os seus.')
    expect(state.steps.map((step) => say(step).whole).join(' ')).not.toMatch(
      /\b(?:suas?|seus?|hoje|você tem)\b/i
    )
  }, 300_000)

  it('names the big point of a step and not the way to it', async () => {
    const { state } = await real.improve(FIREBALL_WITCH)
    const [first] = ofKind(state.steps, 'plan')
    expect(say(first!).title).toEqual(['Pegue', 'Breath of Fire'])
  }, 300_000)

  it('says how many points a step gives back, and that it costs gold', async () => {
    const { state } = await real.improve(POISON_RANGER.replace('level="60"', 'level="51"'))
    const back = ofKind(state.steps, 'plan').filter(({ card }) => (card.points?.back ?? 0) > 0)
    expect(back.length).toBeGreaterThan(0)
    for (const step of back) {
      const count = step.card.points!.back
      // 1130 each at level 51, by the game's own table.
      const gold = new Intl.NumberFormat('pt-BR').format(count * 1130)
      const said = say(step, state.about.level ?? undefined)
      expect(said.text).toContain(
        count === 1
          ? `Devolve 1 ponto, e isso custa até ${gold} de ouro.`
          : `Devolve ${count} pontos, e isso custa até ${gold} de ouro.`
      )
      expect(said.short).not.toBe('de graça')
      expect(said.cost).toBe(`custa até ${gold} de ouro`)
    }
  }, 300_000)

  it('makes no step of what the game only takes at the end of the campaign', async () => {
    const { state } = await real.improve(LOW_MERCENARY)
    expect(ofKind(state.steps, 'resistance')).toEqual([])
    // Empty places leave room for what is free.
    expect(ofKind(state.steps, 'plan').length).toBeGreaterThan(0)
  }, 300_000)

  it('below zero in the campaign, asks for no more than who is far below the build can wear', async () => {
    const xml = witchWearing({ level: 85, penalty: 30 }, ['+45% to Fire Resistance'], [])
    const who: PersonToImprove = {
      character: null,
      own: {
        stage: { itemSetId: '1', weaponSet: 1, skillSetId: '1', treeIndex: 1 } as never,
        level: 12,
        points: null,
        pieces: [
          {
            slot: 'Helmet',
            text: 'Item Class: Helmets\nRarity: Normal\nRusted Greathelm\n--------\nItem Level: 5'
          }
        ],
        lent: true
      },
      bare: OWN_SLOTS.filter((slot) => slot !== 'Helmet'),
      point: null
    }
    const { state } = await real.improve(xml, who)
    expect(state.about.of).toBe('person')
    const [step] = ofKind(state.steps, 'resistance')
    expect(step!.low.map(({ element, now, cap }) => [element, now, cap])).toEqual([
      ['cold', -30, 75],
      ['lightning', -30, 75]
    ])
    expect(step!.buy.search.filters?.req_filters?.filters).toEqual({ lvl: { max: 12 } })
    expect(JSON.stringify(step!.buy.search)).not.toContain(FIRE)
  }, 300_000)

  it('looks for every resistance it names, the lowest first', async () => {
    const { state } = await real.improve(
      witchWearing(
        { level: 80, penalty: 60 },
        ['+90% to Fire Resistance', '+135% to Lightning Resistance'],
        ['+63% to Cold Resistance']
      )
    )
    const [step] = ofKind(state.steps, 'resistance')
    expect(step!.low.map(({ element, now }) => [element, now])).toEqual([
      ['cold', 3],
      ['fire', 30]
    ])
    expect(say(step!).title).toEqual(['Suba as', 'resistências a dano de frio e de fogo'])
    expect(say(step!).text).toContain('dano de frio e de fogo')
    expect(least(step!.buy.search)).toMatchObject({
      [COLD]: expect.any(Number),
      [FIRE]: expect.any(Number)
    })
  }, 300_000)
})
