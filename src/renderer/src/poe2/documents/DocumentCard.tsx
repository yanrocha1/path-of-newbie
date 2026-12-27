import { readWords, sayWords, type DocumentReceipt } from '../../../../shared/poe2/documents'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import {
  openDocument,
  readKept,
  titleOf,
  undoRemoving,
  undoWriting,
  useDocuments
} from './documents-store'
import { SUBJECT } from './page/PageOpening'
import '../styles/poe2-document-card.css'

/** What the conversation shows of a page: its name and the way to it. `title` is the one it had when
 *  the answer was written, for when the page itself is no longer there. */
export function DocumentCard(props: DocumentReceipt): React.JSX.Element {
  const { id, title, stamp } = props
  const { t } = useText()
  const kept = useDocuments(({ documents, leaving }) =>
    leaving.includes(id) ? undefined : documents.find((one) => one.id === id)
  )
  const isLeaving = useDocuments(({ leaving }) => leaving.includes(id))
  const hidden = usePoe2Preferences(({ spoilers }) => spoilers) ? null : '…'
  const name =
    (kept && titleOf(kept, hidden)) || sayWords(readWords(title), hidden) || t('docUntitled')
  const icon = kept ? SUBJECT[readKept(kept).page?.subject ?? 'other'].icon : 'documents'
  const said = !kept
    ? t('docCardGone')
    : kept.state === 'making'
      ? t('docMaking')
      : kept.state === 'failed'
        ? t(readKept(kept).page ? 'docStopped' : 'docFailed')
        : null
  return (
    <div className="doc-card" data-state={kept?.state ?? 'gone'} role="group" aria-label={name}>
      {kept?.state === 'making' ? <Ember moving size={26} /> : <Icon name={icon} inherit={!kept} />}
      <span>
        <b>{name}</b>
        {said ? <small role="status">{said}</small> : null}
      </span>
      {isLeaving ? (
        <button type="button" onClick={undoRemoving}>
          {t('docBringBack')}
        </button>
      ) : null}
      {kept?.undo?.stamps.includes(stamp) && kept.state !== 'making' ? (
        <button type="button" onClick={() => undoWriting(kept)}>
          {t('docUndo')}
        </button>
      ) : null}
      {kept ? (
        <button type="button" onClick={() => openDocument(id)}>
          {t('openPage')}
        </button>
      ) : null}
    </div>
  )
}

/** The pages of one answer, each once. */
export function DocumentCards({
  made
}: {
  made: readonly DocumentReceipt[]
}): React.JSX.Element | null {
  return made.length === 0 ? null : (
    <div className="doc-cards">
      {made.map((one) => (
        <DocumentCard key={one.id} {...one} />
      ))}
    </div>
  )
}
