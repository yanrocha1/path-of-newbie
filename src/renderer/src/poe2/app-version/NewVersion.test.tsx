// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { FileAnswer, UpdateStep, VersionState } from '../../../../shared/poe2/app-version'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { VersionSetting } from '../settings/VersionSetting'
import { NewVersionNotice } from './NewVersionNotice'
import { useVersion, watchVersion } from './version-store'

const OUT: VersionState = {
  on: true,
  offer: {
    version: '0.4.1',
    notes: { pt: ['Uma <b>coisa</b>.', 'Outra.'], en: ['One thing.'] },
    size: 165 * 1024 ** 2,
    canCheck: true,
    canGet: false
  },
  notice: true,
  opened: false,
  update: { kind: 'idle' }
}
const NONE: VersionState = { ...OUT, offer: null, notice: false }
/** As it is when published where the app itself may download it. */
const at = (update: UpdateStep, more: Partial<VersionState> = {}): VersionState => ({
  ...OUT,
  offer: { ...OUT.offer!, canGet: true },
  update,
  ...more
})

let tell: (state: VersionState) => void
const api = {
  get: vi.fn(async () => OUT),
  setOn: vi.fn(async (on: boolean) => ({ ...OUT, on, notice: false })),
  askNow: vi.fn(async (): Promise<string> => 'same'),
  download: vi.fn(async () => true),
  checkFile: vi.fn(async (): Promise<FileAnswer> => 'right'),
  dismiss: vi.fn(async () => {}),
  step: vi.fn(async (_press: string) => {}),
  onChanged: (callback: typeof tell) => {
    tell = callback
    return () => {}
  }
}
const text = (): string => document.body.textContent ?? ''
const press = (name: string): Promise<void> =>
  act(async () => screen.getByRole('button', { name }).click())
const main = (state: VersionState): void => act(() => tell(state))

beforeEach(async () => {
  vi.clearAllMocks()
  Object.assign(window, { api: { poe2Version: api } })
  usePoe2Preferences.setState({ language: 'pt' })
  await act(async () => void watchVersion())
})
afterEach(() => {
  cleanup()
  useVersion.setState({ state: null, file: null, notOpened: false })
})

it('says which version is out and its news, as plain words', async () => {
  render(<NewVersionNotice />)
  expect(text()).toContain('Saiu a versão 0.4.1')
  expect(text()).toContain('Uma <b>coisa</b>.')
  expect(document.querySelector('b')).toBeNull()
  expect(document.querySelector('a')).toBeNull()
  await press('Depois')
  expect(api.dismiss).toHaveBeenCalledOnce()
  main({ ...OUT, notice: false })
  expect(text()).toBe('')
})

it('says what to do with the file once the page was opened, and checks it', async () => {
  render(<NewVersionNotice />)
  await press('Baixar')
  // The screen gives no address: main has the one it checked.
  expect(api.download).toHaveBeenCalledExactlyOnceWith()
  main({ ...OUT, opened: true })
  expect(text()).toContain('Feche o app e abra o arquivo baixado por cima. Nada se perde.')
  expect(text()).not.toContain('Outra.')
  await press('Conferir o arquivo')
  expect(text()).toContain('É o arquivo certo.')
  api.checkFile.mockResolvedValueOnce('cancelled')
  await press('Conferir o arquivo')
  expect(text()).toContain('É o arquivo certo.')
  api.checkFile.mockResolvedValueOnce('wrong')
  await press('Conferir o arquivo')
  expect(text()).toContain('Não abra e baixe de novo.')
  expect(text()).not.toContain('abra o arquivo baixado')
  await press('Baixar')
  expect(text()).toContain('abra o arquivo baixado')
  main({ ...OUT, opened: true, offer: { ...OUT.offer!, canCheck: false } })
  expect(screen.queryByRole('button', { name: 'Conferir o arquivo' })).toBeNull()
})

it('says when the browser did not open', async () => {
  api.download.mockResolvedValueOnce(false)
  render(<NewVersionNotice />)
  await press('Baixar')
  expect(text()).toContain('O navegador não abriu.')
})

it('still says the file is the wrong one when the browser did not open', async () => {
  main({ ...OUT, opened: true })
  render(<NewVersionNotice />)
  api.checkFile.mockResolvedValueOnce('wrong')
  await press('Conferir o arquivo')
  api.download.mockResolvedValueOnce(false)
  await press('Baixar')
  expect(text()).toContain('Não abra e baixe de novo.')
  expect(text()).toContain('O navegador não abriu.')
  expect(text()).not.toContain('abra o arquivo baixado')
})

it('speaks English, and gives the news in the language there is', () => {
  usePoe2Preferences.setState({ language: 'en' })
  main({ ...OUT, offer: { ...OUT.offer!, notes: { pt: ['Só em português.'], en: [] } } })
  render(<NewVersionNotice />)
  expect(text()).toContain('Version 0.4.1 is out')
  expect(text()).toContain('Só em português.')
})

