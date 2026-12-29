// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PartFacts, Poe2BroughtBuild, Poe2Build } from '../../../../shared/poe2/build'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { BUILD_ERRORS } from '../build/build-error-text'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { useKeptBuilds } from '../build/kept-builds'
import { textsIn } from '../i18n/texts'
import { useLive } from '../playing/live-character'
import { updatePreferences } from '../preferences/preferences-store'
import { openSettings } from '../settings/settings-place'
import { openTab, useShellPlace } from '../shell/shell-place'
import { isWaiting } from './bring-flow'
import { outOfDraft } from './bring-parts'
import { editParts, joinKept, moreParts } from './kept-parts'
import { EMPTY, useBring } from './bring-state'
import { bringFiles, bringWritten, startBring, watchBrought } from './bring-store'
import { BringLink } from './BringForm'
import { BringPlace } from './BringPlace'
import { BringWaiting } from './BringWaiting'
import { watchTalk } from './kept-talk'

vi.mock('../browser/GuideBeside', () => ({
  GuideBeside: ({ children }: { children: React.ReactNode }) => children
}))
vi.mock('../live/LiveConsent', () => ({ useLiveConsent: () => () => {} }))

const GUIDE = 'https://maxroll.gg/poe2/build-guides/inventada'
const OTHER = 'https://maxroll.gg/poe2/build-guides/outra'
const PAGE = '<h2>Começo</h2>https://pobb.in/Aa1 <h2>Fim</h2>https://pobb.in/Bb2 '
const { t } = textsIn('pt')
const came = (at: string): Poe2Build => {
  const big = bigBuild as unknown as Poe2Build
  return { ...big, source: { ...big.source, importedAt: at } } as Poe2Build
}
const NEW = came('2026-02-02T00:00:00.000Z')
const OWN = came('2026-01-01T00:00:00.000Z')

const facts = (id: string, more: Partial<PartFacts> = {}): Poe2BroughtBuild => ({
  id,
  name: `Fase ${id}`,
  file: id,
  guide: GUIDE.replace('https://', ''),
  className: 'Monk',
  ascendancy: null,
  points: 40,
  fileLevel: null,
  nameLevel: null,
  lastLevel: null,
  at: 1,
  site: 'maxroll.gg',
  gems: 1,
  ...more
})
const ONE = facts('one', { nameLevel: 1, points: 20 })
const TWO = facts('two', { points: 60 })
const APART = facts('apart', { guide: OTHER.replace('https://', ''), points: 90, nameLevel: 60 })

let brought: Poe2BroughtBuild[] = []
let stop = (): void => {}
let tell: (news: { id: string }) => void = () => {}
const joinParts = vi.fn(async (_asked: object) => ({ ok: true, build: NEW }))
const settle = (): Promise<void> =>
  act(async () => void (await new Promise((done) => setTimeout(done, 3))))
const press = async (name: string | RegExp): Promise<void> => {
  act(() => screen.getByRole('button', { name }).click())
  await settle()
}
const field = (): HTMLInputElement => screen.getByRole('textbox', { name: t('bringField') })
const type = (text: string): boolean => fireEvent.change(field(), { target: { value: text } })
const send = async (text: string): Promise<void> => {
  type(text)
  fireEvent.submit(field())
  await settle()
}
const arrive = async (...parts: Poe2BroughtBuild[]): Promise<void> => {
  for (const part of parts) {
    brought = [part, ...brought.filter(({ id }) => id !== part.id)]
    tell({ id: part.id })
    await settle()
  }
}
const say21 = async (): Promise<void> => {
  const level = screen.getByRole('textbox', { name: t('bringLevel') })
  fireEvent.change(level, { target: { value: '21' } })
  fireEvent.submit(level)
  await settle()
}

/** The Build tab without a build, or the screen that brings one: only one is there at a time. */
function App(): React.JSX.Element {
  const isHere = useShellPlace(({ bringing }) => bringing)
  return isHere ? (
    <BringPlace hasAi={false} />
  ) : (
    <>
      <BringWaiting />
      <BringLink />
    </>
  )
}

