import { useEffect, useRef, useState } from 'react'
import { useShownCharacter } from '../build/shown-character'
import { askInConversation } from '../chat/ask-in-conversation'
import { useSayInConversation } from '../chat/say-in-conversation'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Icon, type IconName } from '../shell/Icon'
import { DocumentPage } from './DocumentPage'
import {
  readKept,
  removeDocument,
  showDocument,
  titleOf,
  type KeptDocument
} from './documents-store'
import { isWalkingByKeys } from './last-hand'
import { usePageWith } from './use-page-with'

function Tool(props: {
  icon: IconName
  label: string
  isAlone?: boolean
  onClick: (event: React.MouseEvent) => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={props.isAlone ? 'action docs-alone' : 'action'}
      title={props.label}
      aria-label={props.label}
      onClick={props.onClick}
    >
      <Icon name={props.icon} size={16} inherit />
      <span>{props.label}</span>
    </button>
  )
}

function useDownload(document: KeptDocument): {
  readonly download: () => void
  /** The name it was saved with, or that it was not. */
  readonly ended: string | false | null
} {
  const [ended, setEnded] = useState<string | false | null>(null)
  const { known } = usePageWith()
  const mine = useShownCharacter()
  const download = (): void => {
    setEnded(null)
    const { language, spoilers, art } = usePoe2Preferences.getState()
    // Its fonts and drawings are only read by who asks for a file.
    import('./file/save-document')
      .then(({ saveDocument }) => saveDocument(document, { language, spoilers, art, mine, known }))
      .then(setEnded)
      .catch((error: unknown) => {
        console.error('[poe2] the document was not saved', error)
        setEnded(false)
      })
  }
  return { download, ended }
}

/** One document on the screen, with what can be done to it over it. */
export function DocumentView({ document }: { document: KeptDocument }): React.JSX.Element {
  const { t } = useText()
  const back = useRef<HTMLButtonElement>(null)
  const tools = useRef<HTMLDivElement>(null)
  const { page } = readKept(document)
  const title =
    titleOf(document, usePoe2Preferences(({ spoilers }) => spoilers) ? null : '…') ??
    t('docUntitled')
  const isMaking = document.state === 'making'
  const isFailed = document.state === 'failed' || (page === null && !isMaking)
  const { download, ended } = useDownload(document)
  // Tab goes on from here for everyone; the ring is for whoever came by the keyboard.
  useEffect(() => (isWalkingByKeys() ? back : tools).current?.focus({ preventScroll: true }), [])
  const say = useSayInConversation()
  const ask = (): void => askInConversation(t('docAskChange', { title }))
  const goOn = (): void => say(t(page ? 'docAskContinue' : 'docAskAgain', { title }))
  return (
    <div className="docs-view">
      <div ref={tools} className="docs-tools" role="toolbar" aria-label={title} tabIndex={-1}>
        <button ref={back} type="button" className="docs-back" onClick={() => showDocument(null)}>
          <Icon name="undo" size={18} inherit />
          {t('back')}
        </button>
        {isMaking ? (
          <p className="docs-making" role="status">
            <Ember moving size={28} />
            {t('docMaking')}
          </p>
        ) : null}
        {isMaking || isFailed ? null : (
          <>
            <Tool icon="chat" label={t('docChange')} onClick={ask} />
            <Tool icon="download" label={t('docDownload')} onClick={download} />
          </>
        )}
        <Tool
          icon="trash"
          label={t('docRemove')}
          isAlone
          onClick={() => removeDocument(document.id)}
        />
      </div>
      <div className="docs-room">
        {ended === null ? null : (
          <p
            className="docs-notice"
            data-saved={ended !== false}
            role={ended === false ? 'alert' : 'status'}
          >
            {ended === false ? t('docNotSaved') : t('docSaved', { name: ended })}
          </p>
        )}
        {isFailed ? (
          <div className="docs-failed" role="status">
            <div>
              <h2>{t(page ? 'docStopped' : 'docFailed')}</h2>
              <p>{t(page ? 'docStoppedText' : 'docFailedText')}</p>
            </div>
            <button type="button" className="primary" onClick={goOn}>
              {t(page ? 'docContinue' : 'docTryAgain')}
            </button>
          </div>
        ) : null}
        {page ? (
          <DocumentPage
            id={document.id}
            page={page}
            pictures={document.pictures}
            isMaking={isMaking}
          />
        ) : isMaking ? (
          <div className="doc-coming" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        ) : null}
      </div>
    </div>
  )
}
