import { useState } from 'react'
import type {
  ComparePiece,
  DocumentTag,
  Entry,
  ListPiece,
  Piece,
  Words
} from '../../../../../shared/poe2/documents'
import { Icon } from '../../shell/Icon'
import { Backdrop } from './Backdrop'
import { paintingOf, type PaintingId } from './paintings'
import { KnownPicture } from './KnownPicture'
import { usePage } from './page-context'
import type { KnownName } from './known-names'
import { OpenAround, PageWords, Paragraphs, Spoiler, Unsure, useKnownTitle } from './PageWords'
import { usePicture, withRest, type Drawn } from './use-picture'

function Tags({ tags }: { tags: readonly DocumentTag[] }): React.JSX.Element {
  const { t } = usePage()
  return (
    <>
      {tags.map(({ kind, words }, at) => (
        <span key={at} className="doc-tag" data-kind={kind}>
          {kind === 'skip' ? <b>{t('docSkip')}</b> : words.length === 0 ? t('docBonus') : null}
          <PageWords words={words} />
        </span>
      ))}
    </>
  )
}

/** Where, what is won and the hint: the same three lines in every piece. */
function EntryFoot({ entry }: { entry: Entry }): React.JSX.Element {
  const { t } = usePage()
  return (
    <>
      {entry.where.length > 0 ? (
        <p className="doc-where">
          <b>{t('docWhere')}</b> <PageWords words={entry.where} />
        </p>
      ) : null}
      {entry.gain.length > 0 ? (
        <p className="doc-gain">
          <Icon name="new" size={14} inherit />
          <span>
            <PageWords words={entry.gain} />
          </span>
        </p>
      ) : null}
      {entry.hint.length > 0 ? (
        <p className="doc-hint">
          <b>{t('docHint')}</b> <PageWords words={entry.hint} />
        </p>
      ) : null}
    </>
  )
}

/** One line of a piece with its picture. What the person opens shows its picture too. */
type Opened = {
  readonly entry: Entry
  readonly figure: Drawn['figure']
  readonly isHidden: boolean
  readonly open: () => void
}
function useOpened(entry: Entry): Opened {
  const { spoilers } = usePage()
  const [isOpened, setOpened] = useState(false)
  const isHidden = entry.spoiler && !spoilers && !isOpened
  const { figure, rest } = usePicture(isHidden ? null : entry.picture, isOpened)
  return {
    entry: { ...entry, text: withRest(entry.text, rest) },
    figure,
    isHidden,
    open: () => setOpened(true)
  }
}

function EntryTitle({ of }: { of: Opened }): React.JSX.Element | null {
  const { entry, open } = of
  const { title, note, tags, unsure } = entry
  if (title.length + note.length + tags.length === 0 && !unsure) {
    return null
  }
  return (
    <h4>
      <span>
        <OpenAround value={open}>
          <PageWords words={title} />
        </OpenAround>
      </span>
      {note.length > 0 ? (
        <small>
          <PageWords words={note} />
        </small>
      ) : null}
      <Tags tags={tags} />
      <Unsure on={unsure} />
    </h4>
  )
}

function Hidden(props: { of: Opened; children: React.ReactNode }): React.JSX.Element {
  const { t } = usePage()
  return props.of.entry.spoiler ? (
    <Spoiler label={t('docSpoilerPart')} onOpen={props.of.open}>
      {() => props.children}
    </Spoiler>
  ) : (
    <>{props.children}</>
  )
}

/** The first item or gem a step speaks of: its drawing stands beside the words, asked for or not. */
function useNamedIn({ entry, isHidden }: Opened): KnownName | null {
  const { known } = usePage()
  if (isHidden) {
    return null
  }
  const spans = [entry.title, ...entry.text, entry.gain, entry.where, entry.hint].flat()
  return spans.reduce<KnownName | null>(
    (found, span) => found ?? (span.kind === 'name' ? known(span.text) : null),
    null
  )
}

