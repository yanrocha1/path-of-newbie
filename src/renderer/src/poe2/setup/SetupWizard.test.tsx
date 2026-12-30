// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useBring } from '../bring/bring-state'
import { closeBring } from '../bring/bring-store'
import { textsIn } from '../i18n/texts'
import type { TextKey } from '../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { pretendThings } from '../ready-to-play/pretend-things.test-support'
import { DialogProvider } from '../shell/dialog'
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
vi.mock('../browser/GuideBeside', () => ({
  GuideBeside: ({ children }: { children: React.ReactNode }) => children
}))

const { t } = textsIn('pt')
const press = (name: string): void => act(() => screen.getByRole('button', { name }).click())
/** Over the screen of what goes over the internet, and of what helps while playing. */
const turnOnAndGoOn = async (): Promise<void> => {
  expect(heading('setupTold')).toBeTruthy()
  press(t('next'))
  await act(async () => press(t('readyGo')))
}
const pressCard = (name: string): void =>
  act(() => screen.getByRole('button', { name: new RegExp(name) }).click())
const heading = (key: TextKey, ai = ''): HTMLElement =>
  screen.getByRole('heading', { name: t(key, { ai }).replaceAll('*', '') })
const show = (): ReturnType<typeof vi.fn> => {
  const onDone = vi.fn()
  render(
    <DialogProvider>
      <SetupWizard only={null} onDone={onDone} />
    </DialogProvider>
  )
  return onDone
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
    nickname: '',
    agentName: ''
  })
})

it('lets who wants no AI in, without downloading one', async () => {
  const onDone = show()
  pressCard(t('notNow'))
  // The build does not need one.
  expect(heading('setupCharacter')).toBeTruthy()
  press(t('skip'))
  await turnOnAndGoOn()
  expect(heading('setupReady')).toBeTruthy()
  expect(screen.getByText(t('readyWithoutAi'))).toBeTruthy()
  press(t('start'))
  expect(onDone).toHaveBeenCalled()
  // The chat reads it, so that it asks for an AI and not for the connector of one nobody picked.
  expect(usePoe2Preferences.getState()).toMatchObject({ setupDone: true, aiLater: true })
  expect(program.start).not.toHaveBeenCalled()
})

it('says that the character is the example, not the person’s', async () => {
  updatePreferences({ character: 'example' })
  show()
  pressCard(t('notNow'))
  press(t('next'))
  await turnOnAndGoOn()
  expect(screen.getByText(t('readyExample'))).toBeTruthy()
})

it('still gets the one the person chooses after thinking better of it', () => {
  show()
  pressCard(t('notNow'))
  press(t('back'))
  expect(heading('setupWant')).toBeTruthy()
  pressCard(t('wantBot'))
  press(t('next'))
  expect(program.start).toHaveBeenCalledTimes(1)
  expect(usePoe2Preferences.getState()).toMatchObject({ ai: 'opencode', aiLater: false })
})

it('ends in the talk about the build, and leaves for the conversation once the AI is asked', async () => {
  has.ai = true
  const onDone = show()
  pressCard(t('wantBot'))
  press(t('next'))
  // The name starts empty and is only the person's to give.
  press(t('botCreate'))
  expect(heading('setupBot')).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toBe(t('botNameMissing'))
  const name = screen.getByRole('textbox', { name: t('botName') })
  fireEvent.change(name, { target: { value: 'Brasa' } })
  press(t('botCreate'))
  expect(usePoe2Preferences.getState().agentName).toBe('Brasa')
  expect(heading('setupCharacter')).toBeTruthy()
  act(() => useBring.setState({ wait: 'next' }))
  press(t('bringPresent'))
  // What helps while playing is still shown first.
  expect(onDone).not.toHaveBeenCalled()
  await turnOnAndGoOn()
  expect(onDone).toHaveBeenCalled()
  expect(useBring.getState()).toMatchObject({ open: false, asking: t('bringQuestion') })
})

it('ends without an AI for who said not now, also with one already on this PC', async () => {
  has.ai = true
  show()
  pressCard(t('notNow'))
  press(t('skip'))
  await turnOnAndGoOn()
  expect(screen.getByText(t('readyWithoutAi'))).toBeTruthy()
})

it('leaves for the app what still waits in the build being brought', async () => {
  show()
  pressCard(t('notNow'))
  act(() => useBring.setState({ wait: 'guide', page: 'https://maxroll.gg/poe2/build-guides/um' }))
  press(t('skip'))
  await turnOnAndGoOn()
  press(t('start'))
  expect(useBring.getState()).toMatchObject({ open: true, wait: 'guide' })
})
