// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { AnswerFailed } from './AnswerFailed'

vi.mock('./use-account', () => ({
  useAccount: (ai: { id: string }) => ({
    notice: 'none',
    installed: true,
    signedIn: ai.id !== 'chatgpt',
    connect: vi.fn()
  })
}))
vi.mock('../report/ReportProblemButton', () => ({ ReportProblemButton: () => null }))

const text = (): string => document.body.textContent ?? ''
beforeEach(() => updatePreferences({ language: 'pt', ai: 'opencode' }))
afterEach(cleanup)

it.each(['Free usage limit reached', '403 Forbidden', '401 Unauthorized'])(
  'offers the other AIs and says the app goes on, when the free service says "%s"',
  (words) => {
    render(
      <AnswerFailed kind={undefined} words={words} resetsAt={undefined} onChooseAi={vi.fn()} />
    )
    expect(text()).toContain('O OpenCode recusou agora.')
    expect(text()).toContain('O resto do app funciona sem ela.')
    expect(text()).not.toMatch(/entre na sua conta|plano pago/i)
    expect(screen.queryByRole('button', { name: /OpenCode/ })).toBeNull()
    expect(screen.getByRole('button', { name: /ChatGPT/ }).textContent).toContain('Conectar')
    fireEvent.click(screen.getByRole('button', { name: /Claude/ }))
    expect(usePoe2Preferences.getState().ai).toBe('claude')
  }
)

it('keeps the usual way for an AI with an account, and for a passing fault', () => {
  updatePreferences({ ai: 'claude' })
  render(
    <AnswerFailed
      kind="usageLimitReached"
      words="limit"
      resetsAt={undefined}
      onChooseAi={vi.fn()}
    />
  )
  expect(screen.getByRole('button', { name: 'Trocar IA' })).toBeTruthy()
  cleanup()
  updatePreferences({ ai: 'opencode' })
  render(
    <AnswerFailed
      kind={undefined}
      words="503 overloaded"
      resetsAt={undefined}
      onChooseAi={vi.fn()}
    />
  )
  expect(text()).not.toContain('O resto do app funciona')
})
