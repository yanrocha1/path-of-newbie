import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, X } from 'lucide-react'
import { useDictationMeter } from '@/components/dictation/dictation-meter-store'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { VOICE_DOWNLOAD_MB } from '../../../../../shared/poe2/voice'
import { useText } from '../../i18n/use-text'
import type { useVoice } from './use-voice'

/** With the gap after it. */
const WAVE_WIDTH = 5
/** More than the widest box takes. */
const MOST_WAVES = 600
const WAVE_MS = 80

/** The last few seconds of the voice, newest at the right. */
function Waves(): React.JSX.Element {
  const { level } = useDictationMeter()
  const latest = useRef(level)
  const place = useRef<HTMLSpanElement>(null)
  const [count, setCount] = useState(0)
  const [levels, setLevels] = useState<readonly number[]>(() => Array(MOST_WAVES).fill(0))
  useEffect(() => {
    const sizes = new ResizeObserver(([box]) =>
      setCount(Math.min(MOST_WAVES, Math.ceil(box!.contentRect.width / WAVE_WIDTH)))
    )
    sizes.observe(place.current!)
    return () => sizes.disconnect()
  }, [])
  useEffect(() => {
    latest.current = level
  }, [level])
  useEffect(() => {
    const timer = setInterval(
      () => setLevels((before) => [...before.slice(1), latest.current]),
      WAVE_MS
    )
    return () => clearInterval(timer)
  }, [])
  return (
    <span ref={place} className="voice-waves" aria-hidden="true">
      {levels.slice(MOST_WAVES - count).map((height, index) => (
        <i key={index} style={{ height: `${Math.round(12 + Math.min(1, height) * 88)}%` }} />
      ))}
    </span>
  )
}

function Elapsed({ since }: { since: number }): React.JSX.Element {
  const [now, setNow] = useState(since)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  return (
    <time>
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
    </time>
  )
}

/** In place of the box's buttons while there is something to say about the voice. */
export function VoiceBar({
  voice
}: {
  voice: ReturnType<typeof useVoice>
}): React.JSX.Element | null {
  const { t } = useText()
  const { step, cancel, confirm, download } = voice
  const dismiss = (label: string): React.JSX.Element => (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={cancel}
    >
      <X className="size-4" />
    </Button>
  )
  switch (step.kind) {
    case 'recording':
      return (
        <div className="voice-bar" role="group" aria-label={t('voiceRecording')}>
          {dismiss(t('voiceCancel'))}
          <Waves />
          <Elapsed since={step.since} />
          <Button
            type="button"
            size="icon-sm"
            aria-label={t('voiceConfirm')}
            title={t('voiceConfirm')}
            onClick={confirm}
          >
            <Check className="size-4" />
          </Button>
        </div>
      )
    case 'writing':
      return (
        <div className="voice-bar" role="status">
          {dismiss(t('voiceCancel'))}
          <Loader2 className="size-4 animate-spin" />
          <span>{t('voiceWriting')}</span>
        </div>
      )
    case 'offer':
      return (
        <div className="voice-bar" role="group">
          <p>{t('voiceOffer', { mb: VOICE_DOWNLOAD_MB })}</p>
          <Button type="button" variant="outline" size="sm" onClick={cancel}>
            {t('notNow')}
          </Button>
          <Button type="button" size="sm" onClick={download}>
            {t('voiceDownload', { mb: VOICE_DOWNLOAD_MB })}
          </Button>
        </div>
      )
    case 'downloading':
      return (
        <div className="voice-bar" role="status">
          {dismiss(t('cancel'))}
          <span>{t('voiceDownloading', { n: Math.round(step.progress * 100) })}</span>
          <Progress value={step.progress * 100} aria-hidden className="h-1.5 flex-1" />
        </div>
      )
    case 'problem':
      return (
        <div className="voice-bar" role="alert">
          <p>{t(step.text)}</p>
          {dismiss(t('close'))}
        </div>
      )
    case 'off':
      return null
  }
}
