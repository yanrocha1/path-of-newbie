// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { VOICE_MODEL_ID } from '../../../../../shared/poe2/voice'
import { useVoice } from './use-voice'

const { capture } = vi.hoisted(() => ({
  capture: {
    start: vi.fn(async () => undefined),
    stop: vi.fn(),
    finish: vi.fn(async () => undefined),
    flushBufferedAudio: vi.fn(async () => undefined)
  }
}))
vi.mock('@/components/dictation/use-audio-capture', () => ({ useAudioCapture: () => capture }))
vi.mock('@/components/dictation/use-dictation-speech-events', () => ({
  useDictationSpeechEvents: () => undefined
}))

afterEach(() => {
  cleanup()
  capture.start.mockClear()
  vi.unstubAllGlobals()
})

function slowCheck(): () => Promise<void> {
  let answer: (states: unknown) => void = () => undefined
  const states = new Promise((resolve) => (answer = resolve))
  vi.stubGlobal('api', {
    speech: {
      getModelStates: () => states,
      startDictation: async () => undefined,
      cancelDictation: async () => undefined
    }
  })
  return () => act(async () => answer([{ id: VOICE_MODEL_ID, status: 'ready' }]))
}

it('opens the microphone once the recognizer is found', async () => {
  const found = slowCheck()
  const { result } = renderHook(() => useVoice(() => undefined))
  act(() => result.current.start())
  await found()
  expect(capture.start).toHaveBeenCalledTimes(1)
})

it.each(['left the conversation', 'cancelled'])(
  'keeps the microphone closed for who %s while it was looking',
  async (how) => {
    const found = slowCheck()
    const { result, unmount } = renderHook(() => useVoice(() => undefined))
    act(() => result.current.start())
    act(() => (how === 'cancelled' ? result.current.cancel() : unmount()))
    await found()
    expect(capture.start).not.toHaveBeenCalled()
  }
)
