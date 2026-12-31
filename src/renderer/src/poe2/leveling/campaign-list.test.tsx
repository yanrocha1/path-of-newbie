// @vitest-environment happy-dom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  campaignNameIn,
  makePlan,
  NO_EDITS,
  NO_MARKS,
  NOBODY,
  type BuildActs,
  type LevelingEdits,
  type LevelingPlan,
  type LevelingStep
} from '../../../../shared/poe2/leveling'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { textsIn } from '../i18n/texts'
import { PlayingStep } from '../playing/PlayingStep'
import { actOnStep, useWithRoad } from '../playing/step-in-playing'
import {
  parsePreferences,
  usePoe2Preferences,
  type Poe2Language
} from '../preferences/preferences-store'
import { LevelingTab } from './LevelingTab'
import { useLeveling, watchLeveling } from './leveling-store'
import { pretendLeveling, type PretendLeveling } from './pretend-leveling.fixture-data'
import { showPlaceOf, useShownPlaces } from './shown-places'

vi.mock('../game-tip/use-game-words', () => ({
  useGameWords: () => ({
    language: 'en',
    name: (_kind: string, name: string) => name,
    point: (_id: number, name: string) => name
  })
}))

const settle = (): Promise<void> => act(() => new Promise<void>((done) => setTimeout(done)))
const press = async (where: string): Promise<void> => {
  const found = document.querySelector<HTMLElement>(where)
  expect(found, where).not.toBeNull()
  await act(async () => found!.click())
  await settle()
}
const row = (step: string): string => `.ll-row[data-step="${step}"]`
const rows = (): readonly string[] =>
  [...document.querySelectorAll<HTMLElement>('.ll-row')].map(({ dataset }) => dataset.step!)
const openAll = async (): Promise<void> => {
  while (document.querySelector('.ll-fold[aria-expanded="false"]')) {
    await press('.ll-fold[aria-expanded="false"]')
  }
}
const nowRows = (): number => document.querySelectorAll('.ll-row[aria-current="step"]').length

let stop = (): void => {}
async function open(told: PretendLeveling): Promise<void> {
  Object.assign(window, { api: { poe2Leveling: pretendLeveling(told) } })
  stop = watchLeveling()
  render(<LevelingTab />)
  await settle()
}
const show = (plan: LevelingPlan): void =>
  act(() => useLeveling.setState({ plan, isRead: true, failed: false }))

beforeEach(() => {
  localStorage.clear()
  useShownPlaces.setState({ steps: new Set() })
  useLeveling.setState({ plan: null, isRead: false, failed: false })
  usePoe2Preferences.setState({ language: 'pt', spoilers: false, levelingView: 'list' })
})
afterEach(() => {
  stop()
  stop = () => {}
  cleanup()
})

it('keeps one mark for the list, the road and Playing', async () => {
  await open({ act: 1, done: 0 })
  const view = {
    level: null,
    following: false,
    tree: { begins: true, count: 0 }
  } as unknown as PlayingView
  const playing = renderHook(() => useWithRoad(view))
  expect(playing.result.current?.road?.id).toBe('g1')
  await press(`${row('g1')} .ll-mark`)
  expect(document.querySelector(row('g1'))?.getAttribute('data-state')).toBe('done')
  expect(playing.result.current?.road?.id).toBe('bonus/a1-frio')

  await press('.po-choice label:nth-of-type(1) input')
  expect(document.querySelector('.lv-stop[data-step="g1"]')?.getAttribute('data-kind')).toBe('done')
  await press('.lv-did')
  expect(playing.result.current?.road?.id).toBe('s1')

  await press('.po-choice label:nth-of-type(2) input')
  expect(document.querySelector(row('bonus/a1-frio'))?.getAttribute('data-state')).toBe('done')
  await press(`${row('g1')} .ll-mark`)
  expect(document.querySelector(row('g1'))?.getAttribute('data-state')).toBe('now')
  expect(playing.result.current?.road?.id).toBe('g1')
  expect(nowRows()).toBe(1)
})

