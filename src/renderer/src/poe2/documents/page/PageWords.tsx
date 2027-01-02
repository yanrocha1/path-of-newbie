import { createContext, useContext, useState } from 'react'
import { sayWords, type Span, type Words } from '../../../../../shared/poe2/documents'
import { openPage } from '../../browser/open-page'
import { useTipPiece } from '../../game-tip/use-tip-anchor'
import { Icon } from '../../shell/Icon'
import { tipOf, type KnownName } from './known-names'
import { usePage } from './page-context'

export function PageLink({ url, text }: { url: string; text: string }): React.JSX.Element {
  const { file } = usePage()
  const open = (event: React.MouseEvent): void => {
    if (event.button < 2) {
      event.preventDefault()
      openPage(url)
    }
  }
  return file ? (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow">
      {text}
    </a>
  ) : (
    <a href={url} title={url} onClick={open} onAuxClick={open}>
      {text}
    </a>
  )
}

function LiveName({ known }: { known: KnownName }): React.JSX.Element {
  const { t } = usePage()
  return (
    <span className="doc-name" {...useTipPiece(tipOf(known, t('rarityUnique')))}>
      {known.shown}
    </span>
  )
}

function Name({ text }: { text: string }): React.JSX.Element {
  const { known, file } = usePage()
  const found = known(text)
  if (!found) {
    return <>{text}</>
  }
  return file ? <b className="doc-name">{found.shown}</b> : <LiveName known={found} />
}

/** A hidden name opened in a title opens what goes with the title too. */
export const OpenAround = createContext<() => void>(() => {})

/** What tells the story stays out of the page until it is asked for. In the file it is not there at all. */
export function Spoiler(props: {
  label?: string
  onOpen?: () => void
  children: () => React.ReactNode
}): React.JSX.Element {
  const { t, spoilers, file } = usePage()
  const [shown, setShown] = useState(false)
  const openAround = useContext(OpenAround)
  const label = props.label ?? t('docSpoiler')
  const { onOpen = openAround } = props
  if (spoilers || shown) {
    return <>{props.children()}</>
  }
  return file ? (
    <span className="doc-spoiler">{label}</span>
  ) : (
    <button
      type="button"
      className="doc-spoiler"
      title={t('docSpoilerShow')}
      aria-label={`${label}. ${t('docSpoilerShow')}`}
      onClick={() => {
        setShown(true)
        onOpen()
      }}
    >
      <Icon name="locked" size={13} inherit />
      {label}
    </button>
  )
}

function One({ span }: { span: Span }): React.JSX.Element {
  switch (span.kind) {
    case 'text':
      return <>{span.text}</>
    case 'strong':
      return <strong>{span.text}</strong>
    case 'name':
      return <Name text={span.text} />
    case 'link':
      return <PageLink url={span.url} text={span.text} />
    case 'spoiler':
      return <Spoiler>{() => <PageWords words={span.spans} />}</Spoiler>
  }
}

/** The words of the AI, always as words: each part is drawn by us. */
export function PageWords({ words }: { words: Words }): React.JSX.Element {
  return (
    <>
      {words.map((span, at) => (
        <One key={at} span={span} />
      ))}
    </>
  )
}

export function Paragraphs(props: {
  of: readonly Words[]
  className?: string
}): React.JSX.Element | null {
  return (
    <>
      {props.of.map((words, at) => (
        <p key={at} className={props.className}>
          <PageWords words={words} />
        </p>
      ))}
    </>
  )
}

/** Small and quiet, beside what the AI did not confirm. */
export function Unsure({ on }: { on: boolean }): React.JSX.Element | null {
  const { t } = usePage()
  return on ? <span className="doc-unsure">{t('docUnsure')}</span> : null
}

/** What the app knows by the name an entry has, when the name is all there is in it. */
export function useKnownTitle(title: Words): KnownName | null {
  const { known } = usePage()
  return title.length === 1 && title[0]!.kind !== 'spoiler' && title[0]!.kind !== 'link'
    ? known(sayWords(title, null))
    : null
}