function Step(props: { entry: Entry }): React.JSX.Element {
  const one = useOpened(props.entry)
  const { entry, figure, isHidden } = one
  const named = useNamedIn(one)
  const isSkipped = entry.tags.some(({ kind }) => kind === 'skip')
  return (
    <li data-skip={isSkipped || undefined}>
      <div>
        <Hidden of={one}>
          <EntryTitle of={one} />
          <Paragraphs of={entry.text} className="doc-do" />
          <EntryFoot entry={entry} />
        </Hidden>
      </div>
      {figure}
      {!entry.picture && named && !isHidden && !isSkipped ? <KnownPicture known={named} /> : null}
    </li>
  )
}

function Named(props: { entry: Entry }): React.JSX.Element {
  const one = useOpened(props.entry)
  const { entry, figure, isHidden } = one
  const known = useKnownTitle(entry.title)
  return (
    <li>
      {figure}
      {figure ? null : <KnownPicture known={isHidden ? null : known} />}
      <div>
        <Hidden of={one}>
          <EntryTitle of={one} />
          <Paragraphs of={entry.text} />
          <EntryFoot entry={entry} />
        </Hidden>
      </div>
    </li>
  )
}

/** The picture is the thing here; a name the app knows is enough to have one. */
function Tile(props: { entry: Entry }): React.JSX.Element {
  const known = useKnownTitle(props.entry.title)
  const picture =
    props.entry.picture ??
    (known && { from: 'name' as const, name: known.name, caption: [], spoiler: false })
  const one = useOpened({ ...props.entry, picture })
  const { entry, figure } = one
  return (
    <li>
      {figure}
      <div>
        <Hidden of={one}>
          <EntryTitle of={one} />
          <Paragraphs of={entry.text} />
          <EntryFoot entry={entry} />
        </Hidden>
      </div>
    </li>
  )
}

/** When, and what: the time stands apart on the line. */
function Moment(props: { entry: Entry }): React.JSX.Element {
  const one = useOpened(props.entry)
  const { entry, figure } = one
  return (
    <li>
      <Hidden of={one}>
        <p className="doc-when">
          <PageWords words={entry.note} />
        </p>
        <div>
          <EntryTitle of={{ ...one, entry: { ...entry, note: [] } }} />
          <Paragraphs of={entry.text} />
          <EntryFoot entry={entry} />
        </div>
      </Hidden>
      {figure}
    </li>
  )
}

function Plain(props: { entry: Entry }): React.JSX.Element {
  const one = useOpened(props.entry)
  const { entry, figure } = one
  return (
    <li>
      {figure}
      <Hidden of={one}>
        <EntryTitle of={one} />
        <Paragraphs of={entry.text} />
        <EntryFoot entry={entry} />
      </Hidden>
    </li>
  )
}

const ENTRY = {
  steps: Step,
  flow: Step,
  aside: Named,
  items: Named,
  cards: Plain,
  care: Plain,
  feature: Plain,
  band: Plain,
  gallery: Tile,
  timeline: Moment
} as const

const ORDERED: ReadonlySet<ListPiece['kind']> = new Set(['steps', 'flow', 'timeline'])

function List({ piece }: { piece: ListPiece }): React.JSX.Element | null {
  const { known } = usePage()
  const One = ENTRY[piece.kind]
  const rows = piece.entries.map((entry, at) => <One key={at} entry={entry} />)
  if (rows.length === 0) {
    return null
  }
  // Without a drawing in any of them there is no place to keep for one.
  const hasPictures =
    One === Named &&
    piece.entries.some(
      ({ title, spoiler, picture }) =>
        picture !== null ||
        (!spoiler && title.length === 1 && 'text' in title[0]! && known(title[0].text) !== null)
    )
  return ORDERED.has(piece.kind) ? (
    <ol data-count={rows.length}>{rows}</ol>
  ) : (
    <ul data-pictures={hasPictures || undefined}>{rows}</ul>
  )
}

/** With its drawing, when the name of an item or gem is all there is in it. */
function Head({ words }: { words: Words }): React.JSX.Element {
  const known = useKnownTitle(words)
  return (
    <>
      {known ? <KnownPicture known={known} /> : null}
      <PageWords words={words} />
    </>
  )
}

