import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ArrowUp, Mic, Square } from 'lucide-react'
import { NativeChatAttachButton } from '@/components/native-chat/composer/controls/NativeChatAttachButton'
import { NativeChatComposerPrimaryButton } from '@/components/native-chat/composer/controls/NativeChatComposerPrimaryButton'
import {
  acceptNativeChatPromptSuggestion,
  insertNativeChatPromptSuggestion
} from '@/components/native-chat/composer/editor/native-chat-prompt-suggestion-accept'
import { NativeChatPromptSuggestionBadge } from '@/components/native-chat/composer/editor/NativeChatPromptSuggestionBadge'
import { NativeChatImageAttachmentPreview } from '@/components/native-chat/attachments/chips/NativeChatImageAttachmentPreview'
import type { NativeChatComposerInput } from '@/components/native-chat/composer/editor/native-chat-composer-input'
import { Button } from '@/components/ui/button'
import type { AiEntry } from '../../ai/ai-registry'
import { useText } from '../../i18n/use-text'
import {
  attach,
  filesInPaste,
  removeAttachedFile,
  takeOutMissing,
  takeReturnedFiles,
  useAttachedFiles,
  type AttachProblem
} from './attached-files'
import { AttachedFiles } from './AttachedFiles'
import { AttachProblems, UnreadNotice } from './AttachNotes'
import { takesFiles, useDragging } from './dropped-files'
import { removePrint, usePrints } from './prints'
import { useVoice } from '../voice/use-voice'
import { VoiceBar } from '../voice/VoiceBar'
import '../../styles/poe2-compose.css'

/** A plain field keeps its own text while an accent or a word is being composed. */
const neverComposing = (): boolean => false
const NO_PROBLEMS: readonly AttachProblem[] = []

/** Where the person writes, the same before and during a conversation. Orca's controls around a
 *  plain field: nothing typed in it is ever a command. */
