// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type {
  JoinRequest,
  JoinResult,
  KeptFiles,
  PartFacts,
  Poe2BroughtBuild,
  Poe2BroughtNews,
  Poe2Build,
  Poe2KeptPart
} from '../../../../shared/poe2/build'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { useKeptBuilds } from '../build/kept-builds'
import { textsIn } from '../i18n/texts'
import { useLive } from '../playing/live-character'
import { updatePreferences } from '../preferences/preferences-store'
import { editParts, joinKept, moreParts } from './kept-parts'
import { useBring } from './bring-state'
import { bringFiles, closeBring, startBring, watchBrought } from './bring-store'
import { BringPlace } from './BringPlace'
import { apartOf } from './parts-apart'
import { draftWith } from './parts-draft'

vi.mock('../browser/GuideBeside', () => ({
  GuideBeside: ({ children }: { children: React.ReactNode }) => children
}))
vi.mock('../live/LiveConsent', () => ({ useLiveConsent: () => () => {} }))

const GUIDE = 'maxroll.gg/poe2/build-guides/inventada'
const BUILD = bigBuild as unknown as Poe2Build
const { t } = textsIn('pt')

let brought: Poe2BroughtBuild[] = []
let tell: (news: Poe2BroughtNews) => void = () => {}
const joinParts = vi.fn(async (_asked: JoinRequest): Promise<JoinResult> => ({
  ok: true,
  build: BUILD
}))
const importBrought = vi.fn(async (_id: string) => ({ ok: true, build: BUILD }))
const partsOf = vi.fn(async (_id: string): Promise<Poe2KeptPart[]> => [])
const keepFiles = vi.fn(async (files: readonly { name: string }[]): Promise<KeptFiles> => ({
  ids: files.map(({ name }) => name.replace('.build', '')),
  out: []
}))

const facts = (id: string, more: Partial<PartFacts> = {}): PartFacts => ({
  id,
  name: id,
  file: id,
  guide: GUIDE,
  className: 'Witch',
  ascendancy: null,
  points: 40,
  fileLevel: null,
  nameLevel: null,
  lastLevel: null,
  ...more
})
const inside = (id: string, level: number, more: Partial<PartFacts> = {}): Poe2KeptPart => ({
  ...facts(id, more),
  level,
  by: 'name',
  used: true
})
const FIVE = [
  facts('Campaign One', { nameLevel: 1, points: 20 }),
  facts('Campaign Two', { nameLevel: 20, points: 40 }),
  facts('Early', { nameLevel: 55, points: 90 }),
  facts('Mid', { nameLevel: 82, points: 110 }),
  facts('Late', { nameLevel: 90, points: 120 })
]

const settle = (): Promise<void> =>
  act(async () => void (await new Promise((done) => setTimeout(done, 5))))
const press = async (name: string | RegExp): Promise<void> => {
  act(() => screen.getByRole('button', { name }).click())
  await settle()
}
const arrive = async (...parts: PartFacts[]): Promise<void> => {
  for (const part of parts) {
    brought = [{ ...part, at: brought.length, site: 'maxroll.gg', gems: 1 }, ...brought]
    tell({ id: part.id })
  }
  await settle()
}
const joined = (): unknown =>
  joinParts.mock.lastCall?.[0].parts.map(({ id, level, used }) => [id, level, used])
const PARTLY = keptBuild('mine', {
  current: true,
  guide: GUIDE,
  reach: { level: 20, isSure: true }
})

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  localStorage.clear()
  brought = []
  window.api = {
    poe2Build: {
      joinParts,
      importBrought,
      partsOf,
      keepFiles,
      keepStage: async () => {},
      importLink: async () => ({ ok: false, error: { code: 'link-not-accepted' } }),
      listBrought: async () => brought,
      onBrought: (callback: typeof tell) => {
        tell = callback
        return () => {}
      }
    },
    fs: { writeFile: async () => {} },
    app: {}
  } as never
  closeBring()
  useLive.setState({ byHand: {}, game: null })
  useKeptBuilds.setState({ kept: [], others: [] })
  useBuild.setState({ build: null, told: null, selection: null, reading: false, error: null })
  updatePreferences({ language: 'pt', setupDone: true, character: 'none', nickname: '' })
  watchBrought()
  render(<BringPlace hasAi={false} />)
})

