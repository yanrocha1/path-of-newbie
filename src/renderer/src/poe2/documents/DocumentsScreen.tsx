import { useEffect, useMemo, useRef } from 'react'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useOpens } from '../motion/use-opens'
import { DocumentList } from './DocumentList'
import {
  documentsSeen,
  shownDocuments,
  titleOf,
  undoRemoving,
  useDocuments,
  type KeptDocument
} from './documents-store'
import { DocumentView } from './DocumentView'
import '../styles/poe2-documents.css'

/** For a few seconds, in place of asking before. */
function Removed({ leaving }: { leaving: readonly KeptDocument[] }): React.JSX.Element {
  const { t } = useText()
  const hidden = usePoe2Preferences(({ spoilers }) => spoilers) ? null : '…'
  const bar = useRef<HTMLDivElement>(null)
  useOpens(bar)
  const [only] = leaving
  return (
    <div ref={bar} className="docs-removed" role="status">
      <p>
        {leaving.length === 1 && only
          ? t('docRemoved', { name: titleOf(only, hidden) ?? t('docUntitled') })
          : t('docsRemoved', { n: leaving.length })}
      </p>
      <button type="button" className="secondary" onClick={undoRemoving}>
        {t('docUndo')}
      </button>
    </div>
  )
}

/** Everything the AI made for the person, in one place. */
export function DocumentsScreen(): React.JSX.Element {
  const all = useDocuments()
  const { documents, leaving, open, hasNews } = all
  const shown = useMemo(() => shownDocuments(all), [all])
  const one = shown.find(({ id }) => id === open)
  const head = useRef<HTMLHeadingElement>(null)
  const count = useRef(leaving.length)
  useEffect(() => {
    if (hasNews) {
      documentsSeen()
    }
  }, [hasNews])
  useEffect(() => {
    // The button pressed left with its document: the keyboard goes on from the title.
    if (leaving.length !== count.current && document.activeElement === document.body) {
      head.current?.focus({ preventScroll: true })
    }
    count.current = leaving.length
  }, [leaving])
  return (
    <div className="docs">
      {one ? (
        <DocumentView key={one.id} document={one} />
      ) : (
        <DocumentList documents={shown} headRef={head} />
      )}
      {leaving.length > 0 ? (
        <Removed leaving={documents.filter(({ id }) => leaving.includes(id))} />
      ) : null}
    </div>
  )
}
