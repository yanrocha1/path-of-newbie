import { DOCUMENT_LIMITS, type PageDocument } from '../../../../../shared/poe2/documents'
import { PageBody } from '../page/PageBody'
import { PageWith, type PageContext } from '../page/page-context'
import { partWord, type PagePart } from '../page/page-parts'
import type { PaintingId } from '../page/paintings'

/** The menu follows the page without a line of code: each part tells when it crosses a line a third
 *  of the way down, and its name lights meanwhile. An old browser only has the links. */
const STOPS = Array.from({ length: DOCUMENT_LIMITS.pieces }, (_, at) => at + 1)
export const MENU_RULES = `@supports (animation-timeline:view()) and (timeline-scope:--a){
.doc{timeline-scope:${STOPS.map((n) => `--part-${n}`).join(',')}}
${STOPS.map(
  (n) =>
    `:is(#tab-${n},#piece-${n}){view-timeline:--part-${n} block;view-timeline-inset:35% calc(65% - 1px)}` +
    `.doc-menu a[href$="-${n}"]{animation:doc-here linear;animation-timeline:--part-${n}}`
).join('\n')}
@keyframes doc-here{from,to{color:var(--poe2-text);box-shadow:inset 0 -2px var(--poe2-accent)}}
}`

const Menu = (props: { parts: readonly PagePart[]; context: PageContext }): React.JSX.Element => (
  <nav className="doc-menu" aria-label={props.context.t('docTabs')}>
    {props.parts.map((part) => (
      <a key={part.id} href={`#${part.id}`}>
        {partWord(part, props.context)}
      </a>
    ))}
  </nav>
)

/** The same page as in the app, to stand alone. */
export function DocumentFile(props: {
  page: PageDocument
  context: PageContext
  fallback: string
  madeOn: string
  art: PaintingId | null
}): React.JSX.Element {
  const { page, context } = props
  return (
    <PageWith value={context}>
      <main className="doc">
        <PageBody
          page={page}
          fallback={props.fallback}
          art={props.art}
          menu={(parts) => <Menu parts={parts} context={context} />}
        />
        <p className="doc-made">{props.madeOn}</p>
      </main>
    </PageWith>
  )
}
