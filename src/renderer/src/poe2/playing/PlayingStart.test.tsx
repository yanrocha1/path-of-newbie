// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import tree from '../../../../../resources/poe2-trees/0_4.json'
import { savedSelection, saidLevel } from '../../../../shared/poe2/build/build-view'
import { LIVE_OFF, type LiveState, type Poe2LiveCharacter } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { MiniPlaying } from '../glance/MiniPlaying'
import { textsIn } from '../i18n/texts'
import { useLive as useLog } from '../live/live-store'
import { liveWords } from '../live/live-words'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive } from './live-character'
import { PlayingNext } from './PlayingNext'
import { PlayingProgress } from './PlayingProgress'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { usePlaying } from './use-playing'
import { usePointAhead } from './use-point-ahead'

vi.mock('../tree/use-tree-data', () => ({ useTreeData: () => tree }))

const { trees, items, skills } = PRETEND_BUILD.sets
/** What most guides give: one finished tree, at the level it is finished. */
const FROM_A_GUIDE = {
  ...PRETEND_BUILD,
  character: { ...PRETEND_BUILD.character, level: 92 },
  sets: {
    ...PRETEND_BUILD.sets,
    activeTreeIndex: 1,
    activeItemSetId: items.at(-1)!.id,
    activeSkillSetId: skills.at(-1)!.id,
    trees: [{ ...trees.at(-1)!, index: 1 }],
    items: items.slice(-1),
    skills: skills.slice(-1)
  }
}
/** The same, in a file nobody gave a level. */
const NO_LEVEL = { ...FROM_A_GUIDE, character: { ...FROM_A_GUIDE.character, level: 1 } }
const bring = (build: typeof FROM_A_GUIDE): void =>
  useBuild.setState({ build, selection: savedSelection(build), loaded: true })
const texts = textsIn('pt')
const { t } = texts

function Panel(): React.JSX.Element | null {
  const { view, act: press } = usePlaying()
  return view && <Shown view={view} press={press} />
}

function Shown(props: {
  view: NonNullable<ReturnType<typeof usePlaying>['view']>
  press: ReturnType<typeof usePlaying>['act']
}): React.JSX.Element {
  const part = { view: props.view, texts, act: props.press }
  const ahead = usePointAhead(part, undefined)
  return (
    <>
      <PlayingNext {...part} ahead={ahead} ascendancy={null} />
      <PlayingProgress {...part} />
      <MiniPlaying view={props.view} texts={texts} still={false} />
    </>
  )
}

const told = (change: Partial<Poe2LiveCharacter>): Poe2LiveCharacter => ({
  level: null,
  taken: null,
  source: 'game-log',
  at: null,
  ...change
})

beforeEach(() => {
  localStorage.clear()
  Object.assign(window, { api: { poe2Live: { correct: vi.fn(async () => {}) } } })
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  bring(FROM_A_GUIDE)
  useLive.setState({ game: null, byHand: {} })
  useLog.setState({ state: null })
})
afterEach(cleanup)

const saysItIsWhole = (): boolean =>
  screen.queryByText(t('playBuildWhole')) !== null || screen.queryByText(t('playAllTaken')) !== null

it('asks where the person is instead of calling the build of a guide complete', () => {
  render(<Panel />)
  expect(saysItIsWhole()).toBe(false)
  expect(screen.getByRole('heading', { name: t('playHowMany') })).toBeTruthy()
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: t('playHowMany') }).value).toBe('')
  act(() => screen.getByRole('button', { name: t('playJustStarting') }).click())
  expect(screen.queryByText(t('playHowMany'))).toBeNull()
  expect(screen.getByText(t('playNextPoint'), { selector: '.eyebrow' })).toBeTruthy()
})

it('goes on from the number the person types there', () => {
  render(<Panel />)
  const field = screen.getByRole('textbox', { name: t('playHowMany') })
  fireEvent.change(field, { target: { value: '20' } })
  fireEvent.blur(field)
  expect(screen.queryByText(t('playHowMany'))).toBeNull()
  expect(screen.getByText('20')).toBeTruthy()
  expect(saysItIsWhole()).toBe(false)
})

