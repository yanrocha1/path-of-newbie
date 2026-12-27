import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon } from '../shell/Icon'
import type { WebTab } from './browser-store'
import { TROUBLE_WORDS } from './page-trouble'
import { reload } from './web-views'

/** In the place of a page that did not open. */
export function PageTrouble(props: {
  tab: WebTab
  onOutside?: () => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { tab } = props
  if (!tab.trouble) {
    return null
  }
  const { title, text } = TROUBLE_WORDS[tab.trouble]
  return (
    <div className="page-trouble" role="alert">
      <Icon name={tab.trouble === 'offline' ? 'browser' : 'alert'} size={42} />
      <h2>{t(title)}</h2>
      <p className="muted">{t(text)}</p>
      {tab.trouble === 'internal' ? null : (
        <div className="buttons">
          <button type="button" className="primary" onClick={() => reload(tab)}>
            {t('tryPageAgain')}
          </button>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              openOutside(tab.address)
              props.onOutside?.()
            }}
          >
            {t('openInMyBrowser')}
          </button>
        </div>
      )}
    </div>
  )
}
