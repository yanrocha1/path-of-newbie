import { useText } from '../i18n/use-text'
import { Button } from '../system/Button'
import { openGuideSite } from './bring-guide'
import { useBring } from './bring-state'
import { notHereYet } from './parts-layout'

/** What the saved page of the guide lists and did not come yet. */
export function ListedPhases(): React.JSX.Element | null {
  const { t } = useText()
  const { listed, tray } = useBring()
  if (listed.length === 0) {
    return null
  }
  const missing = notHereYet(listed, tray)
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