/** Each moment of the screen, reached as the person does, and what shows that it is there. */
const MOMENTS: Record<string, { reach: () => Promise<void>; isThere: () => void }> = {
  'the link pasted and not sent': {
    reach: async () => void type(GUIDE),
    isThere: () => expect(field().value).toBe(GUIDE)
  },
  'the guide open': {
    reach: () => send(GUIDE),
    isThere: () => {
      expect(useBring.getState()).toMatchObject({ wait: 'guide', guide: GUIDE, page: GUIDE })
      expect(screen.getByText(t('bringMaxroll'))).toBeTruthy()
    }
  },
  'the phases arriving': {
    reach: async () => {
      await send(GUIDE)
      await arrive(ONE, TWO)
    },
    isThere: () => {
      expect(screen.getByText('Fase one')).toBeTruthy()
      expect(screen.getByText('Fase two')).toBeTruthy()
      expect(screen.getByRole('button', { name: t('partsUse', { n: 2 }) })).toBeTruthy()
    }
  },
  'the order, with a level changed by hand': {
    reach: async () => {
      await send(GUIDE)
      await arrive(ONE, TWO)
      await press(t('partsUse', { n: 2 }))
      const level = screen.getByLabelText(t('partsLevelOf', { name: 'Fase two' }))
      fireEvent.change(level, { target: { value: '42' } })
    },
    isThere: () => {
      const level = screen.getByLabelText(t('partsLevelOf', { name: 'Fase two' }))
      expect((level as HTMLInputElement).value).toBe('42')
      expect(screen.getByRole('button', { name: t('partsOrderYes') })).toBeTruthy()
    }
  },
  'the choice between two guides': {
    reach: async () => {
      await arrive(ONE, APART)
      await press(t('partsUse', { n: 2 }))
    },
    isThere: () => {
      expect(screen.getByText(t('partsGuides', { n: 2 }))).toBeTruthy()
      expect(screen.getByRole('button', { name: /Fase apart/ })).toBeTruthy()
    }
  },
  'the choice between the builds of a page': {
    reach: async () => act(() => bringFiles([new File([PAGE], 'guia.html')])),
    isThere: () => {
      expect(screen.getByText(t('bringPageMany', { n: 2 }))).toBeTruthy()
      expect(screen.getByRole('button', { name: 'Fim' })).toBeTruthy()
    }
  },
  'the level asked': {
    reach: () => send('https://pobb.in/AbCd12'),
    isThere: () => expect(screen.getByRole('textbox', { name: t('bringLevel') })).toBeTruthy()
  }
}

const leaveByTab = (): void =>
  act(() => useShellPlace.setState({ tab: 'playing', chatting: false, bringing: false }))
const back = async (): Promise<void> => {
  act(startBring)
  await settle()
}
async function reopenApp(): Promise<void> {
  stop()
  cleanup()
  useBring.setState({ ...EMPTY, written: null })
  useShellPlace.setState({ tab: 'build', bringing: false })
  stop = watchTalk()
  render(<App />)
  await settle()
}
const LEAVE: Record<string, () => Promise<void> | void> = {
  'by another tab': leaveByTab,
  'by the Build tab': () => act(() => openTab('build')),
  'by See the build, in the settings': () =>
    act(() => {
      openSettings('character')
      openTab('build')
    }),
  'to the conversation': () => act(() => useShellPlace.setState({ chatting: true })),
  'by closing the app on this screen': reopenApp,
  'by closing the app on another tab': async () => {
    leaveByTab()
    await reopenApp()
  }
}

function has(build: Poe2Build | null): void {
  updatePreferences({ character: build ? 'build' : 'none' })
  useBuild.setState({ build, loaded: true })
  useKeptBuilds.setState({
    kept: build
      ? [keptBuild('own', { current: true, broughtAt: OWN.source.importedAt, guide: '' })]
      : []
  })
}

