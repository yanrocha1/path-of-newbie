import {
  canRead,
  MAX_ATTACHMENT_MB,
  MOST_ATTACHMENTS
} from '../../../../../shared/poe2/attachments'
import type { AiEntry } from '../../ai/ai-registry'
import { useText, type TextKey } from '../../i18n/use-text'
import type { AttachedFile, AttachProblem } from './attached-files'

const PROBLEMS: Record<AttachProblem['why'], TextKey> = {
  size: 'attachSize',
  count: 'attachCount',
  private: 'attachPrivate',
  failed: 'attachFailed',
  gone: 'attachGone',
  picture: 'attachPicture',
  'no-pictures': 'attachNoPictures'
}
const MOST_TOLD = 3

/** What was left out of the message, one line for each reason. */
export function AttachProblems({
  problems
}: {
  problems: readonly AttachProblem[]
}): React.JSX.Element | null {
  const { t } = useText()
  const reasons = [...new Set(problems.map(({ why }) => why))].slice(0, MOST_TOLD)
  return reasons.length === 0 ? null : (
    <div className="compose-problem" role="alert">
      {reasons.map((why) => (
        <p key={why}>
          {t(PROBLEMS[why], {
            name: problems
              .filter((one) => one.why === why)
              .map(({ name }) => name)
              .join(', '),
            n: why === 'size' ? MAX_ATTACHMENT_MB : MOST_ATTACHMENTS
          })}
        </p>
      ))}
    </div>
  )
}

/** Before it is sent: what this AI will not be able to see. */
export function UnreadNotice(props: {
  ai: AiEntry | undefined
  files: readonly AttachedFile[]
  hasPictures: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const { ai, files, hasPictures } = props
  if (!ai) {
    return null
  }
  const unread = files.filter(({ kept }) => kept && !canRead(ai.agent, kept.kind))
  const names = (all: readonly AttachedFile[]): string => all.map(({ name }) => name).join(', ')
  const pdfs = unread.filter(({ kept }) => kept?.kind === 'pdf')
  const others = unread.filter(({ kept }) => kept?.kind !== 'pdf')
  const isBlind = hasPictures && ai.account === 'free'
  return pdfs.length + others.length === 0 && !isBlind ? null : (
    <div className="compose-unread" role="status">
      {isBlind ? <p>{t('attachBlind')}</p> : null}
      {pdfs.length > 0 ? <p>{t('attachPdf', { name: names(pdfs), ai: ai.name })}</p> : null}
      {others.length > 0 ? <p>{t('attachUnread', { name: names(others) })}</p> : null}
    </div>
  )
}
