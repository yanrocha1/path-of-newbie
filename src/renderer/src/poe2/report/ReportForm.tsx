import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { REPORT_LIMITS, REPORT_SCREENS, type Poe2ReportKind } from '../../../../shared/poe2/report'
import {
  REPORT_KIND_NAMES,
  REPORT_SCREEN_NAMES
} from '../../../../shared/poe2/report/report-screens'
import { filesInPaste } from '../chat/compose/attached-files'
import { takesFiles, useDragging } from '../chat/compose/dropped-files'
import { useVoice } from '../chat/voice/use-voice'
import { VoiceBar } from '../chat/voice/VoiceBar'
import { useText, type Localized } from '../i18n/use-text'
import '../styles/poe2-compose.css'
import { Button } from '../system/Button'
import { Choice } from '../system/Choice'
import { Pick } from '../system/Pick'
import { photographApp } from './photograph-app'
import { changeDraft, useReportDraft } from './report-draft'
import { usablePhoto } from './report-photo'
import { ReportActions } from './ReportActions'
import { ReportAlong } from './ReportAlong'
import { ReportPhotos } from './ReportPhotos'
import { seeReport } from './report-steps'
import { REPORT_ASKS, REPORT_TEXT } from './report-words'
import { openScreen } from './request-report'

type ReportFormProps = {
  canSend: boolean
  onNotice: (notice: Localized | null) => void
  /** The way to the person's own reports. */
  mine: React.ReactNode
}

const KINDS: readonly Poe2ReportKind[] = ['broken', 'number', 'idea']
const SCREENS = REPORT_SCREENS.filter((screen) => screen !== 'did-not-open')

export function ReportForm({ canSend, onNotice, mine }: ReportFormProps): React.JSX.Element {
  const { l } = useText()
  const draft = useReportDraft()
  const picker = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const isOver = useDragging((state) => state.over)
  const [isShooting, setShooting] = useState(false)
  // The dialog gives the focus to its close button when it opens.
  useEffect(() => field.current?.focus(), [])

  const voice = useVoice((text) => {
    const before = useReportDraft.getState().happened.trimEnd()
    // To be read and changed first: it never sends itself.
    changeDraft({ happened: `${before} ${text}`.trim().slice(0, REPORT_LIMITS.text) })
    field.current?.focus()
  })
  const isHeld = voice.step.kind === 'recording' || voice.step.kind === 'writing' || isShooting
  const isFull = draft.photos.length >= REPORT_LIMITS.images

  const add = async (files: readonly File[]): Promise<void> => {
    onNotice(null)
    const usable = (await Promise.all(files.map(usablePhoto))).filter((photo) => photo !== null)
    const { photos, isBusy } = useReportDraft.getState()
    if (isBusy) {
      return
    }
    const room = REPORT_LIMITS.images - photos.length
    if (usable.length > 0 && room > 0) {
      changeDraft({ photos: [...photos, ...usable.slice(0, room)] })
    }
    if (usable.length < files.length) {
      onNotice(REPORT_TEXT.imageBad)
    } else if (usable.length > room) {
      onNotice(REPORT_TEXT.threeAtMost)
    }
  }
  const addDropped = useEffectEvent((files: readonly File[]) => void add(files))
  useEffect(() => takesFiles((files) => addDropped(files)), [])

  const shoot = async (from: Element): Promise<void> => {
    setShooting(true)
    const picture = await photographApp(from)
    await (picture ? add([picture]) : onNotice(REPORT_TEXT.shootFailed))
    setShooting(false)
    field.current?.focus()
  }

  return (
    <form
      onSubmit={(event) => event.preventDefault()}
      onPaste={(event) => {
        const files = filesInPaste(event.clipboardData)
        if (files.length > 0) {
          event.preventDefault()
          void add(files)
        }
      }}
    >
      <fieldset disabled={draft.isBusy}>
        <div className="about">
          <Choice
            label={l(REPORT_TEXT.kind)}
            options={KINDS.map((value) => ({ value, name: l(REPORT_KIND_NAMES[value]) }))}
            value={draft.kind}
            onChange={(kind) => changeDraft({ kind })}
          />
          <span>
            <span aria-hidden>{l(REPORT_TEXT.screen)}:</span>
            <Pick
              label={l(REPORT_TEXT.screen)}
              value={draft.screen ?? openScreen()}
              options={SCREENS.map((value) => ({ value, name: l(REPORT_SCREEN_NAMES[value]) }))}
              onChange={(screen) => changeDraft({ screen })}
            />
          </span>
        </div>
        <div className="poe2-compose">
          <div className="compose-box" data-dropping={isOver ? '' : undefined}>
            <textarea
              ref={field}
              rows={3}
              aria-label={l(REPORT_ASKS[draft.kind])}
              placeholder={l(isOver ? REPORT_TEXT.dropHere : REPORT_ASKS[draft.kind])}
              maxLength={REPORT_LIMITS.text}
              value={draft.happened}
              onChange={(event) => changeDraft({ happened: event.target.value })}
            />
            <ReportPhotos />
            <VoiceBar voice={voice} />
          </div>
        </div>
        {voice.step.kind === 'off' ? (
          <div className="buttons">
            <Button
              disabled={isFull}
              waiting={isShooting}
              onClick={(event) => void shoot(event.currentTarget)}
            >
              {l(REPORT_TEXT.shoot)}
            </Button>
            <Button disabled={isFull} onClick={() => picker.current?.click()}>
              {l(REPORT_TEXT.addPhoto)}
            </Button>
            <Button className="speak" onClick={voice.start}>
              {l(REPORT_TEXT.speak)}
            </Button>
            <input
              ref={picker}
              type="file"
              hidden
              multiple
              accept="image/*"
              onChange={(event) => {
                const files = [...(event.target.files ?? [])]
                // Emptied, or choosing the same file again would say nothing.
                event.target.value = ''
                void add(files)
              }}
            />
          </div>
        ) : null}
        {draft.photos.length > 0 ? <p className="care">{l(REPORT_TEXT.imageCare)}</p> : null}
        <ReportAlong
          see={
            <Button
              kind="word"
              className="see"
              aria-label={l(REPORT_TEXT.see)}
              disabled={draft.isBusy || isHeld}
              onClick={() => {
                onNotice(null)
                void seeReport().then(onNotice)
              }}
            >
              {l(REPORT_TEXT.seeShort)}
            </Button>
          }
        />
      </fieldset>
      <ReportActions canSend={canSend} isHeld={isHeld} onNotice={onNotice}>
        <p>{l(canSend ? REPORT_TEXT.answerHere : REPORT_TEXT.onlyFile)}</p>
        {mine}
      </ReportActions>
    </form>
  )
}
