import { useLayoutEffect, useMemo, useRef } from 'react'
import type { KeptDocument, PageDocument } from '../../../../shared/poe2/documents'
import { artFor } from '../art/class-art'
import { useShownCharacter } from '../build/shown-character'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { classNameId } from '../../../../shared/poe2/class-names'
import { DocumentMenu } from './DocumentMenu'
import { rememberPlace, useDocuments } from './documents-store'
import { PageBody } from './page/PageBody'
import { PageWith } from './page/page-context'
import { usePageWith } from './use-page-with'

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

/** The page of a document. What holds it is what scrolls. */
export function DocumentPage(props: {
  id: string
  page: PageDocument
  pictures?: KeptDocument['pictures']
  isMaking: boolean
}): React.JSX.Element {
  const { id, page, pictures, isMaking } = props
  const common = usePageWith()
  const context = useMemo(
    () => ({ ...common, own: (name: string) => pictures?.[name] ?? null }),
    [common, pictures]
  )
  const { t } = context
  const mine = useShownCharacter()
  const choice = usePoe2Preferences((state) => state.art)
  const article = useRef<HTMLElement>(null)

  // Each document opens where it was left.
  useLayoutEffect(() => {
    const element = article.current?.parentElement
    if (!element) {
      return
    }
    element.scrollTop = useDocuments.getState().places[id] ?? 0
    const remember = (): void => rememberPlace(id, element.scrollTop)
    element.addEventListener('scrollend', remember)
    return () => element.removeEventListener('scrollend', remember)
  }, [id])

  return (
    <PageWith value={context}>
      <article ref={article} className="doc" aria-busy={isMaking}>
        <PageBody
          page={page}
          fallback={t('docUntitled')}
          art={artFor(choice, classNameId(page.className) ? { className: page.className } : mine)}
          prefix={`${id}-`}
          menu={(parts) => <DocumentMenu parts={parts} prefix={`${id}-`} label={t('docTabs')} />}
          coming={isMaking ? <Coming /> : undefined}
        />
      </article>
    </PageWith>
  )
}
