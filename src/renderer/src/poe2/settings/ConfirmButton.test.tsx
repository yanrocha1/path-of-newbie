// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ConfirmButton } from './ConfirmButton'

const onConfirm = vi.fn()
const onCancel = vi.fn()
const button = (name: string): HTMLElement => screen.getByRole('button', { name })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] })
  onConfirm.mockClear()
  onCancel.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('asks with Cancel selected and does not hear a double click', () => {
  render(<ConfirmButton label="Tirar" confirm="Tirar build" onConfirm={onConfirm} />)
  fireEvent.click(button('Tirar'))
  expect(document.activeElement).toBe(button('Cancelar'))
  vi.advanceTimersByTime(499)
  // Stopped, so it does not select the button either.
  expect(fireEvent.mouseDown(button('Tirar build'))).toBe(false)
  fireEvent.click(button('Tirar build'))
  fireEvent.click(button('Cancelar'))
  expect(onConfirm).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(fireEvent.mouseDown(button('Tirar build'))).toBe(true)
  fireEvent.click(button('Tirar build'))
  expect(onConfirm).toHaveBeenCalledOnce()
})

it('never answers to a held Enter', () => {
  render(<ConfirmButton label="Tirar" confirm="Tirar build" onConfirm={onConfirm} />)
  // fireEvent answers false when the press was stopped, so the browser makes no click of it.
  expect(fireEvent.keyDown(button('Tirar'), { key: 'Enter' })).toBe(true)
  fireEvent.click(button('Tirar'))
  vi.advanceTimersByTime(5_000)
  for (const name of ['Cancelar', 'Tirar build']) {
    expect(fireEvent.keyDown(button(name), { key: 'Enter', repeat: true })).toBe(false)
    expect(fireEvent.keyDown(button(name), { key: 'Enter' })).toBe(true)
  }
})

it('goes back to where the keyboard was', () => {
  render(
    <ConfirmButton label="Tirar" confirm="Tirar build" onConfirm={onConfirm} onCancel={onCancel} />
  )
  expect(document.activeElement).toBe(document.body)
  fireEvent.click(button('Tirar'))
  vi.advanceTimersByTime(600)
  fireEvent.click(button('Cancelar'))
  expect(onCancel).toHaveBeenCalledOnce()
  expect(onConfirm).not.toHaveBeenCalled()
  expect(document.activeElement).toBe(button('Tirar'))
})

it('waits also when it opens at the question', () => {
  render(<ConfirmButton asking label="Tirar" confirm="Tirar conta" onConfirm={onConfirm} />)
  fireEvent.click(button('Tirar conta'))
  expect(onConfirm).not.toHaveBeenCalled()
  vi.advanceTimersByTime(500)
  fireEvent.click(button('Tirar conta'))
  expect(onConfirm).toHaveBeenCalledOnce()
})
