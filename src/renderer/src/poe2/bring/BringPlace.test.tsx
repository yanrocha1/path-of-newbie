// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Poe2BroughtNews, Poe2Build } from '../../../../shared/poe2/build'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { addTab, patchTab, useBrowser } from '../browser/browser-store'
import { useBuild } from '../build/current-build'
import { keptBuild } from '../build/kept-build.test-support'
import { useKeptBuilds } from '../build/kept-builds'
import { textsIn } from '../i18n/texts'
import { useLive } from '../playing/live-character'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { BringPlace } from './BringPlace'
import { useBring } from './bring-state'
import { wentOutside } from './bring-guide'
import { bringFiles, closeBring, startBring, takeAsking, watchBrought } from './bring-store'

const opened = vi.hoisted(() => ({ outside: vi.fn() }))
vi.mock('../browser/GuideBeside', () => ({
  GuideBeside: (props: {
    address: string | null
    onNoButton: () => void
    children: React.ReactNode
  }) => (
    <>
      {props.children}
      {props.address ? (
        <button type="button" onClick={props.onNoButton}>
          Não achei o botão
        </button>
      ) : null}
    </>
  )
}))
vi.mock('../screens/open-outside', () => ({ openOutside: opened.outside }))
vi.mock('../live/LiveConsent', () => ({ useLiveConsent: () => () => {} }))

const GEM = { name: 'Spark', level: 1, quality: 0, enabled: true, isSupport: false }
const NONE = { points: 0, gems: 0, items: 0 }
const BUILD = {
  source: {
    kind: 'planner',
    importedAt: '2026-12-24T00:00:00.000Z',
    fileName: 'Minha_Lich.build',
    plan: { points: [], notes: [], starts: [], unknown: { ...NONE, points: 2 }, leftOut: NONE }
  },
  character: { className: 'Witch', ascendancy: 'Lich', level: 1 },
  sets: {
    items: [{ id: '1', title: '', slots: {}, items: [] }],
    activeItemSetId: '1',
    skills: [
      {
        id: '1',
        title: '',
        groups: [{ index: 1, enabled: true, activeGems: [GEM], supportGems: [], gems: [GEM] }]
      }
    ],
    activeSkillSetId: '1',
    trees: [
      {
        index: 1,
        title: '',
        treeVersion: '0_5',
        nodes: [1, 2, 3],
        weaponSet1Nodes: [],
        weaponSet2Nodes: [],
        masteryEffects: {},
        sockets: {}
      }
    ],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { stats: {} },
  notes: { text: '' }
} as unknown as Poe2Build
const OK = { ok: true, build: BUILD }
const refused = (code: string): object => ({ ok: false, error: { code } })

const api = {
  importLink: vi.fn(async (_link: string): Promise<object> => refused('link-not-accepted')),
  importCode: vi.fn(async (_code: string): Promise<object> => OK),
  importDropped: vi.fn(async (): Promise<object> => OK),
  importBrought: vi.fn(async (_id: string): Promise<object> => OK),
  listBrought: vi.fn(async (): Promise<object[]> => []),
  onBrought: vi.fn()
}
const setOn = vi.fn(async (on: boolean) => ({ on, broken: false, card: null }))
let tell: (news: Poe2BroughtNews) => void = () => {}
const { t } = textsIn('pt')
const settle = (): Promise<void> =>
  act(async () => void (await new Promise((r) => setTimeout(r, 5))))
const write = async (text: string): Promise<void> => {
  const isLevel =
    /^(?:nível )?-?\d+$|^doze$|^acho/.test(text) && useBring.getState().wait === 'level'
  const field = screen.getByRole('textbox', { name: t(isLevel ? 'bringLevel' : 'bringField') })
  fireEvent.change(field, { target: { value: text } })
  fireEvent.submit(field)
  await settle()
}
const press = async (name: string): Promise<void> => {
  act(() => screen.getByRole('button', { name }).click())
  await settle()
}
const came = (id: string, at = Date.now()): object => ({
  id,
  at,
  site: 'guia.com',
  name: `Versão ${id}`,
  className: 'Witch',
  ascendancy: 'Lich',
  points: 3,
  gems: 1,
  file: '',
  guide: 'maxroll.gg/poe2/build-guides/minha-build',
  fileLevel: null,
  nameLevel: null,
  lastLevel: null
})

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  window.api = {
    poe2Build: {
      ...api,
      onBrought: (callback: typeof tell) => {
        tell = callback
        return () => {}
      }
    },
    poe2CopiedItem: { get: async () => ({ on: false, broken: false, card: null }), setOn },
    fs: { writeFile: async () => {} },
    app: {}
  } as never
  closeBring()
  takeAsking()
  useCopiedItem.setState({ state: null })
  useLive.setState({ byHand: {}, game: null })
  useBuild.setState({ build: null, told: null, selection: null, reading: false, error: null })
  useKeptBuilds.setState({ kept: [] })
  updatePreferences({ language: 'pt', setupDone: true, character: 'none', nickname: '' })
  watchBrought()
})

