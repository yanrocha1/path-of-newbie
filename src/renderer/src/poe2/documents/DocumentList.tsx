import { useMemo, useState } from 'react'
import { classNameId } from '../../../../shared/poe2/class-names'
import { sayWords } from '../../../../shared/poe2/documents'
import { fold } from '../../../../shared/poe2/documents/document-names'
import { artFor, artUrl } from '../art/class-art'
import { useShownCharacter } from '../build/shown-character'
import { useSayInConversation } from '../chat/say-in-conversation'
import { useText, type Poe2Texts, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { readKept, removeDocument, showDocument, type KeptDocument } from './documents-store'
import { SUBJECT } from './page/PageOpening'

/** With fewer than this the eye finds it faster than the hand writes. */
const SEARCH_FROM = 9

const EXAMPLES = [
  'docExampleCampaign',
  'docExampleCraft',
  'docExampleBuy'
] as const satisfies readonly TextKey[]

function sayDay(date: string, { t, day }: Poe2Texts): string {
  const days = (new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000
  return Math.round(days) === 0
    ? t('docToday')
    : Math.round(days) === 1
      ? t('docYesterday')
      : day(date)
}

type Said = {
  readonly document: KeptDocument
  readonly title: string
  readonly about: string
  readonly className: string
  readonly subject: keyof typeof SUBJECT
}

function sayDocument(document: KeptDocument, { t }: Poe2Texts, spoilers: boolean): Said {
  const hidden = spoilers ? null : t('docSpoiler')
  const { page } = readKept(document)
  const about =
    document.state === 'making'
      ? t('docMaking')
      : document.state === 'failed' || !page
        ? t(page ? 'docStopped' : 'docFailed')
        : sayWords(page.about, hidden)
  return {
    document,
    title: (page && sayWords(page.title, hidden)) || t('docUntitled'),
    about,
    className: page?.className ?? '',
    subject: page?.subject ?? 'other'
  }
}

function RemoveButton({ said }: { said: Said }): React.JSX.Element {
  const { t } = useText()
  return (
    <button
      type="button"
      className="docs-remove"
      title={t('docRemove')}
      aria-label={t('docRemoveOne', { name: said.title })}
      onClick={() => removeDocument(said.document.id)}
    >
      <Icon name="trash" size={18} inherit />
    </button>
  )
}

function DocumentSign({ said }: { said: Said }): React.JSX.Element {
  return (
    <span className="docs-sign" data-state={said.document.state} aria-hidden="true">
      {said.document.state === 'making' ? (
        <Ember moving size={30} />
      ) : (
        <Icon
          name={said.document.state === 'failed' ? 'alert' : SUBJECT[said.subject].icon}
          inherit
        />
      )}
    </span>
  )
}

/** The last one made, larger than the others. */
function Newest({ said }: { said: Said }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const choice = usePoe2Preferences((state) => state.art)
  const mine = useShownCharacter()
  const id = artFor(choice, classNameId(said.className) ? { className: said.className } : mine)
  const url = id && artUrl(id)
  return (
    <article className="docs-newest">
      {url ? (
        <div
          className="docs-art"
          style={{ '--art': `url("${url}")` } as React.CSSProperties}
          aria-hidden="true"
        />
      ) : null}
      <button type="button" className="docs-open" onClick={() => showDocument(said.document.id)}>
        <small>
          <DocumentSign said={said} />
          {t(SUBJECT[said.subject].label)} · {sayDay(said.document.madeAt, texts)}
        </small>
        <b>{said.title}</b>
        <span>{said.about}</span>
      </button>
      <RemoveButton said={said} />
    </article>
  )
}

function Row({ said }: { said: Said }): React.JSX.Element {
  const texts = useText()
  return (
    <li>
      <button type="button" className="docs-open" onClick={() => showDocument(said.document.id)}>
        <DocumentSign said={said} />
        <span>
          <b>{said.title}</b>
          <small>{said.about}</small>
        </span>
        <time dateTime={said.document.madeAt}>{sayDay(said.document.madeAt, texts)}</time>
      </button>
      <RemoveButton said={said} />
    </li>
  )
}

function NoDocuments(): React.JSX.Element {
  const { t } = useText()
  const say = useSayInConversation()
  return (
    <div className="docs-none">
      <p>{t('docNone')}</p>
      <div>
        {EXAMPLES.map((key) => (
          <button key={key} type="button" onClick={() => say(t(key))}>
            <span>{t(key)}</span>
            <Icon name="arrow" size={18} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function DocumentList(props: {
  documents: readonly KeptDocument[]
  headRef: React.RefObject<HTMLHeadingElement | null>
}): React.JSX.Element {
  const { documents } = props
  const texts = useText()
  const { t } = texts
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const [search, setSearch] = useState('')
  const said = useMemo(
    () => documents.map((one) => sayDocument(one, texts, spoilers)),
    [documents, texts, spoilers]
  )
  const hasSearch = documents.length >= SEARCH_FROM
  const asked = hasSearch ? fold(search) : ''
  const found = asked === '' ? said : said.filter(({ title }) => fold(title).includes(asked))
  // Looking for one by its name, the newest is one like the others.
  const newest = asked === '' ? found[0] : undefined
  const others = newest ? found.slice(1) : found
  return (
    <div className="docs-list">
      <header>
        <h1 ref={props.headRef} tabIndex={-1}>
          {t('documents')}
        </h1>
        {hasSearch ? (
          <label className="docs-search">
            <Icon name="find" size={16} inherit />
            <input
              type="search"
              value={search}
              placeholder={t('docSearch')}
              aria-label={t('docSearch')}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        ) : null}
      </header>
      {documents.length === 0 ? <NoDocuments /> : null}
      {newest ? <Newest said={newest} /> : null}
      {others.length > 0 ? (
        <ul>
          {others.map((one) => (
            <Row key={one.document.id} said={one} />
          ))}
        </ul>
      ) : null}
      {asked !== '' && found.length === 0 ? (
        <p className="muted" role="status">
          {t('docNotFound')}
        </p>
      ) : null}
    </div>
  )
}