it('waits for every phase, whatever order they come in, and makes one build of them', async () => {
  startBring()
  const [one, two, early, mid, late] = FIVE as [PartFacts, ...PartFacts[]] as PartFacts[]
  await arrive(early!, one!, late!)
  expect(screen.getByText(t('partsArrived', { n: 3 }))).toBeTruthy()
  expect(joinParts).not.toHaveBeenCalled()
  await arrive(mid!, two!)
  await press(/^Usar com/)
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['Campaign Two', 20, true],
    ['Early', 55, true],
    ['Mid', 82, true],
    ['Late', 90, true]
  ])
  expect(joinParts.mock.lastCall?.[0]).toMatchObject({ into: null, drop: [], withoutSwaps: false })
  expect(importBrought).not.toHaveBeenCalled()
  expect(useBring.getState().wait).toBe('level')
})

it('shows a guess before using it, and takes the level the person writes', async () => {
  await arrive(FIVE[0]!, facts('Sem nível', { points: 60 }))
  expect(screen.getByText(t('partsByPoints'))).toBeTruthy()
  const level = (): HTMLElement => screen.getByLabelText(t('partsLevelOf', { name: 'Sem nível' }))
  fireEvent.blur(level(), { target: { value: '33' } })
  await press(t('partsFix'))
  // Not a level of the game: the last good one counts.
  fireEvent.blur(level(), { target: { value: '330' } })
  await press(/^Usar com/)
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['Sem nível', 33, true]
  ])
})

it('keeps two endings of the same level, and follows the one the person says', async () => {
  await arrive(
    FIVE[0]!,
    facts('End budget', { nameLevel: 90, points: 118 }),
    facts('End mirror', { nameLevel: 90, points: 120 })
  )
  await press(t('partsUseThis'))
  await press(t('partsUse', { n: 2 }))
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['End mirror', 90, true],
    ['End budget', 90, false]
  ])
})

it('never joins other classes or other guides by itself, and what came with no guide it does', async () => {
  await arrive(FIVE[0]!, facts('Slam', { className: 'Warrior', guide: 'maxroll.gg/other' }))
  await press(/^Usar com/)
  expect(screen.getByText(t('partsGuides', { n: 2 }))).toBeTruthy()
  // Of two classes, not even the person can.
  expect(screen.queryByRole('button', { name: t('partsAllSame') })).toBeNull()
  // Named by its guide, with the file under it.
  await press(/^Other.*Slam/)
  expect(importBrought).toHaveBeenCalledExactlyOnceWith('Slam', false)
  expect(joinParts).not.toHaveBeenCalled()

  act(closeBring)
  brought = [
    { ...facts('a', { guide: '', nameLevel: 1 }), at: 1, site: '', gems: 1 },
    { ...facts('b', { guide: '', nameLevel: 20 }), at: 2, site: '', gems: 1 }
  ]
  await act(() => bringFiles([new File(['{}'], 'a.build'), new File(['{}'], 'b.build')]))
  await press(/^Usar com/)
  expect(joined()).toEqual([
    ['a', 1, true],
    ['b', 20, true]
  ])
})

it('goes back to the guide for the rest, and puts it in the build there is', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([inside('Campaign One', 1, { points: 22 }), inside('Campaign Two', 25)])
  act(moreParts)
  expect(useBring.getState().guide).toBe(`https://${GUIDE}`)
  // Brought again: its new file takes the place of the old one.
  await arrive(FIVE[2]!, { ...FIVE[0]!, id: 'again' })
  await press(/^Usar com/)
  expect(joinParts.mock.lastCall?.[0].into).toBe('mine')
  expect(joined()).toEqual([
    ['again', 1, true],
    ['Campaign Two', 25, true],
    ['Early', 55, true]
  ])
})

it('asks when only the names say two guides, and one press joins them all', async () => {
  const files = ['Raio', 'Cometa'].flatMap((guide, of) =>
    ['Act 1-3', 'Endgame'].map((phase, at) =>
      facts(`${guide} ${phase}`, { guide: '', points: 30 + at * 70 + of * 20 })
    )
  )
  await arrive(...files)
  expect(screen.getByText(t('partsPerhapsGuides', { n: 2 }))).toBeTruthy()
  await press(/^Cometa/)
  expect(screen.getAllByText(new RegExp(t('outPerhapsGuide')))).toHaveLength(2)
  await press(t('partsAllSame'))
  expect(screen.queryByText(new RegExp(t('outPerhapsGuide')))).toBeNull()
  await press(/^Usar com/)
  expect(joinParts.mock.lastCall?.[0].parts.map(({ id }) => id).toSorted()).toEqual(
    files.map(({ id }) => id).toSorted()
  )
})

