// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ComposeField } from './ComposeField'
import { setPrints } from './prints'

const voice = vi.hoisted(() => ({ kind: 'off' }))
vi.mock('../voice/use-voice', () => ({
  useVoice: () => ({ step: { kind: voice.kind }, start: () => {} })
}))
vi.mock('../voice/VoiceBar', () => ({ VoiceBar: () => null }))
afterEach(() => {
  cleanup()
  voice.kind = 'off'
  setPrints('test', [])
})

const WHY = 'Falta o conector.'
const onSend = vi.fn()
const field = (props: {
  scope?: string
  onSend?: () => void
  value?: string
  canSend?: boolean
  why?: string
  stop?: { run: () => void }
  next?: { text: string; onTaken: () => void }
  onChange?: (value: string) => void
  holding?: boolean
}): React.JSX.Element => (
  <TooltipProvider>
    <ComposeField
      scope="test"
      value="oi"
      canSend={false}
      onChange={() => {}}
      onSend={onSend}
      {...props}
    />
  </TooltipProvider>
)
const enter = (): boolean => fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
const line = (): string | undefined => screen.queryByRole('alert')?.textContent ?? undefined

it('says why it cannot send only to whoever tries, by the key or the button', () => {
  const { rerender } = render(field({ why: WHY }))
  expect(line()).toBeUndefined()
  enter()
  expect(line()).toBe(WHY)
  // Another reason waits for another try.
  rerender(field({ why: 'Sem internet.' }))
  expect(line()).toBeUndefined()
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
  expect(line()).toBe('Sem internet.')
  expect(onSend).not.toHaveBeenCalled()
  rerender(field({ canSend: true }))
  expect(line()).toBeUndefined()
  enter()
  expect(onSend).toHaveBeenCalledOnce()
})

it('says nothing about an empty field', () => {
  render(field({ value: '', why: WHY }))
  enter()
  expect(line()).toBeUndefined()
  expect(screen.getByRole('button', { name: 'Enviar' })).toHaveProperty('disabled', true)
})

it('sends while the AI answers, with Stop always there', () => {
  onSend.mockClear()
  const run = vi.fn()
  const { rerender } = render(field({ value: '', stop: { run } }))
  const buttons = (): (string | null)[] =>
    ['Enviar quando a IA terminar', 'Parar'].map(
      (name) => screen.queryByRole('button', { name })?.getAttribute('aria-label') ?? null
    )
  expect(buttons()).toEqual([null, 'Parar'])
  rerender(field({ canSend: true, stop: { run } }))
  expect(buttons()).toEqual(['Enviar quando a IA terminar', 'Parar'])
  enter()
  expect(onSend).toHaveBeenCalledOnce()
  expect(run).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Parar' }))
  expect(run).toHaveBeenCalledOnce()
})

it('never sends what another conversation has written, when it comes while the pictures are looked for', async () => {
  let found: (facts: unknown[]) => void = () => {}
  const look = () => new Promise((resolve) => void (found = resolve))
  vi.stubGlobal('api', { poe2Attachments: { look } })
  setPrints('one', [{ id: 'p', path: 'D:/p.png' }])
  const ofAnother = vi.fn()
  const { rerender } = render(field({ scope: 'one', canSend: true }))
  enter()
  rerender(field({ scope: 'two', canSend: true, onSend: ofAnother }))
  await act(async () => found([{}]))
  expect(ofAnother).not.toHaveBeenCalled()
})

it('still sends when the look for the pictures never answers', async () => {
  vi.useFakeTimers()
  try {
    vi.stubGlobal('api', { poe2Attachments: { look: () => new Promise(() => {}) } })
    setPrints('one', [{ id: 'p', path: 'D:/p.png' }])
    const sent = vi.fn()
    render(field({ scope: 'one', canSend: true, onSend: sent }))
    enter()
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(sent).toHaveBeenCalledOnce()
  } finally {
    vi.useRealTimers()
  }
})

const TEXT = 'E quais botas eu uso?'
const suggested = (props: Partial<Parameters<typeof field>[0]> = {}) => {
  const told = { onTaken: vi.fn(), onChange: vi.fn(), onSend: vi.fn() }
  const { onTaken, ...rest } = told
  const next = { text: TEXT, onTaken }
  const view = render(field({ value: '', canSend: true, next, ...rest, ...props }))
  return { ...told, ...view, next }
}
const box = () => screen.getByRole('textbox')
const placeholder = () => box().getAttribute('placeholder')

it('writes the suggestion in the field with Tab, the right arrow or a click, and never sends it', () => {
  for (const take of [
    () => fireEvent.keyDown(box(), { key: 'Tab' }),
    () => fireEvent.keyDown(box(), { key: 'ArrowRight' }),
    () => fireEvent.click(screen.getByText('Tab'))
  ]) {
    const { onChange, onTaken, onSend: sent } = suggested()
    expect(placeholder()).toBe(TEXT)
    take()
    expect(onChange).toHaveBeenCalledExactlyOnceWith(TEXT)
    expect(onTaken).toHaveBeenCalledOnce()
    expect(sent).not.toHaveBeenCalled()
    cleanup()
  }
})

it('sends nothing with Enter while the suggestion is only shown, and leaves other keys alone', () => {
  const { onChange, onSend: sent } = suggested()
  enter()
  expect(fireEvent.keyDown(box(), { key: 'Tab', shiftKey: true })).toBe(true)
  fireEvent.keyDown(box(), { key: 'Tab', isComposing: true })
  expect(onChange).not.toHaveBeenCalled()
  expect(sent).not.toHaveBeenCalled()
})

it('gives way to words, pictures, the voice and a message on its way', () => {
  const gone = (): void => {
    expect(placeholder()).not.toBe(TEXT)
    expect(screen.queryByText('Tab')).toBeNull()
    // Tab goes on to the next button, as always.
    expect(fireEvent.keyDown(box(), { key: 'Tab' })).toBe(true)
    cleanup()
  }
  suggested({ value: 'e' })
  gone()
  suggested({ value: ' ' })
  gone()
  suggested({ holding: true })
  gone()
  setPrints('test', [{ id: 'p', path: 'D:/p.png' }])
  suggested()
  gone()
  setPrints('test', [])
  voice.kind = 'listening'
  suggested()
  gone()
})