beforeEach(async () => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  brought = []
  window.api = {
    poe2Build: {
      joinParts,
      importBrought: async () => ({ ok: true, build: NEW }),
      importLink: async (link: string) =>
        link.includes('pobb.in')
          ? { ok: true, build: NEW }
          : { ok: false, error: { code: 'link-not-accepted' } },
      keepStage: async () => {},
      partsOf: async () => [
        { ...facts('kept-1'), level: 1, by: 'name', used: true },
        { ...facts('kept-2'), level: 30, by: 'name', used: true }
      ],
      listBrought: async () => brought,
      onBrought: (callback: typeof tell) => {
        tell = callback
        return () => {}
      }
    },
    fs: { writeFile: async () => {} },
    app: {}
  } as never
  useBring.setState({ ...EMPTY, written: null, asking: null })
  useShellPlace.setState({ tab: 'build', view: 'tabs', bringing: false, chatting: false })
  useLive.setState({ byHand: {}, game: null })
  useBuild.setState({ told: null, selection: null, reading: false, error: null })
  updatePreferences({ language: 'pt', setupDone: true, nickname: '' })
  watchBrought()
  stop = watchTalk()
  await settle()
})
afterEach(() => stop())

const cases = Object.keys(MOMENTS).flatMap((moment) =>
  Object.keys(LEAVE).flatMap((way) =>
    [null, OWN].map((own) => [moment, way, own ? 'with a build' : 'without a build', own] as const)
  )
)
it.each(cases)('keeps %s, left %s, %s', async (moment, way, _, own) => {
  has(own)
  const { reach, isThere } = MOMENTS[moment]!
  render(<App />)
  await back()
  await reach()
  isThere()
  await LEAVE[way]!()
  expect(useShellPlace.getState().bringing).toBe(false)
  if (moment.startsWith('the link')) {
    // The Build tab has the same field, with the same words in it.
    isThere()
  } else {
    expect(screen.getByRole('button', { name: t('next') })).toBeTruthy()
  }
  await back()
  isThere()
})

it.each(Object.keys(LEAVE))('is over once the level was said, left %s', async (way) => {
  has(null)
  render(<App />)
  await back()
  await send('https://pobb.in/AbCd12')
  await say21()
  await LEAVE[way]!()
  expect(screen.queryByRole('button', { name: t('next') })).toBeNull()
  expect(useLive.getState().byHand[NEW.source.importedAt]?.level).toBe(21)
  await back()
  expect(useBring.getState().wait).toBe('link')
  expect(field().value).toBe('')
})

const WITH_PHASES = ['the phases arriving', 'the order, with a level changed by hand']
it.each(Object.keys(MOMENTS))('takes a new link in the Build tab, over %s', async (moment) => {
  has(null)
  render(<App />)
  await back()
  await MOMENTS[moment]!.reach()
  act(() => openTab('build'))
  await send(OTHER)
  expect(useShellPlace.getState().bringing).toBe(true)
  expect(useBring.getState()).toMatchObject({ wait: 'guide', guide: OTHER, page: OTHER })
  if (WITH_PHASES.includes(moment)) {
    expect(screen.getByText('Fase one')).toBeTruthy()
    await press(t('partsUse', { n: 2 }))
    const { draft } = useBring.getState()
    const sent = joinParts.mock.lastCall?.[0] as { parts: typeof draft } | undefined
    const two = (sent?.parts ?? draft).find(({ id }) => id === 'two')
    // The level they gave by hand is still theirs.
    expect(two?.level === 42).toBe(moment.startsWith('the order'))
  }
})

it('goes on from the button of the Build tab', async () => {
  has(null)
  render(<App />)
  await back()
  await MOMENTS['the phases arriving']!.reach()
  act(() => openTab('build'))
  expect(screen.getByText(t('partsArrived', { n: 2 }))).toBeTruthy()
  await press(t('next'))
  MOMENTS['the phases arriving']!.isThere()
})