it('puts all the files of one name in the build, each at its level, or only the one they say', async () => {
  const same = [40, 80, 118].map((points) =>
    facts(`f${points}`, { name: 'Lich', file: 'export', points })
  )
  await arrive(...same)
  expect(screen.getByText(t('partsSameName'))).toBeTruthy()
  expect(screen.queryByText(/versões/)).toBeNull()
  for (const points of [40, 80, 118]) {
    expect(screen.getByText(new RegExp(`^${t('bringPoints', { n: points })}`))).toBeTruthy()
  }
  fireEvent.click(screen.getAllByRole('button', { name: t('partsUseOnly') })[1]!)
  expect(screen.getByRole('button', { name: t('partsUseOne') })).toBeTruthy()
  await press(t('partsUseAll'))
  await press(/^Usar com 3/)
  expect(joinParts.mock.lastCall?.[0].parts).toMatchObject([
    { id: 'f40', level: 1, used: true },
    { id: 'f80', used: true },
    { id: 'f118', used: true }
  ])
})

it('does not take a file of the same name and far more points for a new version', () => {
  const kept = [{ ...inside('old', 1, { name: 'Lich', file: 'export', points: 40 }), from: 'mine' }]
  const draft = draftWith(kept, [facts('new', { name: 'Lich', file: 'export', points: 100 })])
  expect(draft.map(({ id, used }) => [id, used])).toEqual([
    ['old', true],
    ['new', true]
  ])
  expect(draft[1]!.level).toBeGreaterThan(20)
})

it('asks before putting a file of an unknown guide in the build in use', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([inside('Campaign One', 1)])
  await arrive(facts('Solta', { guide: '', nameLevel: 55 }))
  await press(/^Usar com/)
  expect(screen.getByText(t('partsOfThis', { build: 'mine' }))).toBeTruthy()
  await press(t('placeUse'))
  expect(importBrought).toHaveBeenCalledExactlyOnceWith('Solta', true)
  expect(joinParts).not.toHaveBeenCalled()
})

it('keeps a phase apart from a build too old to say what is in it', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([])
  await arrive(facts('Solta', { guide: '', nameLevel: 55 }))
  await press(/^Usar com/)
  await press(t('partsOfThisYes'))
  expect(screen.getByText(t('partsTooOld'))).toBeTruthy()
  expect(importBrought).toHaveBeenCalledExactlyOnceWith('Solta', true)
  expect(joinParts).not.toHaveBeenCalled()
})

it('changes the phases of a build, and says when accepted swaps would be lost', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([inside('Campaign One', 1), inside('Early', 55), inside('Late', 90)])
  joinParts.mockResolvedValueOnce({ ok: false, swaps: 2 })
  await act(editParts)
  await press(t('partsOut', { name: 'Late' }))
  await press(t('partsOrderYes'))
  expect(screen.getByText(t('partsSwaps', { n: 2 }))).toBeTruthy()
  expect(useBuild.getState().build).toBeNull()
  await press(t('partsSwapsYes'))
  expect(joinParts.mock.lastCall?.[0]).toMatchObject({ into: 'mine', withoutSwaps: true })
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['Early', 55, true]
  ])
})

it('joins with one press the builds an older version kept apart', async () => {
  const site = { origin: { kind: 'guide', from: 'maxroll.gg' } } as const
  const whole = keptBuild('Late', { ...site, current: true })
  const early = keptBuild('Early', {
    ...site,
    ascendancy: null,
    reach: { level: 55, isSure: false }
  })
  const others = [
    keptBuild('Slam', { ...site, className: 'Warrior', reach: { level: 20, isSure: true } }),
    keptBuild('Elsewhere', { origin: { kind: 'guide', from: 'mobalytics.gg' } }),
    keptBuild('PoB', { ...site, isPlanner: false })
  ]
  const apart = apartOf([whole, others[0]!, early, ...others.slice(1)])
  expect(apart.map(({ id }) => id)).toEqual(['Late', 'Early'])
  // Two whole builds are only two builds.
  expect(apartOf([whole, keptBuild('Another', site)])).toEqual([])
  useKeptBuilds.setState({ kept: [whole, early] })
  partsOf.mockImplementation(async (id) => [
    id === 'Late'
      ? inside('kept-Late', 90, { name: 'Late', nameLevel: 90, points: 120 })
      : inside('kept-Early', 1, { name: 'Early', nameLevel: 1, points: 60 })
  ])
  await act(() => joinKept(apart))
  await settle()
  expect(joinParts.mock.lastCall?.[0]).toMatchObject({ into: 'Late', drop: ['Early'] })
  expect(joined()).toEqual([
    ['kept-Early', 1, true],
    ['kept-Late', 90, true]
  ])
})