it('gives the first point at once when the file has no level, and says that nobody told it', () => {
  bring(NO_LEVEL)
  render(<Panel />)
  expect(saysItIsWhole()).toBe(false)
  expect(screen.getByText(t('playNextPoint'), { selector: '.eyebrow' })).toBeTruthy()
  expect(screen.getByText(t('notInformed'))).toBeTruthy()
})

it.each([FROM_A_GUIDE, NO_LEVEL])(
  'goes by the level the game tells, whatever the file says',
  (build) => {
    bring(build)
    useLive.setState({ game: told({ level: 5 }) })
    render(<Panel />)
    expect(saysItIsWhole()).toBe(false)
    expect(screen.queryByText(t('playHowMany'))).toBeNull()
    // Worked out from the level: the count says so, and what corrects it waits in the number.
    expect(document.querySelector('.pl-count > span')?.textContent).toBe(`4 ${t('playEstimated')}`)
    act(() => document.querySelector<HTMLElement>('.pl-number')!.click())
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('4')
    // How many they have is known only by the level, so there is no point to click on.
    act(() => screen.getAllByRole('button', { name: t('playTook') })[0]!.click())
    expect(window.api.poe2Live.correct).toHaveBeenCalledWith(5)
  }
)

it('keeps beside the count only how much is missing, and an old tree in the number', () => {
  const character = told({ level: 5, taken: [] })
  const log = (more: Partial<LiveState>): void =>
    useLog.setState({
      state: {
        ...LIVE_OFF,
        on: true,
        character,
        className: 'lich',
        characters: [{ id: 'a', className: 'lich', level: 5, points: 0 }],
        ...more
      }
    })
  useLive.setState({ game: character })
  log({})
  render(<Panel />)
  const beside = (): string => document.querySelector('.pl-progress')!.textContent!
  expect(beside()).toMatch(/^0 pontosfaltam? /)
  expect(beside()).not.toContain(t('liveOldTree'))
  const number = document.querySelector<HTMLElement>('.pl-number')!
  expect(number.title).toContain(t('liveOldTree'))
  act(() => number.click())
  expect(beside()).toContain(t('liveOldTree'))
  act(() => void fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' }))
  expect(beside()).not.toContain(t('liveOldTree'))
  // That the game is no longer followed is never put away.
  act(() => log({ trouble: 'silent' }))
  expect(beside()).toContain(t('liveSilent'))
})

it('still says that the build is complete to whoever has every point', () => {
  render(<Panel />)
  const field = screen.getByRole('textbox', { name: t('playHowMany') })
  fireEvent.change(field, { target: { value: '300' } })
  fireEvent.blur(field)
  expect(screen.getByRole('heading', { name: t('playBuildWhole') })).toBeTruthy()
})

it('takes no level from a file that was never given one', () => {
  expect(saidLevel(NO_LEVEL)).toBeNull()
  expect(saidLevel(FROM_A_GUIDE)).toBe(92)
  const bare = trees.map((one) => ({ ...one, nodes: one.nodes.slice(0, 1) }))
  const newborn = { ...NO_LEVEL, sets: { ...NO_LEVEL.sets, trees: bare } }
  expect(saidLevel(newborn)).toBe(1)
})

it('says once what to do while the app does not know who plays the build, and nothing else', () => {
  const said = { ...LIVE_OFF, on: true, saidBuild: 'lich' }
  useLog.setState({ state: said })
  render(<Panel />)
  expect(screen.getByRole('heading', { name: t('playWho') })).toBeTruthy()
  // Once in Playing, and once in the small window.
  expect(screen.getAllByText(t('liveNotSeenYet'))).toHaveLength(2)
  expect(document.querySelector('.mini-playing')?.textContent).toContain(t('liveNotSeenYet'))
  expect(screen.queryByText(t('playHowManyWhy'))).toBeNull()
  expect(screen.queryByRole('button', { name: t('playJustStarting') })).toBeNull()
  // Copying an item would not tell its level nor its points, so nobody is told to.
  expect(document.body.textContent).toContain('Os itens já são avaliados por esta build')
  for (const language of ['pt', 'en'] as const) {
    for (const key of ['liveNotSeenYet', 'liveNotSeenOther'] as const) {
      expect(textsIn(language).t(key)).not.toMatch(/copi|copy|Ctrl/i)
    }
  }
  // The Tree tab and the settings say the same.
  expect(liveWords(texts, said)).toBe(t('liveNotSeenYet'))
})
