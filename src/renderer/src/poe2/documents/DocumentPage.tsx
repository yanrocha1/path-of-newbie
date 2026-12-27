import { useLayoutEffect, useRef } from 'react'
import type { DocumentTab, PageDocument } from '../../../../shared/poe2/documents'
import { ClassArt } from '../art/ClassArt'
import { classNameId } from '../../../../shared/poe2/class-names'
import { useShownCharacter } from '../build/shown-character'
import { DocumentTabs, hiddenTabName } from './DocumentTabs'
import { rememberPlace, useDocuments } from './documents-store'
import { PageOpening, PageSources } from './page/PageOpening'
import { PagePieces } from './page/PagePieces'
import { PageWith } from './page/page-context'
import { Paragraphs, Spoiler } from './page/PageWords'
import { usePageWith } from './use-page-with'
import '../styles/poe2-document.css'

/** What is still coming takes its place, so the page does not end in the middle of nothing. */
function Coming(): React.JSX.Element {
  return (
    <div className="doc-coming" aria-hidden="true">
      <i />
      <i />
      <i />
    </div>
  )
}

function TabBody(props: { tab: DocumentTab; isComing: boolean }): React.JSX.Element {
  const { tab, isComing } = props
  return (
    <>
      <Paragraphs of={tab.about} className="doc-lead" />
      <PagePieces pieces={tab.pieces}>{isComing ? <Coming /> : null}</PagePieces>
    </>
  )
}

/** The page of a document. What holds it is what scrolls. */
export function DocumentPage(props: {
  id: string
  page: PageDocument
  isMaking: boolean
}): React.JSX.Element {
  const { id, page, isMaking } = props
  const context = usePageWith()
  const { t, spoilers } = context
  const mine = useShownCharacter()
  const kept = useDocuments((state) => state.places[id])
  const tab = page.tabs.find((one) => one.id === kept?.tab) ?? page.tabs[0] ?? null
  const shown = tab?.id ?? ''
  const article = useRef<HTMLElement>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const isHidden = (one: DocumentTab): boolean => one.spoiler && !spoilers

  // Each tab opens where it was left; the first time, at its own top, with the tabs in sight.
  useLayoutEffect(() => {
    const element = article.current?.parentElement
    if (!element) {
      return
    }
    element.scrollTop = useDocuments.getState().places[id]?.tops[shown] ?? 0
    const remember = (): void =>
      rememberPlace(id, (place) => ({
        ...place,
        tops: { ...place.tops, [shown]: element.scrollTop }
      }))
    element.addEventListener('scrollend', remember)
    return () => element.removeEventListener('scrollend', remember)
  }, [id, shown])

  const open = (next: string): void => {
    const top = article.current?.parentElement?.scrollTop ?? 0
    const start = Math.min(top, anchor.current?.offsetTop ?? 0)
    rememberPlace(id, ({ tops }) => ({ tab: next, tops: { [next]: start, ...tops, [shown]: top } }))
  }
  const last = page.tabs.at(-1)
  return (
    <PageWith value={context}>
      <article ref={article} className="doc" aria-busy={isMaking}>
        <PageOpening
          page={page}
          fallback={t('docUntitled')}
          art={
            <ClassArt
              character={classNameId(page.className) ? { className: page.className } : mine}
            />
          }
        />
        {page.pieces.length > 0 ? (
          <PagePieces pieces={page.pieces}>{isMaking && !tab ? <Coming /> : null}</PagePieces>
        ) : isMaking && !tab ? (
          <Coming />
        ) : null}
        {tab ? (
          <>
            <div ref={anchor} />
            {page.tabs.length > 1 || isMaking ? (
              <DocumentTabs
                tabs={page.tabs}
                open={shown}
                prefix={id}
                label={t('docTabs')}
                isHidden={isHidden}
                nameOf={(one) => hiddenTabName(one, context)}
                onOpen={open}
              />
            ) : null}
            <div
              key={shown}
              id={`${id}-panel`}
              className="doc-panel"
              role="tabpanel"
              aria-labelledby={`${id}-${shown}`}
            >
              {isHidden(tab) ? (
                <Spoiler label={t('docSpoilerTab')}>
                  {() => <TabBody tab={tab} isComing={isMaking && tab === last} />}
                </Spoiler>
              ) : (
                <TabBody tab={tab} isComing={isMaking && tab === last} />
              )}
            </div>
          </>
        ) : null}
        {isMaking ? null : <PageSources page={page} />}
      </article>
    </PageWith>
  )
}