it('leaves apart a build whose phase the person took out of the list', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockImplementation(async (id) => [inside(`kept-${id}`, 1, { name: id })])
  await act(() =>
    joinKept(['mine', 'b', 'c'].map((id) => keptBuild(id, { current: id === 'mine' })))
  )
  await settle()
  await press(t('partsOut', { name: 'mine' }))
  fireEvent.change(screen.getByLabelText(t('partsLevelOf', { name: 'c' })), {
    target: { value: '40' }
  })
  await press(t('partsOrderYes'))
  expect(joinParts.mock.lastCall?.[0]).toMatchObject({ into: 'b', drop: ['c'] })
})

const OTHER = 'maxroll.gg/poe2/build-guides/outra'
const FIRST = facts('Autor Build - Campaign', { points: 40 })
const NEXT = [
  facts('Outra Build - Campaign', { guide: OTHER, points: 45 }),
  facts('Outra Build - Act 4 Decay +', { guide: OTHER, points: 70 }),
  facts("Outra Build - T15's", { guide: OTHER, points: 120 })
] as const
const setLevel = (name: string, value: number): boolean =>
  fireEvent.change(screen.getByLabelText(t('partsLevelOf', { name })), {
    target: { value: String(value) }
  })

it('joins two guides when the person asks, at the level they say, with one beginning', async () => {
  await arrive(FIRST, ...NEXT)
  expect(screen.queryByRole('button', { name: /^Usar com/ })).toBeNull()
  await press(t('partsAllSame'))
  expect(screen.getByText(t('partsMixed'))).toBeTruthy()
  setLevel(NEXT[1].name, 41)
  setLevel(NEXT[2].name, 80)
  await press(t('partsOrderYes'))
  expect(screen.getByText(t('partsEither', { n: 1 }))).toBeTruthy()
  await press(/^Autor Build/)
  expect(joined()).toEqual([
    [FIRST.id, 1, true],
    [NEXT[0].id, 1, false],
    [NEXT[1].id, 41, true],
    [NEXT[2].id, 80, true]
  ])
})

it('offers to go on with another guide in the build that ends early', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([inside(FIRST.id, 1, { name: FIRST.name })])
  await arrive(facts('Outra - Early Maps', { guide: OTHER, nameLevel: 41 }))
  await press(/^Usar com/)
  expect(joinParts).not.toHaveBeenCalled()
  expect(screen.getByText(t('partsOfOther', { build: 'mine' }))).toBeTruthy()
  await press(t('partsOfThisYes'))
  // All of its levels are written, and still the person sees where one guide gives way to the other.
  expect(screen.getByText(t('partsMixed'))).toBeTruthy()
  await press(t('partsOrderYes'))
  expect(joinParts.mock.lastCall?.[0].into).toBe('mine')
  expect(joined()).toEqual([
    [FIRST.id, 1, true],
    ['Outra - Early Maps', 41, true]
  ])
})

it('loses no phase to another with the same name inside, of this guide or of another', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  const same = { name: 'Inventada' }
  partsOf.mockResolvedValue([
    inside('one', 1, { ...same, file: 'Campaign', points: 30 }),
    inside('two', 30, { ...same, file: 'Early', points: 60 })
  ])
  act(moreParts)
  await arrive(facts('three', { ...same, file: 'Late', nameLevel: 90, points: 120 }))
  await press(/^Usar com/)
  expect(joined()).toEqual([
    ['one', 1, true],
    ['two', 30, true],
    ['three', 90, true]
  ])

  joinParts.mockClear()
  act(closeBring)
  act(moreParts)
  await arrive(facts('theirs', { ...same, guide: OTHER, file: 'Campaign', points: 33 }))
  await press(/^Usar com/)
  await press(t('partsOfThisYes'))
  expect(joinParts).not.toHaveBeenCalled()
  expect(
    useBring
      .getState()
      .draft.map(({ id }) => id)
      .toSorted()
  ).toEqual(['one', 'theirs', 'two'])
})

it('keeps the level the person gave to a phase that comes again', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([
    inside('Campaign One', 1),
    { ...inside('Early', 41, { points: 88 }), by: 'person' },
    inside('Late', 90)
  ])
  act(moreParts)
  await arrive({ ...FIVE[2]!, id: 'again', file: 'Early (1)' })
  await press(/^Usar com/)
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['again', 41, true],
    ['Late', 90, true]
  ])
})

