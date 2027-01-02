import { useState } from 'react'
import type { DocumentTab } from '../../../../../shared/poe2/documents'
import { paintingOf, type PaintingId } from './paintings'
import { usePage } from './page-context'
import { isTabHidden, partName, type PagePart as Part } from './page-parts'
import { Backdrop } from './Backdrop'
import { PagePieces } from './PagePieces'
import { PageWords, Paragraphs, Spoiler, Unsure } from './PageWords'
import { usePicture, withRest } from './use-picture'

/** One part of the page, whole and in its place: nothing of it waits for a click but a spoiler. */
export function PagePart(props: {
  tab: DocumentTab
  part: Part
  /** In the app it goes before the names, which are the same in every document. */
  prefix?: string
  ground: PaintingId
  children?: React.ReactNode
}): React.JSX.Element {
  const { tab, part, prefix = '' } = props
  const context = usePage()
  const { t } = context
  const id = `${prefix}${part.id}`
  const [isOpened, setOpened] = useState(false)
  const isHidden = part.isHidden && !isOpened
  const painting = isHidden ? null : paintingOf(tab.picture)
  const { figure, rest } = usePicture(isHidden || painting ? null : tab.picture, isOpened)
  const about = <Paragraphs of={withRest(tab.about, rest)} className="doc-lead" />
  const inside = (): React.JSX.Element => (
    <PagePieces pieces={tab.pieces} ground={props.ground}>
      {props.children}
    </PagePieces>
  )
  return (
    <section
      id={id}
      className="doc-part"
      data-painted={painting && context.painting(painting) ? '' : undefined}
      tabIndex={-1}
      aria-labelledby={`${id}-name`}
    >
      <header className="doc-part-head">
        <Backdrop id={painting} />
        <div className="doc-words">
          <h2 id={`${id}-name`}>
            <span>
              <PageWords words={partName(part, context)} />
            </span>
            <Unsure on={tab.unsure} />
          </h2>
          {isHidden ? null : about}
        </div>
        {figure}
      </header>
      {isTabHidden(tab, context) ? (
        <Spoiler label={t('docSpoilerTab')} onOpen={() => setOpened(true)}>
          {inside}
        </Spoiler>
      ) : (
        inside()
      )}
    </section>
  )
}
