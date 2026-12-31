import { layOut, notHereYet } from '../../../../shared/poe2/build'
import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { openGuideSite } from './bring-guide'
import { useBring } from './bring-state'

/** What the saved page of the guide lists and did not come yet. */
export function ListedPhases(): React.JSX.Element | null {
  const { t } = useText()
  const { listed, tray, said, picked, page } = useBring()
  if (listed.length === 0) {
    return null
  }
  const { parts, guides } = layOut(tray, { said, picked })
  // Before the person says which guide, those of this page are the ones to look at.
  const all = guides.flat()
  const ofPage = all.filter(({ guide }) => guide !== '' && page?.endsWith(guide))
  const { missing, unknown } = notHereYet(
    listed,
    all.length === 0
      ? parts.filter(({ beside }) => beside === null || beside === 'option')
      : ofPage.length > 0
        ? ofPage
        : all
  )
  if (unknown.length > 0 && missing.length > 0) {
    return (
      <section className="parts parts-left" aria-label={t('guideListTitle')}>
        <p role="status">
          {t('guideListUnsure', {
            names: unknown.map(({ name, file }) => file || name).join(', ')
          })}
        </p>
        <Button symbol="openOutside" onClick={openGuideSite}>
          {t('guideListOpen')}
        </Button>
      </section>
    )
  }
  const n = missing.length
  return (
    <section className="parts parts-left" aria-label={t('guideListTitle')}>
      <h3 role="status">
        {n === 0
          ? t('guideListAll', { n: listed.length })
          : t(n === 1 ? 'guideListLackOne' : 'guideListLack', { n, all: listed.length })}
      </h3>
      {n > 0 ? (
        <>
          <ul>
            {missing.map((name) => (
              <li key={name}>
                <b>{name}</b>
              </li>
            ))}
          </ul>
          <Button symbol="openOutside" onClick={openGuideSite}>
            {t('guideListOpen')}
          </Button>
        </>
      ) : null}
    </section>
  )
}