it('looks now from the settings and says what came of it', async () => {
  main(NONE)
  render(<VersionSetting />)
  await press('Procurar agora')
  expect(text()).toContain('É a mais nova.')
  api.askNow.mockResolvedValueOnce('failed')
  await press('Procurar agora')
  expect(text()).toContain('Não deu para saber agora.')
  main({ ...OUT, notice: false })
  expect(text()).toContain('Saiu a versão 0.4.1')
  await press('Baixar')
  expect(api.download).toHaveBeenCalledOnce()
})

it('is turned off in the settings, and says when that failed', async () => {
  render(<VersionSetting />)
  const toggle = screen.getByRole('switch', { name: 'Avisar quando sair versão nova' })
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  await act(async () => toggle.click())
  expect(api.setOn).toHaveBeenCalledExactlyOnceWith(false)
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  api.setOn.mockRejectedValueOnce(new Error('disk'))
  await act(async () => toggle.click())
  expect(text()).toContain('Não deu para mudar agora.')
})

it('does not say of a newer version that its file is the right one', async () => {
  main({ ...OUT, opened: true })
  render(<NewVersionNotice />)
  await press('Conferir o arquivo')
  expect(text()).toContain('É o arquivo certo.')
  main({ ...OUT, offer: { ...OUT.offer!, version: '0.4.2' } })
  expect(text()).toContain('Saiu a versão 0.4.2')
  expect(text()).not.toContain('É o arquivo certo.')
})

const buttons = (): (string | null)[] =>
  screen.queryAllByRole('button').map(({ textContent }) => textContent)

it('updates from the notice, one press for each step', async () => {
  main(at({ kind: 'idle' }))
  render(<NewVersionNotice />)
  expect(text()).toContain('Outra.')
  expect(buttons()).toEqual(['Atualizar', 'Depois'])
  await press('Atualizar')
  expect(api.step).toHaveBeenCalledExactlyOnceWith('get')

  main(at({ kind: 'downloading', percent: 43 }))
  expect(text()).toContain('Baixando: 43% de 165 MB.')
  expect(screen.getByRole<HTMLProgressElement>('progressbar').value).toBe(43)
  expect(buttons()).toEqual(['Cancelar'])
  await press('Cancelar')
  expect(api.step).toHaveBeenLastCalledWith('cancel')

  main(at({ kind: 'ready', isPlaying: false }))
  expect(text()).toContain('O app fecha, instala e volta sozinho.')
  expect(buttons()).toEqual(['Instalar e reabrir', 'Depois'])
  await press('Instalar e reabrir')
  expect(api.step.mock.calls).toEqual([['get'], ['cancel'], ['install']])

  main(at({ kind: 'installing' }))
  expect(text()).toContain('O app vai fechar')
  expect(buttons()).toEqual([])
})

it.each([
  ['pt', 'A internet parou.', 'Tentar de novo', 'Cancelar'],
  ['en', 'The internet stopped.', 'Try again', 'Cancel']
] as const)(
  'in %s, offers to try again while nothing comes',
  async (language, words, again, stop) => {
    usePoe2Preferences.setState({ language })
    main(at({ kind: 'downloading', percent: 43, isStalled: true }))
    render(<NewVersionNotice />)
    expect(text()).toContain(words)
    expect(screen.getByRole<HTMLProgressElement>('progressbar').value).toBe(43)
    expect(buttons()).toEqual([again, stop])
    await press(again)
    expect(api.step).toHaveBeenCalledExactlyOnceWith('get')
    main(at({ kind: 'downloading', percent: 43 }))
    expect(text()).not.toContain(words)
  }
)

it('says why it waits while the game is open', () => {
  main(at({ kind: 'ready', isPlaying: true }))
  render(<NewVersionNotice />)
  expect(text()).toContain('Feche o jogo para instalar')
})

it.each([
  ['internet', 'A internet falhou'],
  ['place', 'lugar que não é o nosso'],
  ['wrong', 'Não era o arquivo certo'],
  ['disk', 'espaço no disco'],
  ['notOpened', 'Você continua na versão']
] as const)('says why it stopped (%s), with a way on and the browser', async (why, words) => {
  main(at({ kind: 'failed', why }))
  render(<NewVersionNotice />)
  expect(text()).toContain(words)
  expect(buttons()).toEqual(['Tentar de novo', 'Baixar pelo navegador', 'Depois'])
  await press('Tentar de novo')
  expect(api.step).toHaveBeenCalledExactlyOnceWith('get')
  await press('Baixar pelo navegador')
  expect(api.download).toHaveBeenCalledOnce()
  // Then it goes as before: the file is by the browser.
  main(at({ kind: 'failed', why }, { opened: true }))
  expect(text()).toContain('Feche o app e abra o arquivo baixado por cima.')
  expect(buttons()).toEqual(['Conferir o arquivo', 'Entendi'])
})

it('updates from the settings too', async () => {
  main(at({ kind: 'idle' }, { notice: false }))
  render(<VersionSetting />)
  await press('Atualizar')
  expect(api.step).toHaveBeenCalledExactlyOnceWith('get')
  main(at({ kind: 'downloading', percent: 7 }, { notice: false }))
  expect(text()).toContain('Baixando: 7% de 165 MB.')
  main(at({ kind: 'ready', isPlaying: false }, { notice: false }))
  await press('Instalar e reabrir')
  expect(api.step).toHaveBeenLastCalledWith('install')
})
