import type { PageDocument, Subject } from '../../../../../shared/poe2/documents'
import type { TextKey } from '../../i18n/texts'
import type { IconName } from '../../shell/Icon'
import { usePage } from './page-context'
import { Backdrop } from './Backdrop'
import { PageWords, Paragraphs, Unsure } from './PageWords'
import { paintingOf, SUBJECT_PAINTING, type PaintingId } from './paintings'
import { usePicture, withRest } from './use-picture'

export const SUBJECT: Readonly<Record<Subject, { icon: IconName; label: TextKey }>> = {
  campaign: { icon: 'flag', label: 'docCampaign' },
  build: { icon: 'build', label: 'build' },
  items: { icon: 'charm', label: 'docItems' },
  crafting: { icon: 'power', label: 'docCrafting' },
  gems: { icon: 'gems', label: 'docGems' },
  tree: { icon: 'tree', label: 'tree' },
  maps: { icon: 'atlas', label: 'docMaps' },
  currency: { icon: 'shop', label: 'docCurrency' },
  other: { icon: 'note', label: 'docGuide' }
}

export function PageOpening(props: {
  page: PageDocument
  fallback: string
  /** The class it is about, or the person's own; the AI's choice comes before it. */
  art: PaintingId | null
}): React.JSX.Element {
  const { page } = props
  const painting = paintingOf(page.picture)
  const { t } = usePage()
  const { figure, rest } = usePicture(painting ? null : page.picture)
  return (
    <header className="doc-opening">
      <Backdrop id={painting ?? props.art ?? SUBJECT_PAINTING[page.subject]} />
      <div className="doc-words">
        <p className="doc-about">
          <span>{t(SUBJECT[page.subject].label)}</span>
          <small>
            {page.gameVersion ? t('docVersion', { n: page.gameVersion }) : t('docNoVersion')}
          </small>
          <Unsure on={page.unsure} />
        </p>
        <h1>{page.title.length > 0 ? <PageWords words={page.title} /> : props.fallback}</h1>
        {page.about.length > 0 ? (
          <p className="doc-promise">
            <PageWords words={page.about} />
          </p>
        ) : null}
        <Paragraphs of={withRest(page.notes, rest)} className="doc-promise" />
        {page.numbers.length > 0 ? (
          <ul className="doc-numbers">
            {page.numbers.map(({ value, label }, at) => (
              <li key={at}>
                <b>{value}</b>
                <span>{label}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {figure}
    </header>
  )
}

export function PageSources({ page }: { page: PageDocument }): React.JSX.Element {
  const { t } = usePage()
  return (
    <footer className="doc-sources">
      <h3>{t('docSources')}</h3>
      {page.sources.length > 0 ? (
        <ul>
          {page.sources.map(({ name, url }, at) => (
            <li key={at}>
              <PageWords
                words={
                  url && name.every((span) => 'text' in span)
                    ? [
                        {
                          kind: 'link',
                          url,
                          text: name.map((span) => ('text' in span ? span.text : '')).join('')
                        }
                      ]
                    : name
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('docNoSources')}</p>
      )}
      <p className="doc-credit">{t('docCredit')}</p>
    </footer>
  )
}
