import { describe, expect, it } from 'vitest'
import { VOICE_MODEL_ID } from '../../shared/poe2/voice'
import { onlyLocalVoice } from './voice-policy'

describe('voice stays on this computer', () => {
  it.each(['openai-gpt-transcribe', 'openai-compatible', 'whisper-tiny', undefined])(
    'refuses any other engine: %s',
    (model) => {
      for (const channel of ['speech:startDictation', 'speech:downloadModel']) {
        expect(() => onlyLocalVoice(channel, [model, {}, 'a'])).toThrow('not allowed')
      }
    }
  )

  it('starts without the words the window sent', () => {
    const [model, context, id] = onlyLocalVoice('speech:startDictation', [
      VOICE_MODEL_ID,
      { worktreeId: 'x', repoTerms: [{ term: 'from the window' }] },
      'rec-1'
    ])
    expect([model, context, id]).toEqual([VOICE_MODEL_ID, {}, 'rec-1'])
  })

  it('takes only short sound at the known rate', () => {
    const sound = new Uint8Array(6400)
    expect(onlyLocalVoice('speech:feedAudio', [sound, 16000, 'rec-1'])).toHaveLength(3)
    for (const args of [
      [new Uint8Array(6401), 16000, 'rec-1'],
      [new Uint8Array(4_000_000), 16000, 'rec-1'],
      [sound, 48000, 'rec-1'],
      [sound, 16000, '../x'],
      ['text', 16000, 'rec-1']
    ]) {
      expect(() => onlyLocalVoice('speech:feedAudio', args)).toThrow('invalid')
    }
  })

  it('refuses voice channels nobody asked for', () => {
    expect(() => onlyLocalVoice('speech:saveOpenAiApiKey', ['key'])).toThrow('not allowed')
  })
})