it.each([
  ['a link in the conversation', async () => bringWritten('https://youtu.be/abc')],
  ['a refused file', () => bringFiles([new File(['x'], 'foto.build'), new File([''], 'a.png')])]
])('loses no phase to %s', async (_, come) => {
  window.api.poe2Build.keepFiles = async () => ({ ids: [], refused: 1 })
  has(null)
  render(<App />)
  await back()
  await MOMENTS['the phases arriving']!.reach()
  leaveByTab()
  await act(async () => void (await come()))
  await settle()
  expect(
    useBring
      .getState()
      .tray.map(({ id }) => id)
      .toSorted()
  ).toEqual(['one', 'two'])
  MOMENTS['the phases arriving']!.isThere()
})

it('comes back to the phases that came after changing those of the build in use', async () => {
  has(OWN)
  render(<App />)
  await back()
  await MOMENTS['the phases arriving']!.reach()
  leaveByTab()
  await act(editParts)
  expect(screen.getByLabelText(t('partsLevelOf', { name: 'Fase kept-2' }))).toBeTruthy()
  // Pressed again after leaving, the list is as they left it.
  act(() => outOfDraft('kept-1'))
  leaveByTab()
  await act(editParts)
  expect(useBring.getState().draft.map(({ id }) => id)).toEqual(['kept-2'])
  await reopenApp()
  await back()
  expect(useBring.getState().draft.map(({ id }) => id)).toEqual(['kept-2'])
  await press(t('partsLeave'))
  expect(useShellPlace.getState().bringing).toBe(false)
  await back()
  MOMENTS['the phases arriving']!.isThere()
})

it('goes back to the phases already brought for the build in use', async () => {
  has(OWN)
  useKeptBuilds.setState(({ kept }) => ({
    kept: kept.map((one) => ({ ...one, className: 'Monk', guide: GUIDE.replace('https://', '') }))
  }))
  render(<App />)
  act(moreParts)
  await arrive(TWO)
  leaveByTab()
  act(moreParts)
  expect(useBring.getState()).toMatchObject({ into: 'own', guide: GUIDE })
  expect(screen.getByText('Fase two')).toBeTruthy()
})

it('asks the level of the build it is of, and no more once the game tells it', async () => {
  has(null)
  render(<App />)
  await back()
  await send('https://pobb.in/AbCd12')
  leaveByTab()
  act(() => useBuild.setState({ build: OWN }))
  expect(isWaiting(useBring.getState())).toBe(false)
  act(() => useBuild.setState({ build: NEW }))
  expect(screen.getByText(t('bringLevel'))).toBeTruthy()
  act(() => useLive.setState({ game: { level: 30 } as never }))
  expect(screen.queryByText(t('bringLevel'))).toBeNull()
})

it('asks the level again when another guide is given up', async () => {
  has(null)
  render(<App />)
  await back()
  await send('https://pobb.in/AbCd12')
  await send(GUIDE)
  await press(t('bringKeep'))
  MOMENTS['the level asked']!.isThere()
  await send(GUIDE)
  await arrive(ONE, TWO)
  await press(t('partsUse', { n: 2 }))
  await press(t('partsLeave'))
  MOMENTS['the level asked']!.isThere()
})

it('joins two builds once, also when it was left and pressed again', async () => {
  has(OWN)
  const two = [keptBuild('own', { current: true }), keptBuild('b')]
  useKeptBuilds.setState({ kept: two })
  // Both begin at the same level: the person says which one.
  window.api.poe2Build.partsOf = async (id) => [{ ...facts(id), level: 1, by: 'name', used: true }]
  render(<App />)
  await act(() => joinKept(two))
  const { wait } = useBring.getState()
  expect(['order', 'either']).toContain(wait)
  leaveByTab()
  await act(() => joinKept(two))
  expect(useBring.getState()).toMatchObject({ wait, into: 'own', behind: null })
})

