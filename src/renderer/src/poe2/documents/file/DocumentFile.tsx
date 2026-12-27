import {
  DOCUMENT_LIMITS,
  type DocumentTab,
  type PageDocument
} from '../../../../../shared/poe2/documents'
import { PageOpening, PageSources } from '../page/PageOpening'
import { PagePieces } from '../page/PagePieces'
import { PageWith, type PageContext } from '../page/page-context'
import { PageWords, Paragraphs, Spoiler } from '../page/PageWords'
import { hiddenTabName } from '../DocumentTabs'

/** The tabs work without a line of code: one is chosen, and the sheet shows what goes with it. */
export const TAB_RULES = Array.from({ length: DOCUMENT_LIMITS.tabs }, (_, at) => at + 1)
  .map(
    (n) =>
      `.doc:has(#tab-${n}:checked) [data-tab="tab-${n}"]{display:block}` +
      `.doc:has(#tab-${n}:checked) [for="tab-${n}"]{color:var(--poe2-hot);box-shadow:inset 0 -2px var(--poe2-accent)}` +
      `.doc:has(#tab-${n}:focus-visible) [for="tab-${n}"]{outline:2px solid var(--poe2-focus);outline-offset:-4px}`
  )
  .join('\n')

function TabBody({ tab }: { tab: DocumentTab }): React.JSX.Element {
  return (
    <>
      <Paragraphs of={tab.about} className="doc-lead" />
      <PagePieces pieces={tab.pieces} />
    </>
  )
}

/** The same page as in the app, to stand alone. */
export function DocumentFile(props: {
  page: PageDocument
  context: PageContext
  fallback: string
  madeOn: string
  art: string | null
}): React.JSX.Element {
  const { page, context, art } = props
  const { t, spoilers } = context
  const isHidden = (tab: DocumentTab): boolean => tab.spoiler && !spoilers
  return (
    <PageWith value={context}>
      <main className="doc">
        <PageOpening
          page={page}
          fallback={props.fallback}
          art={
            art ? (
              <div
                className="class-art"
                style={{ '--art': `url("${art}")` } as React.CSSProperties}
                aria-hidden="true"
              />
            ) : null
          }
        />
        {page.pieces.length > 0 ? <PagePieces pieces={page.pieces} /> : null}
        {page.tabs.length > 0 ? (
          <fieldset>
            <legend>{t('docTabs')}</legend>
            {page.tabs.map((tab, at) => (
              <input key={tab.id} type="radio" name="tab" id={tab.id} defaultChecked={at === 0} />
            ))}
            {page.tabs.length > 1 ? (
              <div className="doc-tabs">
                {page.tabs.map((tab) => (
                  <label key={tab.id} htmlFor={tab.id}>
                    {isHidden(tab) || tab.name.length === 0 ? (
                      hiddenTabName(tab, context)
                    ) : (
                      <PageWords words={tab.name} />
                    )}
                  </label>
                ))}
              </div>
            ) : null}
            {page.tabs.map((tab) => (
              <div key={tab.id} className="doc-panel" data-tab={tab.id}>
                {isHidden(tab) ? (
                  <Spoiler label={t('docSpoilerTab')}>{() => <TabBody tab={tab} />}</Spoiler>
                ) : (
                  <TabBody tab={tab} />
                )}
              </div>
            ))}
          </fieldset>
        ) : null}
        <PageSources page={page} />
        <p className="doc-made">{props.madeOn}</p>
      </main>
    </PageWith>
  )
}
