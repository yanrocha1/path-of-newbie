import { useCallback, useEffect, useRef, useState } from 'react'
import { publishDictationMeter } from '@/components/dictation/dictation-meter-store'
import { useAudioCapture } from '@/components/dictation/use-audio-capture'
import { useDictationSpeechEvents } from '@/components/dictation/use-dictation-speech-events'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { VOICE_MAX_SECONDS, VOICE_MODEL_ID } from '../../../../../shared/poe2/voice'
import { correctGameWords } from '../../../../../shared/poe2/voice/game-words'
import type { TextKey } from '../../i18n/use-text'

export type VoiceStep =
  | { kind: 'off' }
  /** Nothing is downloaded before the person says so. */
  | { kind: 'offer' }
  | { kind: 'downloading'; progress: number }
  | { kind: 'recording'; since: number }
  | { kind: 'writing' }
  | { kind: 'problem'; text: TextKey }

const OFF: VoiceStep = { kind: 'off' }
/** The recognizer had this long after the recording ended; then what it wrote so far counts. */
const WRITING_LIMIT_MS = 60_000

function problemOf(error: unknown): TextKey {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'voiceNoPermission'
  }
  return name === 'NotFoundError' || name === 'NotReadableError'
    ? 'voiceNoMicrophone'
    : 'voiceFailed'
}

/** One recording at a time, turned into text on this computer. The text is handed over to be
 *  read and changed; the sound is kept nowhere. */
export function useVoice(onText: (text: string) => void): {
  step: VoiceStep
  /** Records, or says what is missing first. */
  start: () => void
  download: () => void
  cancel: () => void
  confirm: () => void
} {
  const [step, setStep] = useState<VoiceStep>(OFF)
  const session = useRef<string | null>(null)
  const heard = useRef('')
  const ready = useRef<Promise<void>>(Promise.resolve())
  /** Goes up when a click asks to record and when it is given up. */
  const asked = useRef(0)
  const capture = useAudioCapture(publishDictationMeter)

  const drop = useCallback(
    (next: VoiceStep) => {
      asked.current += 1
      const id = session.current
      session.current = null
      heard.current = ''
      capture.stop()
      if (id) {
        void window.api.speech.cancelDictation(id).catch(() => undefined)
      }
      setStep(next)
    },
    [capture]
  )
  const fail = (id: string, error: unknown): void => {
    if (session.current === id) {
      console.error('[poe2] voice stopped', error)
      drop({ kind: 'problem', text: problemOf(error) })
    }
  }
  const hand = (id: string): void => {
    if (session.current !== id) {
      return
    }
    const text = correctGameWords(heard.current.trim())
    session.current = null
    heard.current = ''
    setStep(text ? OFF : { kind: 'problem', text: 'voiceNothing' })
    if (text) {
      onText(text)
    }
  }

  useDictationSpeechEvents({
    currentSessionId: () => session.current,
    onLiveText: ({ committed }) => {
      heard.current = committed
    },
    onFinal: () => undefined,
    onStopped: hand,
    onError: fail
  })

  const record = (): void => {
    const id = createNonSecureContextUuid()
    session.current = id
    heard.current = ''
    setStep({ kind: 'recording', since: Date.now() })
    // Heard from the first word: what is said while the model loads waits for it.
    const listening = capture
      .start({
        bufferAudio: true,
        sessionId: id,
        onCaptureLost: () => fail(id, new DOMException('', 'NotFoundError'))
      })
      .catch((error: unknown) => fail(id, error))
    ready.current = window.api.speech
      .startDictation(VOICE_MODEL_ID, undefined, id)
      .then(async () => {
        await listening
        if (session.current === id) {
          await capture.flushBufferedAudio()
        }
      })
      .catch((error: unknown) => fail(id, error))
  }

  const check = async (): Promise<void> => {
    const mine = ++asked.current
    const states = await window.api.speech.getModelStates()
    // Given up meanwhile: the microphone must not open with nobody there to close it.
    if (asked.current !== mine) {
      return
    }
    const state = states.find((entry) => entry.id === VOICE_MODEL_ID)
    if (state?.status === 'ready') {
      record()
    } else if (state?.status === 'downloading' || state?.status === 'extracting') {
      setStep({ kind: 'downloading', progress: state.progress ?? 0 })
    } else {
      setStep({ kind: 'offer' })
    }
  }

  const download = async (): Promise<void> => {
    setStep({ kind: 'downloading', progress: 0 })
    await window.api.speech.downloadModel(VOICE_MODEL_ID)
    const states = await window.api.speech.getModelStates()
    const ok = states.some((entry) => entry.id === VOICE_MODEL_ID && entry.status === 'ready')
    // Back to the button: recording starts only on the person's own click.
    setStep((now) =>
      now.kind !== 'downloading' ? now : ok ? OFF : { kind: 'problem', text: 'voiceDownloadFailed' }
    )
  }

  const confirm = async (id: string): Promise<void> => {
    setStep({ kind: 'writing' })
    await capture.finish({ preserveBufferedAudio: true })
    await ready.current
    if (session.current !== id) {
      return
    }
    // What it wrote arrives before it says it stopped.
    setTimeout(() => hand(id), WRITING_LIMIT_MS)
    await window.api.speech.stopDictation(id)
  }

  const confirmCurrent = (): void => {
    const id = session.current
    if (id && step.kind === 'recording') {
      confirm(id).catch((error: unknown) => fail(id, error))
    }
  }

  const downloading = step.kind === 'downloading'
  useEffect(() => {
    if (!downloading) {
      return
    }
    return window.api.speech.onDownloadProgress(({ modelId, progress }) => {
      // Below zero is Orca's word for "not known now".
      if (modelId === VOICE_MODEL_ID && progress >= 0) {
        setStep((now) => (now.kind === 'downloading' ? { kind: 'downloading', progress } : now))
      }
    })
  }, [downloading])

  // A forgotten microphone ends by itself, as if confirmed.
  const latestConfirm = useRef(confirmCurrent)
  const latestDrop = useRef(drop)
  useEffect(() => {
    latestConfirm.current = confirmCurrent
    latestDrop.current = drop
  })
  const recording = step.kind === 'recording'
  useEffect(() => {
    if (!recording) {
      return
    }
    const timer = setTimeout(() => latestConfirm.current(), VOICE_MAX_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [recording])
  // Leaving the conversation lets go of the microphone.
  useEffect(() => () => latestDrop.current(OFF), [])

  return {
    step,
    start: () => {
      check().catch((error: unknown) => {
        console.error('[poe2] voice is unavailable', error)
        setStep({ kind: 'problem', text: 'voiceFailed' })
      })
    },
    download: () => {
      download().catch((error: unknown) => {
        console.error('[poe2] the voice model was not downloaded', error)
        setStep((now) =>
          now.kind === 'downloading' ? { kind: 'problem', text: 'voiceDownloadFailed' } : now
        )
      })
    },
    cancel: () => {
      if (step.kind === 'downloading') {
        void window.api.speech.cancelDownload(VOICE_MODEL_ID).catch(() => undefined)
      }
      drop(OFF)
    },
    confirm: confirmCurrent
  }
}