it('takes the no to an uncertain point in Playing itself, also after the campaign', async () => {
  await open({ act: 7, done: 0 })
  const plan = useLeveling.getState().plan!
  const step: LevelingStep = {
    id: 'points/maybe/1-1',
    kind: 'points',
    from: 'guide',
    act: 7,
    state: 'later',
    level: 70,
    why: null,
    take: 1,
    back: 0,
    isMaybe: true
  }
  const acts = plan.acts.map((one) =>
    one.id === 7 ? { ...one, steps: [...one.steps, step] } : one
  )
  const mark = vi.spyOn(window.api.poe2Leveling, 'mark').mockResolvedValue(true)
  show({ ...plan, level: 70, acts, spare: step.id })
  const view = {
    level: 70,
    following: true,
    tree: { count: 69 + plan.earned.has.points, ahead: [1], estimated: false }
  } as unknown as PlayingView
  const road = renderHook(() => useWithRoad(view)).result.current!.road!
  expect(road.id).not.toBe(step.id)
  render(
    <PlayingStep
      road={road}
      texts={textsIn('pt')}
      act={(asked) => actOnStep(asked as Parameters<typeof actOnStep>[0])}
      notice={null}
    />
  )
  await press('.pl-spare button')
  expect(mark).toHaveBeenCalledExactlyOnceWith(step.id, true)
})

it('takes back at once what is marked by mistake, however slow the disk is', async () => {
  await open({ act: 1, done: 0 })
  const { mark } = window.api.poe2Leveling
  const kept: boolean[] = []
  let slow = 20
  window.api.poe2Leveling.mark = async (step, done) => {
    // The first one asked for is the last to be ready.
    await new Promise((ready) => setTimeout(ready, (slow /= 4)))
    kept.push(done)
    return mark(step, done)
  }
  const button = document.querySelector<HTMLElement>(`${row('g1')} .ll-mark`)!
  act(() => {
    button.click()
    button.click()
  })
  await act(() => vi.waitFor(() => expect(kept).toEqual([true, false])))
  await settle()
  expect(document.querySelector(row('g1'))?.getAttribute('data-state')).toBe('now')
  await press(`${row('g1')} .ll-mark`)
  await act(() => vi.waitFor(() => expect(kept).toEqual([true, false, true])))
})

it('keeps under a folded act what was missed and is now marked, to take it back', async () => {
  await open({ act: 4, done: 6, left: ['a1-vida', 'a3-spirit'] })
  const missed = `[data-act="1"] ${row('bonus/a1-vida')}`
  const button = document.querySelector<HTMLElement>(`${missed} .ll-mark`)!
  button.focus()
  await press(`${missed} .ll-mark`)
  expect(document.querySelector(missed)?.getAttribute('data-state')).toBe('done')
  expect(document.activeElement).toBe(button)
  await press(`${missed} .ll-mark`)
  expect(document.querySelector(missed)?.getAttribute('data-state')).toBe('later')
})

it('does not fold back an act that the step of now had opened', async () => {
  render(<LevelingTab />)
  const plan = (await pretendLeveling({ act: 4, done: 6, left: ['a1-vida'] }).get())!
  show(plan)
  show({ ...plan, next: 'bonus/a1-vida' })
  expect(document.querySelector('[data-act="1"] .ll-body')).not.toBeNull()
  show(plan)
  expect(document.querySelector('[data-act="1"] .ll-body')).not.toBeNull()
})

it('opens on the road the first time, and remembers the list', async () => {
  expect(parsePreferences(null).levelingView).toBe('road')
  expect(parsePreferences('{"setupDone":true,"levelingView":"other"}').levelingView).toBe('road')
  usePoe2Preferences.setState({ levelingView: 'road' })
  await open({})
  expect(document.querySelector('.lv-road')).not.toBeNull()
  await press('.po-choice label:nth-of-type(2) input')
  expect(document.querySelector('.lv-list')).not.toBeNull()
  // As when the app opens again.
  const saved = Object.keys(localStorage).map((key) => localStorage.getItem(key))
  expect(saved.map((one) => parsePreferences(one).levelingView)).toEqual(['list'])
  cleanup()
  render(<LevelingTab />)
  expect(document.querySelector('.lv-list')).not.toBeNull()
})

it.each<Poe2Language>(['pt', 'en'])('names no place with spoilers off, in %s', async (language) => {
  usePoe2Preferences.setState({ language })
  await open({ act: 7, done: 0, over: true, left: ['a3-spirit'] })
  // Asked for on the road: the list still does not say it.
  act(() => showPlaceOf('bonus/a3-spirit'))
  await openAll()
  const steps = useLeveling.getState().plan!.acts.flatMap(({ steps: all }) => all)
  expect(rows().toSorted()).toEqual(steps.map(({ id }) => id).toSorted())
  // The whole markup: also the hints and what a screen reader says.
  expect(campaignNameIn(document.body.outerHTML)).toBeNull()
})

