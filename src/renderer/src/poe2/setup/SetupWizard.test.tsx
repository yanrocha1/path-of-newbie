// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useBring } from '../bring/bring-state'
import { closeBring } from '../bring/bring-store'
import { textsIn } from '../i18n/texts'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { pretendThings } from '../ready-to-play/pretend-things.test-support'
import { SetupWizard } from './SetupWizard'

const program = vi.hoisted(() => ({ start: vi.fn(async () => {}), cancel: vi.fn() }))
vi.mock('../ai/use-program-download', () => ({
  useProgramDownload: () => ({
    ...program,
    download: { kind: 'idle', problem: null },
    usesOwnCopy: false
  })
}))
const has = vi.hoisted(() => ({ ai: false }))
vi.mock('../chat/use-account', () => ({
  useOnline: () => true,
  checkInstalled: vi.fn(async () => true),
  useNoticedProgress: () => {},
  useAccount: () => ({
    notice: has.ai ? 'none' : 'notInstalled',
    installed: has.ai,
    signedIn: has.ai,
    cancel: vi.fn()
  })
}))
vi.mock('../live/LiveConsent', () => ({ useLiveConsent: () => () => {} }))
vi.mock('./LanguageStep', () => ({ LanguageStep: () => null }))

const { t } = textsIn('pt')
const press = (name: string): void => act(() => screen.getByRole('button', { name }).click())
const turnOnAndGoOn = (): Promise<void> => act(async () => press(t('readyGo')))
const toTheAi = (): void => {
  press(t('next'))
  press(t('next'))
  press(t('next'))
}

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  has.ai = false
  pretendThings()
  closeBring()
  updatePreferences({
    language: 'pt',
    character: 'none',
    setupDone: false,
    asksName: true,
    aiLater: false,
    nickname: ''
  })
})

it('lets who wants no AI in, without downloading one', async () => {
  const onDone = vi.fn()
  render(<SetupWizard only={null} onDone={onDone} />)
  toTheAi()
  press(t('goWithoutAi'))
  // The build does not need one.
  expect(screen.getByRole('heading', { name: t('setupCharacter') })).toBeTruthy()
  press(t('skip'))
  expect(screen.getByRole('heading', { name: t('setupPlay') })).toBeTruthy()
  expect(screen.queryByRole('radiogroup')).toBeNull()
  await turnOnAndGoOn()
  expect(screen.getByRole('heading', { name: t('setupReady') })).toBeTruthy()
  expect(screen.getByText(t('readyWithoutAi'))).toBeTruthy()
  press(t('start'))
  expect(onDone).toHaveBeenCalled()
  // The chat reads it, so that it asks for an AI and not for the connector of one nobody picked.
  expect(usePoe2Preferences.getState()).toMatchObject({ setupDone: true, aiLater: true })
  expect(program.start).not.toHaveBeenCalled()
})

it('goes on one screen with a double click, and not two', () => {
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  const double = (): void => {
    fireEvent.click(screen.getByRole('button', { name: t('next') }), { detail: 1 })
    fireEvent.click(screen.getByRole('button', { name: t('next') }), { detail: 2 })
  }
  double()
  expect(screen.getByRole('heading', { name: t('setupLanguage') })).toBeTruthy()
  double()
  expect(screen.getByRole('heading', { name: t('setupSpoilers') })).toBeTruthy()
})

it('says that the character is the example, not the person’s', async () => {
  updatePreferences({ character: 'example' })
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  toTheAi()
  press(t('goWithoutAi'))
  press(t('next'))
  await turnOnAndGoOn()
  expect(screen.getByText(t('readyExample'))).toBeTruthy()
})

it('still gets the one the person chooses after thinking better of it', () => {
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  toTheAi()
  press(t('goWithoutAi'))
  press(t('back'))
  expect(screen.getByRole('heading', { name: t('setupAi') })).toBeTruthy()
  press(t('next'))
  expect(program.start).toHaveBeenCalledTimes(1)
  expect(usePoe2Preferences.getState()).toMatchObject({ ai: 'opencode', aiLater: false })
})

it('offers first the AI that needs no account, and promises nothing of the free ChatGPT', () => {
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  toTheAi()
  const cards = screen.getAllByRole('radio').map((card) => card.closest('label') ?? card)
  expect(cards[0]?.textContent).toContain(t('needsOpencode'))
  expect(cards[1]?.textContent).toContain(t('needsChatgpt'))
})

it('asks the name first, and keeps it in the profile', () => {
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  expect(screen.getByRole('heading', { name: t('setupName') })).toBeTruthy()
  const field = screen.getByRole('textbox', { name: t('nickname') })
  fireEvent.change(field, { target: { value: 'Brasa' } })
  fireEvent.submit(field)
  expect(screen.getByRole('heading', { name: t('setupLanguage') })).toBeTruthy()
  expect(usePoe2Preferences.getState().nickname).toBe('Brasa')
})

it('asks nothing new of who began before', () => {
  updatePreferences({ asksName: false })
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  expect(screen.getByRole('heading', { name: t('setupLanguage') })).toBeTruthy()
  expect(screen.queryByRole('button', { name: t('back') })).toBeNull()
})

it('ends in the talk about the build, and leaves for the conversation once the AI is asked', async () => {
  has.ai = true
  const onDone = vi.fn()
  updatePreferences({ nickname: 'Brasa' })
  render(<SetupWizard only={null} onDone={onDone} />)
  toTheAi()
  press(t('next'))
  expect(screen.getByText(t('bringAskNamed', { name: 'Brasa' }))).toBeTruthy()
  act(() => useBring.setState({ wait: 'next' }))
  press(t('bringPresent'))
  // What helps while playing is still shown first.
  expect(onDone).not.toHaveBeenCalled()
  await turnOnAndGoOn()
  expect(onDone).toHaveBeenCalled()
  expect(useBring.getState()).toMatchObject({ open: false, asking: t('bringQuestion') })
})

it('does not offer to go without what is already there', () => {
  has.ai = true
  render(<SetupWizard only={null} onDone={vi.fn()} />)
  toTheAi()
  expect(screen.queryByRole('button', { name: t('goWithoutAi') })).toBeNull()
})
