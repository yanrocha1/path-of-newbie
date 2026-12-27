// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ManagedRuntimeOperation } from '../../../../shared/agent-launch/installation/managed-runtime-install'
import { aiById } from '../ai/ai-registry'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ConnectorStep } from './ConnectorStep'

type Snapshot = { kind: 'known'; state: { operation: ManagedRuntimeOperation } }

const host = vi.hoisted(() => ({
  now: null as unknown,
  changed: () => {},
  cancel: vi.fn(async (_subject: unknown, _id: string) => {}),
  install: vi.fn(async (_subject: unknown) => {})
}))
vi.mock('@/runtime/hosts/installation/managed-runtime-install-status', () => ({
  observeManagedRuntimeInstall: () => () => {},
  readManagedRuntimeInstall: () => host.now,
  subscribeManagedRuntimeInstalls: (changed: () => void) => {
    host.changed = changed
    return () => {}
  },
  cancelManagedRuntimeInstall: host.cancel,
  installManagedRuntime: host.install
}))

const during = (operation: Partial<ManagedRuntimeOperation>): Snapshot => ({
  kind: 'known',
  state: {
    operation: {
      id: 'one',
      kind: 'install',
      phase: 'downloading',
      downloadedBytes: 35_000_000,
      totalBytes: 131_000_000,
      ...operation
    }
  }
})
const tell = (operation: Partial<ManagedRuntimeOperation>): void =>
  act(() => {
    host.now = during(operation)
    host.changed()
  })
const wait = (ms: number): Promise<void> =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const text = (): string => document.body.textContent ?? ''
const buttons = (): (string | null)[] =>
  screen.queryAllByRole('button').map(({ textContent }) => textContent)

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  usePoe2Preferences.setState({ language: 'pt' })
  host.now = during({})
  render(<ConnectorStep ai={aiById('opencode')} />)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('says that the internet stopped, and takes it back when more comes', async () => {
  await wait(19_000)
  tell({ downloadedBytes: 35_000_100 })
  await wait(19_000)
  expect(buttons()).toEqual(['Cancelar'])
  await wait(1_500)
  expect(screen.getByRole('status').textContent).toMatch(/^A internet parou\./)
  expect(text()).toContain('35 de 131 MB')
  expect(buttons()).toEqual(['Tentar baixar de novo', 'Cancelar'])
  // The app itself began again, and nothing came yet.
  tell({ downloadedBytes: 0 })
  expect(text()).toContain('A internet parou.')
  tell({ downloadedBytes: 1_000 })
  expect(text()).not.toContain('A internet parou.')
  expect(buttons()).toEqual(['Cancelar'])
})

it('says it in English', async () => {
  act(() => usePoe2Preferences.setState({ language: 'en' }))
  await wait(20_500)
  expect(text()).toContain('The internet stopped.')
  expect(buttons()).toEqual(['Try the download again', 'Cancel'])
})

it('does not blame the internet while what came is being checked', async () => {
  tell({ phase: 'extracting' })
  await wait(60_000)
  tell({ phase: 'verifying' })
  await wait(60_000)
  expect(screen.queryByRole('status')).toBeNull()
})

it('begins again in its place, and never says that the person cancelled', async () => {
  await wait(20_500)
  let unwound = (): void => {}
  host.cancel.mockReturnValueOnce(new Promise<void>((done) => (unwound = done)))
  await act(async () => screen.getByRole('button', { name: 'Tentar baixar de novo' }).click())
  expect(host.cancel).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'one')
  tell({ phase: 'cancelled' })
  expect(text()).toContain('Começando a baixar')
  expect(text()).not.toContain('Você cancelou')
  expect(host.install).not.toHaveBeenCalled()
  await act(async () => unwound())
  expect(host.install).toHaveBeenCalledOnce()
  tell({ id: 'two', downloadedBytes: 2_000_000 })
  expect(text()).toContain('2 de 131 MB')
  expect(text()).not.toContain('A internet parou.')
})