it.each([
  ['the level said by the game', () => useLive.setState({ game: { level: 30 } as never })],
  ['another build put in use', () => useBuild.setState({ build: NEW })]
])('comes back to the phases behind a level left unsaid, after %s', async (_, happen) => {
  has(OWN)
  render(<App />)
  await back()
  await MOMENTS['the order, with a level changed by hand']!.reach()
  leaveByTab()
  await act(editParts)
  joinParts.mockResolvedValueOnce({ ok: true, build: OWN })
  await press(t('partsOrderYes'))
  MOMENTS['the level asked']!.isThere()
  leaveByTab()
  act(happen)
  expect(screen.getByRole('button', { name: t('next') })).toBeTruthy()
  await reopenApp()
  await back()
  MOMENTS['the order, with a level changed by hand']!.isThere()
})

type Read = { ok: true; build: Poe2Build } | { ok: false; error: { code: string } }
/** A link that is read only when the test says so. */
function slowly(): (link: string, answer: Read) => Promise<void> {
  const waiting = new Map<string, (answer: Read) => void>()
  window.api.poe2Build.importLink = ((link: string) =>
    new Promise((done) => waiting.set(link, done))) as never
  return async (link, answer) => {
    expect([...waiting.keys()]).toContain(link)
    waiting.get(link)!(answer)
    await settle()
  }
}
const FIRST = 'https://pobb.in/Um11'
const SECOND = 'https://pobb.in/Dois22'
const BROKEN: Read = { ok: false, error: { code: 'site-unreachable' } }

const own = [
  ['without a build', null],
  ['with a build', OWN]
] as const
it.each(own)('says why a link failed after they left, %s', async (_, build) => {
  const ends = slowly()
  has(build)
  render(<App />)
  await back()
  await send(FIRST)
  leaveByTab()
  expect(screen.getAllByText(t('readingBuild'))).toHaveLength(1)
  await ends(FIRST, BROKEN)
  expect(useShellPlace.getState().bringing).toBe(false)
  expect(screen.getByText(t(BUILD_ERRORS['site-unreachable']))).toBeTruthy()
  await reopenApp()
  await back()
  expect(screen.getByText(t(BUILD_ERRORS['site-unreachable']))).toBeTruthy()
  expect(field().value).toBe(FIRST)
  // Once seen, it is over.
  leaveByTab()
  expect(screen.queryByRole('button', { name: t('next') })).toBeNull()
})

it.each(own)('asks the level of a link that was read after they left, %s', async (_, build) => {
  const ends = slowly()
  has(build)
  render(<App />)
  await back()
  await send(FIRST)
  leaveByTab()
  await ends(FIRST, { ok: true, build: NEW })
  await back()
  MOMENTS['the level asked']!.isThere()
})

it('has nothing left to say when the level was known and the link was read', async () => {
  const ends = slowly()
  has(null)
  useLive.setState({ game: { level: 30 } as never })
  render(<App />)
  await back()
  await send(FIRST)
  leaveByTab()
  await ends(FIRST, { ok: true, build: NEW })
  expect(screen.queryByRole('button', { name: t('next') })).toBeNull()
  expect(field().value).toBe('')
})

it('reads a second link after the first, and says what happened to each', async () => {
  const ends = slowly()
  has(null)
  render(<App />)
  act(() => {
    bringWritten(FIRST)
    bringWritten(SECOND)
    bringWritten(SECOND)
  })
  await settle()
  await ends(FIRST, BROKEN)
  await ends(SECOND, { ok: true, build: NEW })
  expect(screen.getByText(t(BUILD_ERRORS['site-unreachable']))).toBeTruthy()
  MOMENTS['the level asked']!.isThere()
  expect(useBring.getState().lines.filter(({ who }) => who === 'build')).toHaveLength(1)
})

it('changes the phases of a build only after the link being read had its answer', async () => {
  const ends = slowly()
  has(OWN)
  render(<App />)
  await back()
  await send(FIRST)
  leaveByTab()
  act(() => void editParts())
  await ends(FIRST, BROKEN)
  expect(useBring.getState()).toMatchObject({ wait: 'order', into: 'own' })
  await press(t('partsLeave'))
  await back()
  expect(screen.getByText(t(BUILD_ERRORS['site-unreachable']))).toBeTruthy()
})

