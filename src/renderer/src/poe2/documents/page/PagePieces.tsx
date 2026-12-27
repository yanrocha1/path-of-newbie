import type {
  ComparePiece,
  DocumentTag,
  Entry,
  ListPiece,
  Piece
} from '../../../../../shared/poe2/documents'
import { Icon } from '../../shell/Icon'
import { KnownPicture } from './KnownPicture'
import { usePage } from './page-context'
import { PageWords, Paragraphs, Spoiler, Unsure, useKnownTitle } from './PageWords'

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

function EntryTitle({ entry }: { entry: Entry }): React.JSX.Element | null {
  const { title, note, tags, unsure } = entry
  if (title.length + note.length + tags.length === 0 && !unsure) {
    return null
  }
  return (
    <h4>
      <span>
        <PageWords words={title} />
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

function Hidden(props: { entry: Entry; children: React.ReactNode }): React.JSX.Element {
  const { t } = usePage()
  return props.entry.spoiler ? (
    <Spoiler label={t('docSpoilerPart')}>{() => props.children}</Spoiler>
  ) : (
    <>{props.children}</>
  )
}

function Step({ entry }: { entry: Entry }): React.JSX.Element {
  const isSkipped = entry.tags.some(({ kind }) => kind === 'skip')
  return (
    <li data-skip={isSkipped || undefined}>
      <div>
        <Hidden entry={entry}>
          <EntryTitle entry={entry} />
          <Paragraphs of={entry.text} className="doc-do" />
          <EntryFoot entry={entry} />
        </Hidden>
      </div>
    </li>
  )
}

function Named({ entry }: { entry: Entry }): React.JSX.Element {
  const known = useKnownTitle(entry.title)
  return (
    <li>
      <KnownPicture known={entry.spoiler ? null : known} />
      <div>
        <Hidden entry={entry}>
          <EntryTitle entry={entry} />
          <Paragraphs of={entry.text} />
          <EntryFoot entry={entry} />
        </Hidden>
      </div>
    </li>
  )
}

function Plain({ entry }: { entry: Entry }): React.JSX.Element {
  return (
    <li>
      <Hidden entry={entry}>
        <EntryTitle entry={entry} />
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
  care: Plain
} as const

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
      ({ title, spoiler }) =>
        !spoiler && title.length === 1 && 'text' in title[0]! && known(title[0].text) !== null
    )
  return piece.kind === 'steps' || piece.kind === 'flow' ? (
    <ol data-count={rows.length}>{rows}</ol>
  ) : (
    <ul data-pictures={hasPictures || undefined}>{rows}</ul>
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
                <PageWords words={words} />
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
                    <PageWords words={words} />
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

export function PagePiece({ piece }: { piece: Piece }): React.JSX.Element {
  const { t } = usePage()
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
      <Paragraphs of={piece.lead} className="doc-lead" />
      {piece.kind === 'compare' ? <Table piece={piece} /> : <List piece={piece} />}
    </>
  )
  return (
    <section className="doc-piece" data-kind={piece.kind}>
      {title ? (
        <h3>
          {piece.kind === 'care' ? <Icon name="alert" size={20} inherit /> : null}
          <span>{title}</span>
          <Unsure on={piece.unsure} />
        </h3>
      ) : null}
      {piece.spoiler ? <Spoiler label={t('docSpoilerPart')}>{inside}</Spoiler> : inside()}
    </section>
  )
}

/** What not to forget stands beside the rest, and stays there while it is read. */
export function PagePieces(props: {
  pieces: readonly Piece[]
  children?: React.ReactNode
}): React.JSX.Element {
  const beside = props.pieces.filter(({ kind }) => kind === 'aside')
  const main = props.pieces.filter(({ kind }) => kind !== 'aside')
  return (
    <div className="doc-room" data-beside={(beside.length > 0 && main.length > 0) || undefined}>
      {main.length > 0 || props.children ? (
        <div className="doc-main">
          {main.map((piece, at) => (
            <PagePiece key={at} piece={piece} />
          ))}
          {props.children}
        </div>
      ) : null}
      {beside.length > 0 ? (
        <aside className="doc-beside">
          {beside.map((piece, at) => (
            <PagePiece key={at} piece={piece} />
          ))}
        </aside>
      ) : null}
    </div>
  )
}