it('keeps what the person changed in the list while they bring another phase', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([inside('Campaign One', 1), inside('Early', 55), inside('Mid', 82)])
  await act(editParts)
  setLevel('Early', 41)
  await press(t('partsOut', { name: 'Mid' }))
  await press(t('partsAdd'))
  await arrive(FIVE[4]!)
  await press(/^Usar com/)
  // Nothing is saved before they say the list is right.
  expect(joinParts).not.toHaveBeenCalled()
  expect(screen.getByLabelText<HTMLInputElement>(t('partsLevelOf', { name: 'Early' })).value).toBe(
    '41'
  )
  await press(t('partsAdd'))
  await arrive(FIVE[1]!)
  await press(/^Usar com/)
  await press(t('partsOrderYes'))
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['Campaign Two', 20, true],
    ['Early', 41, true],
    ['Late', 90, true]
  ])

  // Asked for from the build itself, it begins from what is saved.
  act(closeBring)
  await act(editParts)
  setLevel('Early', 33)
  act(closeBring)
  act(moreParts)
  await arrive({ ...FIVE[4]!, id: 'later' })
  await press(/^Usar com/)
  expect(joined()).toContainEqual(['Early', 55, true])
})

it('puts one file more in the build it was asked for, also when the guide is not known', async () => {
  useKeptBuilds.setState({ kept: [keptBuild('mine', { current: true })] })
  partsOf.mockResolvedValue([inside('Campaign One', 1, { guide: '' })])
  act(moreParts)
  expect(screen.getByText(t('partsLink'))).toBeTruthy()
  brought = [{ ...facts('Early', { guide: '', nameLevel: 55 }), at: 1, site: '', gems: 1 }]
  await act(() => bringFiles([new File(['{}'], 'Early.build')]))
  await press(/^Usar com/)
  expect(joinParts.mock.lastCall?.[0].into).toBe('mine')
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['Early', 55, true]
  ])
})

it('joins once when the person presses twice', async () => {
  useKeptBuilds.setState({ kept: [PARTLY] })
  partsOf.mockResolvedValue([inside('Campaign One', 1)])
  act(moreParts)
  await arrive(FIVE[2]!)
  const done = screen.getByRole('button', { name: t('partsUseOne') })
  act(() => {
    done.click()
    done.click()
  })
  await settle()
  expect(joinParts).toHaveBeenCalledOnce()
})

it('keeps the levels of a build that had phases when another joins it', async () => {
  const had = keptBuild('had', {
    current: true,
    guide: GUIDE,
    parts: [inside('Campaign One', 1), inside('Mid', 63)]
  })
  const alone = keptBuild('alone', { guide: OTHER })
  useKeptBuilds.setState({ kept: [had, alone] })
  partsOf.mockImplementation(async (id) =>
    id === 'had'
      ? [inside('Campaign One', 1), { ...inside('Mid', 63), by: 'person' }]
      : [inside('Theirs', 1, { guide: OTHER, nameLevel: 80, points: 120 })]
  )
  await act(() => joinKept([had, alone]))
  await settle()
  await press(t('partsOrderYes'))
  expect(joinParts.mock.lastCall?.[0]).toMatchObject({ into: 'had', drop: ['alone'] })
  expect(joined()).toEqual([
    ['Campaign One', 1, true],
    ['Mid', 63, true],
    ['Theirs', 80, true]
  ])
})

it('says which files are of no use, and goes on with the others', async () => {
  keepFiles.mockResolvedValueOnce({
    ids: ['a', 'b', 'c'],
    out: [{ name: 'x.build', why: 'broken' }]
  })
  brought = [
    { ...facts('a', { nameLevel: 1 }), at: 1, site: '', gems: 1 },
    { ...facts('b', { nameLevel: 40 }), at: 2, site: '', gems: 1 },
    { ...facts('c', { nameLevel: 20, className: 'Warrior' }), at: 3, site: '', gems: 1 }
  ]
  await act(() => bringFiles(['a', 'b', 'c', 'x'].map((one) => new File(['{}'], `${one}.build`))))
  expect(screen.getByText('x.build').parentElement?.textContent).toContain(t('outBroken'))
  expect(screen.getByText(t('outClass', { name: 'Warrior' }), { exact: false })).toBeTruthy()
  await press(t('partsUse', { n: 2 }))
  expect(joined()).toEqual([
    ['a', 1, true],
    ['b', 40, true]
  ])
})