it('goes from the link of an open site to the next step, without the AI', async () => {
  api.importLink.mockResolvedValueOnce(OK)
  updatePreferences({ setupDone: false })
  startBring()
  render(<BringPlace hasAi={false} />)
  await write('quero esta: pobb.in/AbCd12')
  expect(api.importLink).toHaveBeenCalledWith('https://pobb.in/AbCd12')
  expect(screen.getByText('Minha Lich')).toBeTruthy()
  expect(screen.getByText(t('bringFactPoints', { n: 3 }))).toBeTruthy()
  expect(screen.getByText(t('bringFactGem'))).toBeTruthy()
  // What the file does not have is said, never made up.
  expect(screen.getByText(t('bringNoItems'))).toBeTruthy()
  // Once in the app, the empty place of the build says it, and only there.
  act(() => updatePreferences({ setupDone: true }))
  expect(screen.queryByText(t('bringNoItems'))).toBeNull()
  await write('acho que 200')
  expect(screen.getByText(t('bringLevelOdd'))).toBeTruthy()
  await write('estou no 23')
  expect(useLive.getState().byHand[BUILD.source.importedAt]?.level).toBe(23)
  // Nothing says to copy an item while that is off.
  expect(screen.queryByText(t('bringNextCopy'))).toBeNull()
  act(() => useCopiedItem.setState({ state: { on: true, broken: false, card: null } }))
  expect(screen.getByText(t('bringNextCopy'))).toBeTruthy()
  expect(screen.queryByRole('button', { name: t('bringPresent') })).toBeNull()
})

it('opens a guide as a visit of the person and waits for the file of its button', async () => {
  startBring()
  render(<BringPlace hasAi />)
  await write('https://maxroll.gg/poe2/build-guides/minha-build')
  expect(useBring.getState().guide).toBe('https://maxroll.gg/poe2/build-guides/minha-build')
  expect(screen.getByText(t('bringMaxroll'))).toBeTruthy()
  // What came another day is not of this guide.
  api.listBrought.mockResolvedValue([came('a'), came('velha', 1)])
  act(() => tell({ id: 'a' }))
  await settle()
  // The guide may have other phases: it waits for the person to say that was all.
  expect(api.importBrought).not.toHaveBeenCalled()
  expect(screen.getByText('Versão a')).toBeTruthy()
  expect(screen.queryByText('Versão velha')).toBeNull()
  await press(t('partsUseOne'))
  expect(api.importBrought).toHaveBeenCalledExactlyOnceWith('a', false)
  // How to bring it was read: it leaves room for the build.
  expect(screen.queryByText(t('bringMaxroll'))).toBeNull()
  await press(t('bringNotStarted'))
  expect(useLive.getState().byHand[BUILD.source.importedAt]?.level).toBe(1)
})

it('sends one message to the AI, and only when pressed', async () => {
  const onAsked = vi.fn()
  api.importLink.mockResolvedValueOnce(OK)
  startBring()
  render(<BringPlace hasAi onAsked={onAsked} />)
  await write('https://pobb.in/AbCd12')
  await write('12')
  expect(useBring.getState().asking).toBeNull()
  await press(t('bringPresent'))
  expect(onAsked).toHaveBeenCalledTimes(1)
  expect(takeAsking()).toBe(`${t('bringQuestion')} ${t('bringQuestionLevel', { n: 12 })}`)
  expect(takeAsking()).toBeNull()
  expect(useBring.getState().open).toBe(false)
})

it('never puts a build that came by itself in the place of the one in use', async () => {
  updatePreferences({ character: 'build', build: 'x' })
  api.listBrought.mockResolvedValue([came('a')])
  tell({ id: 'a' })
  await settle()
  render(<BringPlace hasAi />)
  expect(api.importBrought).not.toHaveBeenCalled()
  expect(screen.getByText(t('partsYoursKept'))).toBeTruthy()
  await press(t('bringKeep'))
  expect(useBring.getState().open).toBe(false)
})

