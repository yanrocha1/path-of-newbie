import type { PageDocument } from '../../../../../shared/poe2/documents'
import { usePage } from './page-context'
import { partsOf, pieceIdIn, type PagePart as Part } from './page-parts'
import { PageOpening, PageSources } from './PageOpening'
import { PagePart } from './PagePart'
import { PagePieces } from './PagePieces'
import { SUBJECT_PAINTING, type PaintingId } from './paintings'

/** The whole document, one part under the other: the same in the app and in the file. */
export function PageBody(props: {
  page: PageDocument
  fallback: string
  art: PaintingId | null
  /** Goes before the names of the parts. */
  prefix?: string
  menu: (parts: readonly Part[]) => React.ReactNode
  /** Takes the place of what the AI is still writing. */
  coming?: React.ReactNode
}): React.JSX.Element {
  const { page, prefix = '', coming = null } = props
  const parts = partsOf(page, usePage())
  const ground = SUBJECT_PAINTING[page.subject]
  const idOf = (piece: PageDocument['pieces'][number]): string | undefined => {
    const id = pieceIdIn(page, piece)
    return id && `${prefix}${id}`
  }
  const last = page.tabs.at(-1)
  const menu = parts.length > 1 ? props.menu(parts) : null
  return (
    <>
      <PageOpening page={page} fallback={props.fallback} art={props.art} />
      {page.tabs.length === 0 ? menu : null}
      {page.pieces.length > 0 || (coming && !last) ? (
        <div className="doc-part">
          <PagePieces pieces={page.pieces} ground={ground} idOf={idOf}>
            {last ? null : coming}
          </PagePieces>
        </div>
      ) : null}
      {page.tabs.length > 0 ? menu : null}
      {page.tabs.map((tab, at) => (
        <PagePart key={tab.id} tab={tab} part={parts[at]!} prefix={prefix} ground={ground}>
          {tab === last ? coming : null}
        </PagePart>
      ))}
      {coming ? null : <PageSources page={page} />}
    </>
  )
}
