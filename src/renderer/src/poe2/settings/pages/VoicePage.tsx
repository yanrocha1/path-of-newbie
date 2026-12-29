import { useCallback, useEffect, useState } from 'react'
import { FileText, Mic } from 'lucide-react'
import {
  VOICE_DOWNLOAD_MB,
  VOICE_MODEL_ID,
  VOICE_MODEL_LICENSE,
  VOICE_MODEL_NAME
} from '../../../../../shared/poe2/voice'
import { useText, type TextKey } from '../../i18n/use-text'
import { Button } from '../../system/Button'
import { SettingGroup, SettingNote, SettingRow } from '../../system/Settings'
import { ConfirmButton } from '../ConfirmButton'

type Here = 'checking' | 'unknown' | 'missing' | 'downloading' | 'preparing' | 'ready'

const WORDS: Record<Here, TextKey> = {
  checking: 'voiceChecking',
  unknown: 'voiceUnknown',
  missing: 'voiceMissing',
  downloading: 'voiceDownloading',
  preparing: 'voicePreparing',
  ready: 'voiceReady'
}

/** The download may have started at the microphone, so the app is asked and nothing is assumed. */
function useRecognizer(): {
  here: Here
  progress: number
  problem: TextKey | null
  download: () => void
  cancel: () => void
  remove: () => void
} {
  const [here, setHere] = useState<Here>('checking')
  const [progress, setProgress] = useState(0)
  const [problem, setProblem] = useState<TextKey | null>(null)
  const look = useCallback(async (): Promise<Here> => {
    let now: Here = 'unknown'
    try {
      const states = await window.api.speech.getModelStates()
      const state = states.find((entry) => entry.id === VOICE_MODEL_ID)
      now =
        state?.status === 'ready'
          ? 'ready'
          : state?.status === 'downloading'
            ? 'downloading'
            : state?.status === 'extracting'
              ? 'preparing'
              : 'missing'
      setProgress(state?.progress ?? 0)
    } catch (error) {
      console.error('[poe2] the voice model is unknown', error)
    }
    setHere(now)
    return now
  }, [])

  useEffect(() => void look(), [look])
  const busy = here === 'downloading' || here === 'preparing'
  useEffect(() => {
    if (!busy) {
      return
    }
    const timer = setInterval(() => void look(), 1_000)
    return () => clearInterval(timer)
  }, [busy, look])

  const run = async (work: () => Promise<unknown>, failed: TextKey, done: Here): Promise<void> => {
    setProblem(null)
    try {
      await work()
    } catch (error) {
      console.error('[poe2] the voice model did not change', error)
    }
    if ((await look()) !== done) {
      setProblem(failed)
    }
  }
  return {
    here,
    progress,
    problem,
    download: () => {
      setProgress(0)
      setHere('downloading')
      void run(
        () => window.api.speech.downloadModel(VOICE_MODEL_ID),
        'voiceDownloadFailed',
        'ready'
      )
    },
    cancel: () => {
      void window.api.speech
        .cancelDownload(VOICE_MODEL_ID)
        .catch((error: unknown) => console.error('[poe2] the download did not stop', error))
        .then(look)
    },
    remove: () =>
      void run(() => window.api.speech.deleteModel(VOICE_MODEL_ID), 'voiceDeleteFailed', 'missing')
  }
}

export function VoicePage(): React.JSX.Element {
  const { t } = useText()
  const { here, progress, problem, download, cancel, remove } = useRecognizer()
  const mb = VOICE_DOWNLOAD_MB
  return (
    <SettingGroup title={t('voiceHere')} about={t('voiceHereText')}>
      <SettingRow
        symbol={Mic}
        name={t('voiceModel')}
        text={<span role="status">{t(WORDS[here], { mb, n: Math.round(progress * 100) })}</span>}
      >
        {here === 'missing' ? (
          <Button onClick={download}>{t('voiceDownload', { mb })}</Button>
        ) : here === 'downloading' ? (
          <Button onClick={cancel}>{t('cancel')}</Button>
        ) : here === 'ready' ? (
          <ConfirmButton
            label={t('voiceDelete')}
            confirm={t('voiceDeleteYes', { mb })}
            onConfirm={remove}
          />
        ) : null}
      </SettingRow>
      {here === 'downloading' ? (
        <SettingNote>
          <progress className="settings-progress" max={1} value={progress} aria-hidden="true" />
        </SettingNote>
      ) : null}
      {problem ? <SettingNote role="alert">{t(problem)}</SettingNote> : null}
      <SettingRow
        symbol={FileText}
        name={t('voiceLicense')}
        text={t('voiceLicenseText', { name: VOICE_MODEL_NAME, license: VOICE_MODEL_LICENSE })}
      />
    </SettingGroup>
  )
}