it('explains the way round where the app cannot take the build, and reads the saved page', async () => {
  startBring()
  render(<BringPlace hasAi={false} />)
  await write('https://guia.example/minha-build')
  expect(screen.getByText(t('bringOtherSite1'))).toBeTruthy()
  await press(t('bringOpenPage'))
  expect(opened.outside).toHaveBeenCalledWith('https://guia.example/minha-build')
  await act(() => bringFiles([new File(['<p>nada</p>'], 'guia.html')]))
  expect(screen.getByText(t('bringPageNone'))).toBeTruthy()
  const page = `<h2>Começo</h2>https://pobb.in/Aa1 <h2>Fim</h2>https://pobb.in/Bb2 `
  await act(() => bringFiles([new File([page], 'guia.html')]))
  expect(screen.getByText(t('bringPageMany', { n: 2 }))).toBeTruthy()
  api.importLink.mockResolvedValueOnce(OK)
  await press('Fim')
  expect(api.importLink).toHaveBeenLastCalledWith('https://pobb.in/Bb2')
})

it('never goes to the internet for a link in a saved page before the person presses it', async () => {
  startBring()
  render(<BringPlace hasAi={false} />)
  const page = (link: string, name: string): File =>
    new File([`<h2>Lich</h2>https://pobb.in/${link} `], name)
  await act(() => bringFiles([page('Aa1', 'um.html'), page('Bb2', 'dois.html')]))
  await settle()
  expect(api.importLink).not.toHaveBeenCalled()
  expect(screen.getByText(t('bringPagesFirst', { name: 'um.html' }))).toBeTruthy()
  api.importLink.mockResolvedValueOnce(OK)
  await press('Lich')
  expect(api.importLink).toHaveBeenCalledExactlyOnceWith('https://pobb.in/Aa1')
})

it('says what went wrong, and that no link was found', async () => {
  startBring()
  render(<BringPlace hasAi={false} />)
  await write('uma bruxa')
  expect(screen.getByText(t('bringOdd'))).toBeTruthy()
  api.importLink.mockResolvedValueOnce(refused('offline'))
  await write('https://pobb.in/AbCd12')
  expect(screen.getByText(t('buildOffline'))).toBeTruthy()
  act(() => tell({ error: 'too-large' }))
  await settle()
  expect(screen.getByText(t('buildTooLarge'))).toBeTruthy()
  expect(usePoe2Preferences.getState().character).toBe('none')
})

it('opens the guide beside the first run, and goes on when it has no button', async () => {
  updatePreferences({ setupDone: false })
  startBring()
  render(<BringPlace hasAi={false} />)
  await write('mobalytics.gg/poe-2/builds/minha')
  expect(useBring.getState().guide).toBe('https://mobalytics.gg/poe-2/builds/minha')
  expect(opened.outside).not.toHaveBeenCalled()
  // What came needs the room; the guide is one press away, for another version.
  api.listBrought.mockResolvedValue([came('a')])
  act(() => tell({ id: 'a' }))
  await settle()
  // The next phase is in the same page.
  expect(useBring.getState().guide).not.toBeNull()
  await press(t('partsUseOne'))
  expect(useBring.getState().guide).toBeNull()
  await press(t('bringReopen'))
  expect(useBring.getState().guide).toBe('https://mobalytics.gg/poe-2/builds/minha')
  expect(screen.queryByRole('button', { name: t('bringReopen') })).toBeNull()
  // It went to the person's own browser, where the app sees no download.
  act(() => wentOutside())
  expect(useBring.getState().guide).toBeNull()
  expect(screen.getByText(t('bringDrag'))).toBeTruthy()
  // Not every guide there has the button; the page saved by the person does instead.
  await press(t('bringNoButton'))
  expect(screen.getByText(t('bringWithoutButton'))).toBeTruthy()
  expect(screen.getByRole('button', { name: t('bringChoose') })).toBeTruthy()
})

it('puts another version of the build in use on the screens without asking, with a way back', async () => {
  const other = { ...BUILD, source: { ...BUILD.source, importedAt: '2026-12-25T00:00:00.000Z' } }
  const mine = keptBuild('mine', { current: true })
  updatePreferences({ character: 'build' })
  useBuild.setState({ build: BUILD })
  useKeptBuilds.setState({ kept: [mine] })
  api.importDropped.mockImplementationOnce(async () => {
    useKeptBuilds.setState({
      kept: [keptBuild('new', { current: true }), { ...mine, current: false }]
    })
    return { ok: true, build: other }
  })
  render(<BringPlace hasAi={false} />)
  await act(() => bringFiles([new File(['<x/>'], 'Minha_Lich.xml')]))
  await settle()
  expect(useBring.getState()).toMatchObject({ before: 'mine' })
  expect(screen.queryByRole('button', { name: t('placeUse') })).toBeNull()
  expect(screen.getByRole('button', { name: t('placeBack', { build: 'mine' }) })).toBeTruthy()
})

it('goes on from the build that is already there when the first run opens again', () => {
  updatePreferences({ setupDone: false, character: 'build' })
  useBuild.setState({ build: BUILD })
  startBring()
  expect(useBring.getState().lines[0]).toEqual({ who: 'build' })
  expect(useBring.getState().wait).toBe('level')
})