it('loses neither build, whether the new one takes the place or is only kept', async () => {
  const mine = keptBuild('mine', { current: true, guide: OTHER })
  const fresh = keptBuild('fresh', { current: true })
  const useKept = vi.fn(async (id: string) => {
    useKeptBuilds.setState(({ kept }) => ({
      kept: kept.map((one) => ({ ...one, current: one.id === id }))
    }))
    return { ok: true, build: BUILD }
  })
  Object.assign(window.api.poe2Build, { useKept })
  updatePreferences({ character: 'build' })
  useKeptBuilds.setState({ kept: [mine] })
  joinParts.mockImplementationOnce(async () => {
    useKeptBuilds.setState({ kept: [fresh, { ...mine, current: false }] })
    return { ok: true, build: BUILD }
  })
  await arrive(FIVE[0]!, FIVE[2]!)
  await press(/^Usar com/)
  expect(useBring.getState()).toMatchObject({ wait: 'place', before: 'mine' })
  await press(t('placeKeep'))
  expect(useKept).toHaveBeenLastCalledWith('mine')
  await press(t('placeTake'))
  expect(useKept).toHaveBeenLastCalledWith('fresh')
  await press(t('placeBack', { build: 'mine' }))
  expect(useKeptBuilds.getState().kept.find(({ current }) => current)?.id).toBe('mine')
  expect(useKeptBuilds.getState().kept).toHaveLength(2)
})

it('asks which of two guides before anything is mixed, and the other stays a press away', async () => {
  startBring()
  await arrive(
    facts('Ato A', { nameLevel: 1 }),
    facts('Ato B', { nameLevel: 1, guide: OTHER }),
    facts('Mapas B', { nameLevel: 65, guide: OTHER })
  )
  expect(screen.getByText(t('partsManyGuides', { n: 2 }))).toBeTruthy()
  await press(/^Outra/)
  expect(screen.queryByText('Ato A')?.closest('.parts-left')).toBeTruthy()
  await press(t('outUseGuide', { name: 'Inventada' }))
  await press(t('outUseGuide', { name: 'Outra' }))
  await press(/^Usar com/)
  expect(joined()).toEqual([
    ['Ato B', 1, true],
    ['Mapas B', 65, true]
  ])
})

it('says why one of two endings is in use, and swaps them in one press', async () => {
  startBring()
  await arrive(
    facts('Ato', { nameLevel: 1, mark: 'a' }),
    facts('Final Gelo', { points: 120, mark: 'b' }),
    facts('Final Fogo', { points: 120, mark: 'c' })
  )
  expect(screen.getByText(t('partsWhyName'))).toBeTruthy()
  await press(t('partsUseThis'))
  expect(screen.getByText(t('partsWhyPerson'))).toBeTruthy()
  await press(/^Usar com/)
  expect(joined()).toMatchObject([
    ['Ato', 1, true],
    ['Final Gelo', expect.any(Number), true],
    ['Final Fogo', expect.any(Number), false]
  ])
})

it('keeps the newest version of a phase the build has, whichever came last, with the other', async () => {
  const day = (n: number): number => Date.UTC(2026, 0, n)
  const old = inside('old', 45, { name: 'Ato 4', file: 'Ato 4', mark: 'one', made: day(2) })
  const kept = { ...old, from: null }
  const came = (id: string, n: number): PartFacts =>
    facts(id, { name: 'Ato 4', file: 'Ato 4', mark: id, made: day(n) })
  expect(draftWith([kept], [came('newer', 3)]).map(({ id, used }) => [id, used])).toEqual([
    ['newer', true],
    ['old', false]
  ])
  expect(draftWith([kept], [came('older', 1)]).map(({ id, used }) => [id, used])).toEqual([
    ['old', true],
    ['older', false]
  ])
  // The same content is the same phase.
  expect(draftWith([kept], [{ ...came('copy', 9), mark: 'one' }])).toHaveLength(1)
})

it('does not say that a phase is missing while a file is of none of the list', async () => {
  startBring()
  await arrive(facts('Campaign', { nameLevel: 1 }), facts('Lich v3'))
  act(() => useBring.setState({ listed: ['Campaign', 'Endgame'] }))
  expect(screen.getByText(t('guideListUnsure', { names: 'Lich v3' }))).toBeTruthy()
  expect(screen.queryByText(t('guideListLackOne', { all: 2 }))).toBeNull()
})