it('names the map and the boss with spoilers on', async () => {
  usePoe2Preferences.setState({ spoilers: true })
  await open({ act: 3, done: 0 })
  expect(document.querySelector(row('bonus/a3-spirit'))?.textContent).toContain(
    'The Azak Bog · chefe Ignagduk, the Bog Witch'
  )
})

it('shows each step of a full act once, and what was missed under a folded one', async () => {
  await open({ act: 3, done: 3, crowded: true, left: ['a1-vida'] })
  const { acts, next } = useLeveling.getState().plan!
  const full = acts[2]!.steps.map(({ id }) => id)
  expect(full.length).toBeGreaterThanOrEqual(14)
  const shown = [...document.querySelectorAll<HTMLElement>('[data-act="3"] .ll-row')]
  expect(shown.map(({ dataset }) => dataset.step!).toSorted()).toEqual(full.toSorted())
  expect(document.querySelector('[aria-current="step"].ll-row')?.getAttribute('data-step')).toBe(
    next
  )
  expect(nowRows()).toBe(1)
  expect(rows().filter((id) => acts[0]!.steps.some((step) => step.id === id))).toEqual([
    'bonus/a1-vida'
  ])
})

const gem = (name: string, more: object = {}) => ({
  gem: name,
  level: null,
  instead: null,
  why: null,
  supports: [],
  ...more
})
const ring = (base: string, level: number) =>
  ({ slot: 'ring1', unique: null, base, lookFor: [], level, why: null }) as const
const silent = { skills: null, pieces: null, points: null }
const GUIDE = {
  1: { ...silent, skills: [gem('Contagion'), gem('Spark')], pieces: [ring('Iron Ring', 5)] },
  2: {
    ...silent,
    skills: [gem('Contagion'), gem('Despair')],
    pieces: [ring('Ruby Ring', 20)]
  },
  3: silent,
  4: silent,
  5: silent,
  6: silent,
  7: silent
} as unknown as BuildActs
const planOf = (build: string, edits: LevelingEdits = NO_EDITS): LevelingPlan =>
  makePlan({ build, path: '', guide: GUIDE, edits, marks: NO_MARKS, person: NOBODY, said: null })

it('puts what leaves beside what comes in, from the guide and from the AI', () => {
  render(<LevelingTab />)
  show(planOf('a'))
  expect(document.querySelector(`${row('piece/ring1/ruby-ring')} .ll-out`)?.textContent).toBe(
    'SaiIron Ring'
  )
  expect(document.querySelector(`${row('piece/ring1/iron-ring')} .ll-out`)).toBeNull()
  // Nobody says what takes its place, so it only leaves.
  expect(document.querySelector('[data-act="2"] .ll-gems')?.textContent).toBe('Saem de usoSpark')
  expect(document.querySelector('[data-act="3"] .ll-unknown')?.textContent).toBe(
    'O guia não traz deste ato: gemas, peças, árvore.'
  )
  expect(screen.queryByText('Completar com a IA')).not.toBeNull()

  const why = { pt: 'Mata grupos mais rápido.', en: 'Kills groups faster.' }
  const skills = [gem('Contagion'), gem('Despair', { instead: 'Spark', why })]
  show(planOf('a', { ...NO_EDITS, acts: { 2: { skills } } } as unknown as LevelingEdits))
  const changed = document.querySelector(row('gem/despair'))
  expect(changed?.querySelector('.ll-out')?.textContent).toBe('SaiSpark')
  expect(changed?.textContent).toContain(why.pt)
  expect(document.querySelector('[data-act="2"] .ll-gems')?.textContent).not.toContain('Spark')
  expect(screen.queryByText('Completar com a IA')).toBeNull()
})

it('says that a piece leaves only when that is sure', () => {
  render(<LevelingTab />)
  const pieces = [ring('Iron Ring', 5), { ...ring('Ruby Ring', 6), slot: 'ring2' }]
  const shown = (second: readonly object[]): (string | undefined)[] => {
    const guide = {
      ...GUIDE,
      1: { ...silent, pieces },
      2: { ...silent, pieces: second }
    } as unknown as BuildActs
    const told = { build: 'a', path: '', edits: NO_EDITS, marks: NO_MARKS, person: NOBODY }
    show(makePlan({ ...told, guide, said: null }))
    return [...document.querySelectorAll('[data-act="2"] .ll-row[data-kind="piece"]')].map(
      (one) => one.querySelector('.ll-out')?.textContent ?? undefined
    )
  }
  const gold = { ...ring('Gold Ring', 20), slot: 'ring2' }
  expect(shown([gold])).toEqual(['SaiRuby Ring'])
  expect(shown([{ ...gold, leaves: 'Ruby Ring' }])).toEqual(['SaiRuby Ring'])
  expect(shown([{ ...gold, leaves: null }])).toEqual([undefined])
  // The second ring goes to the first place, and only the first one leaves.
  expect(shown([ring('Ruby Ring', 20), gold])).toEqual(['SaiIron Ring', undefined])
})

