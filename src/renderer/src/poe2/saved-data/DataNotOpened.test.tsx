// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { SavedProblem } from '../../../../shared/poe2/saved-data'
import { DataNotOpened } from './DataNotOpened'

const api = {
  get: vi.fn(async (): Promise<readonly SavedProblem[]> => []),
  goBack: vi.fn(async () => true),
  leave: vi.fn(async () => {})
}

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  Object.assign(window, { api: { poe2SavedData: api } })
})

it('says nothing when all opened', async () => {
  const { container } = render(<DataNotOpened />)
  await waitFor(() => expect(api.get).toHaveBeenCalled())
  expect(container.innerHTML).toBe('')
})

it('names the parts, and goes back to the copy with one press', async () => {
  api.get.mockResolvedValue([
    { part: 'build', copyFrom: '2026-12-24T12:00:00Z', isBack: false },
    { part: 'chats', copyFrom: null, isBack: false }
  ])
  render(<DataNotOpened />)
  await screen.findByText(/Não abriu: a build e as conversas\./)
  fireEvent.click(screen.getByRole('button', { name: 'Voltar à cópia de 24/12/2026' }))
  await waitFor(() => expect(api.goBack).toHaveBeenCalledWith())
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Seguir sem isso' }).disabled).toBe(
    true
  )
})

it('goes on without it, and the notice leaves', async () => {
  api.get.mockResolvedValue([{ part: 'atlas', copyFrom: null, isBack: false }])
  const { container } = render(<DataNotOpened />)
  fireEvent.click(await screen.findByRole('button', { name: 'Certo' }))
  await waitFor(() => expect(container.innerHTML).toBe(''))
  expect(api.leave).toHaveBeenCalledWith()
})

it('tells that the accounts already came back', async () => {
  api.get.mockResolvedValue([{ part: 'accounts', copyFrom: null, isBack: true }])
  render(<DataNotOpened />)
  await screen.findByText(/Voltou de uma cópia: suas contas\./)
  expect(screen.queryByText(/não abriu/i)).toBeNull()
})

it('says when it did not work, and lets the person try again', async () => {
  api.get.mockResolvedValue([{ part: 'build', copyFrom: '2026-12-24T12:00:00Z', isBack: false }])
  api.goBack.mockRejectedValue(new Error('no'))
  render(<DataNotOpened />)
  fireEvent.click(await screen.findByRole('button', { name: /Voltar à cópia/ }))
  await screen.findByRole('alert')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Voltar à/ }).disabled).toBe(false)
})