function Table({ piece }: { piece: ComparePiece }): React.JSX.Element {
  const { t } = usePage()
  return (
    <table>
      {piece.columns.length > 0 ? (
        <thead>
          <tr>
            {piece.columns.map((words, at) => (
              <th key={at} scope="col">
                <Head words={words} />
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {piece.rows.map((row, line) => (
          <tr key={line}>
            {row.spoiler ? (
              <td colSpan={row.cells.length}>
                <Spoiler label={t('docSpoilerPart')}>
                  {() =>
                    row.cells.map((words, at) => (
                      <span key={at} className="doc-cell">
                        <PageWords words={words} />
                      </span>
                    ))
                  }
                </Spoiler>
              </td>
            ) : (
              row.cells.map((words, at) =>
                at === 0 ? (
                  <th key={at} scope="row">
                    <Head words={words} />
                    <Unsure on={row.unsure} />
                  </th>
                ) : (
                  <td key={at}>
                    <PageWords words={words} />
                  </td>
                )
              )
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** These two are a picture with words, and not a list with a picture. */
const isShowy = ({ kind }: Piece): boolean => kind === 'feature' || kind === 'band'

export function PagePiece(props: {
  piece: Piece
  id?: string
  ground: PaintingId
}): React.JSX.Element {
  const { piece, id } = props
  const { t, spoilers } = usePage()
  const [isOpened, setOpened] = useState(false)
  const isHidden = piece.spoiler && !spoilers && !isOpened
  const painting = isHidden ? null : paintingOf(piece.picture)
  const isBehind = piece.kind === 'band' && painting !== null
  const { figure, rest } = usePicture(isHidden || isBehind ? null : piece.picture, isOpened)
  const title =
    piece.title.length > 0 ? (
      <PageWords words={piece.title} />
    ) : piece.kind === 'aside' ? (
      t('docAside')
    ) : piece.kind === 'care' ? (
      t('docCare')
    ) : null
  const inside = (): React.JSX.Element => (
    <>
      <Paragraphs of={withRest(piece.lead, rest)} className="doc-lead" />
      {isShowy(piece) ? null : figure}
      {piece.kind === 'compare' ? <Table piece={piece} /> : <List piece={piece} />}
    </>
  )
  const words = (
    <>
      {title ? (
        <h3>
          {piece.kind === 'care' ? <Icon name="alert" size={20} inherit /> : null}
          <span>{title}</span>
          <Unsure on={piece.unsure} />
        </h3>
      ) : null}
      {piece.spoiler ? (
        <Spoiler label={t('docSpoilerPart')} onOpen={() => setOpened(true)}>
          {inside}
        </Spoiler>
      ) : (
        inside()
      )}
    </>
  )
  return (
    <section id={id} className="doc-piece" data-kind={piece.kind} tabIndex={id ? -1 : undefined}>
      {piece.kind === 'band' ? <Backdrop id={painting ?? props.ground} /> : null}
      {isShowy(piece) ? <div className="doc-words">{words}</div> : words}
      {isShowy(piece) ? figure : null}
    </section>
  )
}

/** What not to forget stands beside the rest, and stays there while it is read. */
export function PagePieces(props: {
  pieces: readonly Piece[]
  /** What a painted band has behind it when nobody chose. */
  ground: PaintingId
  idOf?: (piece: Piece) => string | undefined
  children?: React.ReactNode
}): React.JSX.Element {
  const beside = props.pieces.filter(({ kind }) => kind === 'aside')
  const draw = (piece: Piece, at: number): React.JSX.Element => (
    <PagePiece key={at} piece={piece} id={props.idOf?.(piece)} ground={props.ground} />
  )
  const main = props.pieces.filter(({ kind }) => kind !== 'aside')
  return (
    <div className="doc-room" data-beside={(beside.length > 0 && main.length > 0) || undefined}>
      {main.length > 0 || props.children ? (
        <div className="doc-main">
          {main.map(draw)}
          {props.children}
        </div>
      ) : null}
      {beside.length > 0 ? <aside className="doc-beside">{beside.map(draw)}</aside> : null}
    </div>
  )
}