it('begins again with another build', async () => {
  render(<LevelingTab />)
  show(
    await pretendLeveling({ act: 4 })
      .get()
      .then((plan) => plan!)
  )
  await press('[data-act="1"] .ll-fold')
  show({ ...(await pretendLeveling({ act: 3 }).get())!, build: 'other' })
  expect(document.querySelector('[data-act="1"] .ll-fold')?.getAttribute('aria-expanded')).toBe(
    'false'
  )
  expect(document.querySelector('[data-home]')?.getAttribute('data-act')).toBe('3')
  expect(nowRows()).toBe(1)
})

it('does not fold an act that ends while it is read', async () => {
  render(<LevelingTab />)
  show((await pretendLeveling({ act: 2 }).get())!)
  show((await pretendLeveling({ act: 3 }).get())!)
  expect(document.querySelector('[data-act="2"] .ll-body')).not.toBeNull()
})

it('has the six acts folded after the campaign, and says when nothing is left', async () => {
  await open({ act: 7, done: 99, over: true })
  expect(document.querySelectorAll('.ll-act[data-folded]')).toHaveLength(6)
  expect(document.querySelector('[data-home]')?.textContent).toContain('Tudo feito')
  expect(nowRows()).toBe(0)
})

it('has no switch before there is a plan', async () => {
  await open({ none: true })
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sua campanha')
  expect(document.querySelector('.lv-views')).toBeNull()
})

it.each([
  ['pt', 'até o nível 99', 'mais adiante', 'ficou para trás'],
  ['en', 'by level 99', 'later on', 'left behind']
] as const)(
  'says until when spread points come, and never as left behind, in %s',
  async (language, until, ahead, behind) => {
    await open({ act: 7, done: 0 })
    act(() => usePoe2Preferences.setState({ language, levelingView: 'road' }))
    const { plan } = useLeveling.getState()
    const points = {
      act: 7,
      kind: 'points',
      from: 'guide',
      state: 'later',
      why: null,
      back: 0
    } as const
    // A trial the table says no level of is the next step, after all that has one.
    const trial = {
      ...plan!.acts.flatMap(({ steps }) => steps).find(({ kind }) => kind === 'ascendancy')!,
      id: 'trial',
      act: 7,
      level: null,
      state: 'now'
    } as const
    const steps = [
      { ...points, id: 'old', level: 70, take: 3 },
      {
        ...points,
        id: 'rest',
        level: 99,
        take: 19,
        isSpread: true,
        toward: [{ id: 1, name: 'Mind Over Matter' }]
      },
      trial
    ] as const
    show({
      ...plan!,
      level: 79,
      next: 'trial',
      acts: plan!.acts.map((one) => (one.id === 7 ? { ...one, steps } : one))
    })
    const headOf = async (id: string): Promise<string> => {
      await press(`.lv-stop[data-step="${id}"]`)
      return document.querySelector('.lv-way > header')!.textContent!
    }
    const rest = await headOf('rest')
    expect(rest).toContain(until)
    expect(rest).toContain(ahead)
    expect(rest).not.toContain(behind)
    expect(await headOf('old')).toContain(behind)
    act(() => usePoe2Preferences.setState({ levelingView: 'list' }))
    expect(document.querySelector(`${row('rest')} .ll-level`)?.textContent).toBe(until)
  }
)

it('answers a point that only may be there with a no', async () => {
  await open({ act: 7, done: 0 })
  const { plan } = useLeveling.getState()
  const spare = {
    act: 7,
    kind: 'points',
    from: 'guide',
    state: 'later',
    why: null,
    back: 0,
    id: 'points/maybe/0-6',
    level: 79,
    take: 1,
    isMaybe: true
  } as const
  act(() => usePoe2Preferences.setState({ levelingView: 'road' }))
  show({
    ...plan!,
    spare: spare.id,
    acts: plan!.acts.map((one) => (one.id === 7 ? { ...one, steps: [spare, ...one.steps] } : one))
  })
  await press('.lv-spare')
  expect(document.querySelector('.lv-did')?.textContent).toBe('Não tenho')
  expect(document.querySelector('.lv-way > header')?.textContent).not.toContain('ficou para trás')
})
