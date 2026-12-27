// poe2: voice stays on this computer. The window may only use the one local model, never an online
// engine, and says nothing about what words to expect.

import { VOICE_MODEL_ID } from '../../shared/poe2/voice'
import { DICTATION_SAMPLE_RATE } from '../../shared/rpc-contract/speech/speech-params'

/** Ten seconds; a frame has a tenth of one. */
const MAX_CHUNK_BYTES = DICTATION_SAMPLE_RATE * 4 * 10

function refuse(why: string): never {
  throw new Error(`Blocked by Path of Newbie IPC policy: ${why}`)
}

function recordingId(value: unknown): string {
  return typeof value === 'string' && /^[\w-]{1,64}$/.test(value)
    ? value
    : refuse('invalid recording')
}

export function onlyLocalVoice(channel: string, args: readonly unknown[]): unknown[] {
  switch (channel) {
    case 'speech:getModelStates':
      return []
    case 'speech:downloadModel':
    case 'speech:cancelDownload':
    case 'speech:deleteModel':
      return args[0] === VOICE_MODEL_ID ? [VOICE_MODEL_ID] : refuse('voice model not allowed')
    case 'speech:startDictation':
      return args[0] === VOICE_MODEL_ID
        ? [VOICE_MODEL_ID, {}, recordingId(args[2])]
        : refuse('voice model not allowed')
    case 'speech:feedAudio': {
      const [bytes, rate, id] = args
      const sound =
        bytes instanceof Uint8Array &&
        bytes.byteLength <= MAX_CHUNK_BYTES &&
        bytes.byteLength % 4 === 0 &&
        rate === DICTATION_SAMPLE_RATE
      return sound ? [bytes, rate, recordingId(id)] : refuse('invalid sound')
    }
    case 'speech:stopDictation':
    case 'speech:cancelDictation':
    case 'speech:audioPort':
      return [recordingId(args[0])]
    default:
      return refuse('voice channel not allowed')
  }
}