it('keeps only the link of what is in the field', async () => {
  has(null)
  render(<App />)
  await back()
  type(`meu nome Fulano ${GUIDE}, de novo`)
  expect(JSON.stringify({ ...localStorage })).not.toMatch(/Fulano|de novo/)
  await reopenApp()
  expect(field().value).toBe(GUIDE)
})

it.each([
  ['off the screen', false],
  ['on the screen', true]
])('ends the list of a build that was erased, %s', async (_, isHere) => {
  has(OWN)
  render(<App />)
  await back()
  await MOMENTS['the phases arriving']!.reach()
  leaveByTab()
  await act(editParts)
  if (!isHere) {
    leaveByTab()
  }
  act(() => useKeptBuilds.setState({ kept: [] }))
  await back()
  // What came before it is not of that build, and stays.
  MOMENTS['the phases arriving']!.isThere()
  expect(useBring.getState()).toMatchObject({ into: null, draft: [], behind: null })
})

it('takes out of the list only the phases of the build that was erased', async () => {
  has(OWN)
  const two = [keptBuild('own', { current: true }), keptBuild('b')]
  useKeptBuilds.setState({ kept: two })
  window.api.poe2Build.partsOf = async (id) => [{ ...facts(id), level: 1, by: 'name', used: true }]
  render(<App />)
  await act(() => joinKept(two))
  act(() => useKeptBuilds.setState({ kept: two.slice(0, 1) }))
  expect(useBring.getState()).toMatchObject({ wait: 'order', into: 'own', drop: [] })
  expect(useBring.getState().draft.map(({ id }) => id)).toEqual(['own'])
})

/** Every value of what is kept, in turn, with each wrong kind. */
function* wrongOnes(value: unknown): Generator<unknown> {
  yield* [null, 7, 'x', true, [], {}, [null], { x: null }]
  if (typeof value === 'object' && value !== null) {
    for (const [key, one] of Object.entries(value)) {
      for (const wrong of wrongOnes(one)) {
        yield Array.isArray(value) ? value.with(Number(key), wrong) : { ...value, [key]: wrong }
      }
    }
  }
}
it('never breaks a screen with a value of the wrong kind in the storage', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  has(OWN)
  render(<App />)
  await back()
  await MOMENTS['the order, with a level changed by hand']!.reach()
  leaveByTab()
  await act(editParts)
  const kept: unknown = JSON.parse(localStorage.getItem('poe2.bring.v1')!)
  stop()
  let n = 0
  for (const wrong of wrongOnes(kept)) {
    n += 1
    cleanup()
    localStorage.setItem('poe2.bring.v1', JSON.stringify(wrong))
    useBring.setState({ ...EMPTY, written: null })
    useShellPlace.setState({ bringing: false })
    const unwatch = watchTalk()
    // One turn of the clock is enough: nothing here waits for anything outside.
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))))
    render(<App />)
    act(startBring)
    expect(field(), JSON.stringify(wrong)).toBeTruthy()
    unwatch()
  }
  expect(n).toBeGreaterThan(300)
  vi.restoreAllMocks()
}, 60_000)

it('keeps no name of a file in the storage, and forgets files that are gone', async () => {
  has(null)
  render(<App />)
  await back()
  await MOMENTS['the order, with a level changed by hand']!.reach()
  await act(() => bringFiles([new File(['x'], 'Nome da pessoa.build')]))
  expect(JSON.stringify({ ...localStorage })).not.toMatch(/Nome da pessoa|Fase two/)
  brought = [ONE]
  await reopenApp()
  await back()
  expect(screen.queryByText('Fase two')).toBeNull()
  expect(useBring.getState().tray.concat(useBring.getState().draft as never)).not.toHaveLength(0)
})

it('opens without what it cannot read', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  stop()
  localStorage.setItem('poe2.bring.v1', '{"talk":{"open":true}}')
  has(null)
  await reopenApp()
  expect(useBring.getState().open).toBe(false)
  expect(error).toHaveBeenCalled()
  error.mockRestore()
})