export function ComposeField(props: {
  /** Whose files and pictures these are. */
  scope: string
  /** Who will read them; none before one was chosen. */
  ai?: AiEntry
  value: string
  onChange: (value: string) => void
  onSend: () => void
  /** What the person may send next, faint in the empty field: Tab or a click writes it there. */
  next?: { text: string; onTaken: () => void }
  /** False keeps the text and only holds sending. */
  canSend: boolean
  /** Why it cannot be sent yet: one line, said to whoever tries. */
  why?: string
  /** Set while the AI answers: Stop keeps its place, and what is sent now waits in the queue. */
  stop?: { run: (() => void) | undefined }
  /** While the first message leaves: closed for a moment, and the cursor stays where it is. */
  holding?: boolean
  inputRef?: RefObject<HTMLTextAreaElement | null>
  acceptsPrints?: boolean
  /** The AI, its model, effort and how full the conversation is; beside the send button. */
  options?: ReactNode
  /** The person's own phrases; nothing for who has none. */
  asks?: ReactNode
  /** The shield: how much the AI may do; beside the attach button. */
  access?: ReactNode
  /** Above the field: what the AI will read with the question. */
  note?: ReactNode
  /** Below the field: the account and its limits. */
  footer?: ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { scope, value, canSend, why, stop, acceptsPrints = true } = props
  const prints = usePrints(scope)
  const files = useAttachedFiles(scope)
  const isOver = useDragging((state) => state.over)
  const [problems, setProblems] = useState(NO_PROBLEMS)
  /** Whether the files are being looked for on the disk, just before they leave. */
  const isChecking = useRef(false)
  const now = useRef({ scope, onSend: props.onSend })
  useEffect(() => {
    now.current = { scope, onSend: props.onSend }
  })
  /** The reason last given, so another one waits for the next try. */
  const [told, setTold] = useState<string>()
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  const voice = useVoice((text) => {
    const before = latest.current.trimEnd()
    // To be read and changed first: it never sends itself.
    props.onChange(before ? `${before} ${text}` : text)
    props.inputRef?.current?.focus()
  })
  const picker = useRef<HTMLInputElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const written =
    (value.trim() !== '' || prints.length > 0 || files.length > 0) &&
    !prints.some((print) => print.pending) &&
    !files.some(({ kept }) => kept === null)
  const ready = written && canSend
  const isFree = value === '' && prints.length + files.length === 0 && voice.step.kind === 'off'
  const next = isFree && !props.holding ? props.next : undefined
  /** This plain field, as Orca's own acceptance writes in a field. */
  const target = (field: HTMLTextAreaElement): NativeChatComposerInput =>
    Object.assign(field, {
      insertText: (text: string): void => {
        next?.onTaken()
        // Goes through the browser, so the person's own undo still works.
        if (!document.execCommand?.('insertText', false, text)) {
          props.onChange(text)
        }
      }
    })
  const explains = written && !canSend && why !== undefined
  const send = (): void => {
    if (explains) {
      setTold(why)
    } else if (ready) {
      setTold(undefined)
      setProblems(NO_PROBLEMS)
      if (files.length === 0 && prints.length === 0) {
        props.onSend()
      } else if (!isChecking.current) {
        isChecking.current = true
        void takeOutMissing(scope)
          .then((gone) => {
            if (now.current.scope !== scope) {
              // Another conversation is here by now, and what is written in it was not sent.
              return
            }
            if (gone.length > 0) {
              setProblems(gone)
            } else {
              now.current.onSend()
            }
          })
          .finally(() => (isChecking.current = false))
      }
    }
  }
  const add = (added: readonly File[]): void => {
    setProblems(NO_PROBLEMS)
    void attach(scope, added, acceptsPrints).then(setProblems)
  }
  const addDropped = useEffectEvent(add)
  const isTaking = !props.holding
  useEffect(() => (isTaking ? takesFiles((dropped) => addDropped(dropped)) : undefined), [isTaking])
  useEffect(() => void takeReturnedFiles(scope), [scope, value])
  return (
    <form
      className="poe2-compose"
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      {props.note ? <div className="compose-note">{props.note}</div> : null}
      <AttachProblems problems={problems} />
      <UnreadNotice ai={props.ai} files={files} hasPictures={prints.length > 0} />
      {told !== undefined && told === why && !canSend ? (
        <p className="compose-problem" role="alert">
          {told}
        </p>
      ) : null}
      <div className="compose-box" data-dropping={isOver && isTaking ? '' : undefined}>
        {isOver && isTaking ? <p className="compose-drop">{t('attachDrop')}</p> : null}
        {prints.length + files.length > 0 ? (
          <div className="compose-prints">
            {prints.map((print) => (
              <NativeChatImageAttachmentPreview
                key={print.id}
                attachment={print}
                onRemove={(id) => removePrint(scope, id)}
              />
            ))}
            <AttachedFiles files={files} onRemove={removeAttachedFile} />
          </div>
        ) : null}
        <div ref={words} className="compose-words">
          <textarea
            ref={props.inputRef}
            rows={1}
            aria-label={t('askAi')}
            placeholder={next?.text ?? t('askAi')}
            value={value}
            readOnly={props.holding}
            onChange={(event) => props.onChange(event.target.value)}
            onPaste={(event) => {
              const pasted = filesInPaste(event.clipboardData)
              if (pasted.length > 0 && !props.holding) {
                event.preventDefault()
                add(pasted)
              }
            }}
            onKeyDown={(event) => {
              if (
                acceptNativeChatPromptSuggestion(
                  event,
                  next?.text,
                  target(event.currentTarget),
                  neverComposing
                )
              ) {
                return
              }
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                send()
              }
            }}
          />
          {next ? (
            <NativeChatPromptSuggestionBadge
              suggestion={next.text}
              onAccept={() => {
                const field = words.current?.querySelector('textarea')
                insertNativeChatPromptSuggestion(next.text, field ? target(field) : null)
              }}
            />
          ) : null}
        </div>
        {voice.step.kind === 'off' ? null : <VoiceBar voice={voice} />}
        <div className="compose-tools" hidden={voice.step.kind !== 'off'}>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              add([...(event.target.files ?? [])])
              event.target.value = ''
            }}
          />
          <NativeChatAttachButton
            disabled={props.holding}
            onAttach={() => picker.current?.click()}
          />
          {props.access}
          {props.asks}
          <span className="compose-space" />
          {props.options}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="compose-mic"
            aria-label={t('voiceSpeak')}
            title={t('voiceSpeak')}
            disabled={props.holding}
            onClick={voice.start}
          >
            <Mic className="size-4" />
          </Button>
          {stop && !written ? null : (
            <NativeChatComposerPrimaryButton
              aria-label={t(stop ? 'sendNext' : 'send')}
              title={t(stop ? 'sendNext' : 'send')}
              // Still there to press, looking off: the press says what is missing.
              disabled={!ready && !explains}
              aria-disabled={!ready}
              onClick={send}
            >
              <ArrowUp className="size-4" />
            </NativeChatComposerPrimaryButton>
          )}
          {stop ? (
            <NativeChatComposerPrimaryButton
              // One thing stands out: with something written, that is Send.
              variant={written ? 'outline' : 'composer-primary'}
              aria-label={t('stop')}
              title={t('stop')}
              disabled={!stop.run}
              onClick={stop.run}
            >
              <Square className="size-3 fill-current" />
            </NativeChatComposerPrimaryButton>
          ) : null}
        </div>
      </div>
      {props.footer ? <div className="compose-footer">{props.footer}</div> : null}
    </form>
  )
}
