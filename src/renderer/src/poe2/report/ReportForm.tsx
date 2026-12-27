import { useEffect, useEffectEvent, useRef } from 'react'
import { ImagePlus, Mic } from 'lucide-react'
import { REPORT_LIMITS } from '../../../../shared/poe2/report'
import { filesInPaste } from '../chat/compose/attached-files'
import { takesFiles, useDragging } from '../chat/compose/dropped-files'
import { useVoice } from '../chat/voice/use-voice'
import { VoiceBar } from '../chat/voice/VoiceBar'
import { useText, type Localized } from '../i18n/use-text'
import '../styles/poe2-compose.css'
import { changeDraft, useReportDraft } from './report-draft'
import { usablePhoto } from './report-photo'
import { ReportActions } from './ReportActions'
import { ReportPhotos } from './ReportPhotos'
import { seeReport } from './report-steps'
import { REPORT_TEXT } from './report-words'

type ReportFormProps = {
  canSend: boolean
  onNotice: (notice: Localized | null) => void
}

export function ReportForm({ canSend, onNotice }: ReportFormProps): React.JSX.Element {
  const { l } = useText()
  const draft = useReportDraft()
  const picker = useRef<HTMLInputElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const isOver = useDragging((state) => state.over)
  // The dialog gives the focus to its close button when it opens.
  useEffect(() => field.current?.focus(), [])

  const voice = useVoice((text) => {
    const before = useReportDraft.getState().happened.trimEnd()
    // To be read and changed first: it never sends itself.
    changeDraft({ happened: `${before} ${text}`.trim().slice(0, REPORT_LIMITS.text) })
    field.current?.focus()
  })
  const isHeld = voice.step.kind === 'recording' || voice.step.kind === 'writing'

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
      {canSend ? null : <p className="muted">{l(REPORT_TEXT.onlyFile)}</p>}
      <fieldset disabled={draft.isBusy}>
        <div className="poe2-compose">
          <div className="compose-box" data-dropping={isOver ? '' : undefined}>
            <textarea
              ref={field}
              rows={4}
              aria-label={l(REPORT_TEXT.happened)}
              placeholder={l(isOver ? REPORT_TEXT.dropHere : REPORT_TEXT.happened)}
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
            <button type="button" className="action" onClick={voice.start}>
              <Mic size={18} aria-hidden />
              {l(REPORT_TEXT.speak)}
            </button>
            <button
              type="button"
              className="action"
              disabled={draft.photos.length >= REPORT_LIMITS.images}
              onClick={() => picker.current?.click()}
            >
              <ImagePlus size={18} aria-hidden />
              {l(REPORT_TEXT.addPhoto)}
            </button>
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
        <div className="extra">
          {(['build', 'conversation'] as const).map((part) => (
            <label key={part} className="tick">
              <input
                type="checkbox"
                checked={draft[part]}
                onChange={(event) => changeDraft({ [part]: event.target.checked })}
              />
              {l(REPORT_TEXT[part])}
            </label>
          ))}
          <input
            type="text"
            className="signed"
            aria-label={l(REPORT_TEXT.name)}
            placeholder={l(REPORT_TEXT.name)}
            autoComplete="off"
            maxLength={REPORT_LIMITS.name}
            value={draft.name}
            onChange={(event) => changeDraft({ name: event.target.value })}
          />
        </div>
      </fieldset>
      <ReportActions canSend={canSend} isHeld={isHeld} onNotice={onNotice}>
        <button
          type="button"
          className="quiet"
          disabled={draft.isBusy || isHeld}
          onClick={() => {
            onNotice(null)
            void seeReport().then(onNotice)
          }}
        >
          {l(REPORT_TEXT.see)}
        </button>
      </ReportActions>
    </form>
  )
}
