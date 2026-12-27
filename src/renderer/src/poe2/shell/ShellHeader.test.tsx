// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { pt } from '../i18n/pt'
import { ShellHeader } from './ShellHeader'

afterEach(cleanup)

it('opens the panel of the second screen and the small window', () => {
  const open = vi.fn()
  render(<ShellHeader tabLabel="" onBack={() => {}} onWindows={open} />)
  const button = screen.getByRole('button', { name: pt.winOpenPanel })
  expect(button.title).toBe(pt.winOpenPanel)
  fireEvent.click(button)
  expect(open).toHaveBeenCalledOnce()
})
