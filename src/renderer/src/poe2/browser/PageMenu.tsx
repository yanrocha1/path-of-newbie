import { siteName, isWebPage, tradePage } from '../../../../shared/poe2/web'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon, type IconName } from '../shell/Icon'
import { useBrowser } from './browser-store'
import { openBeside, openPage } from './open-page'
import type { MenuRequest } from './WebPage'
import { reloadPage, withView } from './web-views'

type Entry = { icon: IconName; label: string; run: () => void }

/** The right button inside a page. */
export function PageMenu(props: { request: MenuRequest; onClose: () => void }): React.JSX.Element {
  const { t } = useText()
  const { tab, params } = props.request
  const link = isWebPage(params.linkURL) ? params.linkURL : null
  const copyText = (text: string): void => {
    window.api.ui
      .writeClipboardText(text)
      .catch((error: unknown) => console.error('[poe2] the link was not copied', error))
  }
  const entries: Entry[] = []
  if (link) {
    if (!tradePage(link)) {
      entries.push({
        icon: 'new',
        label: t('openLinkHere'),
        run: () => {
          const beside = tab === useBrowser.getState().beside
          return beside ? openBeside(tab, link) : openPage(link)
        }
      })
    }
    entries.push(
      { icon: 'openOutside', label: t('openInMyBrowser'), run: () => openOutside(link) },
      { icon: 'copy', label: t('copyLink'), run: () => copyText(link) }
    )
  }
  if (params.selectionText) {
    entries.push({
      icon: 'copy',
      label: t('copyText'),
      run: () => withView(tab, (view) => view.copy())
    })
  }
  if (params.isEditable) {
    entries.push({
      icon: 'attach',
      label: t('pasteText'),
      run: () => withView(tab, (view) => view.paste())
    })
  }
  if (entries.length === 0) {
    entries.push(
      { icon: 'sync', label: t('reloadPage'), run: () => reloadPage(tab) },
      { icon: 'copy', label: t('copyAddress'), run: () => copyText(params.pageURL) }
    )
  }
  return (
    // Over the page, which would keep the click that closes the menu to itself.
    <div
      className="page-menu-layer"
      role="presentation"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          props.onClose()
        }
      }}
    >
      <div
        className="page-menu"
        role="menu"
        aria-label={link ? siteName(link) : t('web')}
        style={{ '--x': `${params.x}px`, '--y': `${params.y}px` } as React.CSSProperties}
      >
        {entries.map(({ icon, label, run }) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            className="item"
            onClick={() => {
              props.onClose()
              run()
            }}
          >
            <Icon name={icon} size={18} />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