it('does not ask again, when the first run opens again, for the level it was told', async () => {
  updatePreferences({ setupDone: false, character: 'build' })
  useBuild.setState({ build: BUILD })
  startBring()
  render(<BringPlace hasAi={false} />)
  await write('21')
  act(closeBring)
  act(startBring)
  expect(useBring.getState().wait).toBe('next')
  expect(useLive.getState().byHand[BUILD.source.importedAt]?.level).toBe(21)
})

it('takes only a level of the game, and lets the person correct it', async () => {
  api.importLink.mockResolvedValueOnce(OK)
  startBring()
  render(<BringPlace hasAi={false} />)
  await write('https://pobb.in/AbCd12')
  for (const odd of ['0', '101', '-5', 'doze']) {
    await write(odd)
    expect(useBring.getState().wait).toBe('level')
  }
  await write('21')
  await write('nível 12')
  expect(useLive.getState().byHand[BUILD.source.importedAt]?.level).toBe(12)
})

it.each([
  'https://maxroll.gg/poe2/build-guides/minha-build',
  'https://mobalytics.gg/poe-2/builds/minha'
])('never goes round in circles when %s has no button', async (guide) => {
  startBring()
  render(<BringPlace hasAi={false} />)
  await write(guide)
  await press(t('bringNoButton'))
  // Another way, and not the same words and the same question again.
  expect(screen.getByText(t('bringOtherSite1'))).toBeTruthy()
  expect(screen.getByText(t('bringOtherSiteLink'))).toBeTruthy()
  expect(screen.queryByRole('button', { name: t('bringNoButton') })).toBeNull()
  expect(opened.outside).not.toHaveBeenCalled()
  // The page did not have it either: the button is not sent for again.
  await act(() => bringFiles([new File(['<p>nada</p>'], 'guia.html')]))
  expect(screen.getByText(t('bringNoButtonEnd'))).toBeTruthy()
  expect(screen.queryByText(t('bringPageNone'))).toBeNull()
  expect(screen.queryByRole('button', { name: t('bringNoButton') })).toBeNull()
  // The code of Path of Building is taken in the same field.
  await write('eNq'.padEnd(120, 'A'))
  expect(api.importCode).toHaveBeenCalledOnce()
  expect(screen.getByText('Minha Lich')).toBeTruthy()
})

it('never says the guide opened without internet, and opens it when tried again', async () => {
  updatePreferences({ setupDone: true })
  const offline = t('bringOffline', { site: 'Maxroll' })
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  startBring()
  render(<BringPlace hasAi={false} />)
  const link = 'https://maxroll.gg/poe2/build-guides/spark'
  await write(link)
  expect(screen.queryByText(offline)).not.toBeNull()
  expect(screen.queryByText(t('bringHere', { site: 'Maxroll' }))).toBeNull()

  // The PC says it has a network, and only the page finds out that it leads nowhere.
  online.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: t('tryPageAgain') }))
  expect(useBring.getState().guide).toBe(link)
  act(() => void addTab(link))
  act(() => patchTab(useBrowser.getState().active!, { trouble: 'offline', loading: false }))
  expect(screen.getByText(offline)).toBeTruthy()
  expect(useBring.getState().guide).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: t('tryPageAgain') }))
  expect(useBring.getState().guide).toBe(link)
  online.mockRestore()
})

it('says of a saved page with files that it has no phases, or that they could not be read', async () => {
  const saved = (inside: string): File =>
    new File(
      [
        `<link rel="canonical" href="https://maxroll.gg/poe2/build-guides/inventada">${inside}</body></html>`
      ],
      'guia.html'
    )
  const button = (name: string): string => `<button role="radio"><span>${name}</span></button>`
  startBring()
  render(<BringPlace hasAi={false} />)
  await act(() => bringFiles([saved('<p>uma build só</p>')]))
  expect(screen.getByText(t('bringPageNoPhases'))).toBeTruthy()
  await act(() => bringFiles([saved(button('Ato 4') + button(''))]))
  expect(screen.getByText(t('bringPageUnread'))).toBeTruthy()
  const cut = `<link rel="canonical" href="https://maxroll.gg/poe2/build-guides/inventada">${button('Ato 1-3')}${button('Ato 4')}<button role="ra`
  await act(() => bringFiles([new File([cut], 'guia.html')]))
  expect(screen.getByText(t('bringPageCut'))).toBeTruthy()
  expect(useBring.getState().listed).toEqual([])
  expect(useBring.getState().listed).toEqual([])
  await act(() => bringFiles([saved(button('Ato 4') + button('Mapas'))]))
  expect(useBring.getState().listed).toEqual(['Ato 4', 'Mapas'])
})
