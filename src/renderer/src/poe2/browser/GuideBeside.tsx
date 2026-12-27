import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { readAddress, siteName, tradePage } from '../../../../shared/poe2/web'
import { GUIDE_BUTTONS, guideOf } from '../build/guide-links'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon } from '../shell/Icon'
import { addBeside, closeTab, useBrowser } from './browser-store'
import { Tool } from './BrowserBar'
import { PageMenu } from './PageMenu'
import { PageNotices } from './PageNotices'
import { PageTrouble } from './PageTrouble'
import { useWebEvents } from './web-events'
import { WebPage, type MenuRequest } from './WebPage'
import { goBack, reload, withView } from './web-views'
import '../styles/poe2-browser.css'
import '../styles/poe2-guide-beside.css'

/** The guide's address, when the app may show it: only the internet, and only protected. */
export function guideAddress(link: string): string | null {
  const read = readAddress(link)
  return 'url' in read && read.url.startsWith('https:') && !tradePage(read.url) ? read.url : null
}

type Beside = {
  onClose: () => void
  /** They looked and the guide has nothing to press. */
  onNoButton?: () => void
  /** The guide went to their own browser, so a file saved there does not come by itself. */
  onOutside?: () => void
}

function ExportHint({ address, onNoButton }: { address: string } & Pick<Beside, 'onNoButton'>) {
  const { t } = useText()
  const site = guideOf(address)?.site
  const [one, two] = site ? GUIDE_BUTTONS[site] : []
  return (
    <div className="guide-hint">
      <Icon name="download" size={22} />
      <p>
        {one && two
          ? t('besideHintTwo', { one, two })
          : one
            ? t('besideHintOne', { one })
            : t('besideHint')}
      </p>
      {onNoButton ? (
        <button type="button" className="action" onClick={onNoButton}>
          {t('besideNoButton')}
        </button>
      ) : null}
    </div>
  )
}

/** The page is opened by the person, who does everything in it: the app reads nothing of it. */
function GuidePane(props: { url: string } & Beside): React.JSX.Element {
  const { t } = useText()
  const { url, onNoButton, onOutside } = props
  const tab = useBrowser((state) => state.tabs.find(({ id }) => id === state.beside) ?? null)
  const [menu, setMenu] = useState<MenuRequest | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  useWebEvents()

  const close = useRef(props.onClose)
  useEffect(() => {
    close.current = props.onClose
  })
  useEffect(() => {
    const id = addBeside(url)
    // A guide that only leads to the trade site leaves no page here.
    const stop = useBrowser.subscribe(({ tabs }) => {
      if (!tabs.some((one) => one.id === id)) {
        close.current()
      }
    })
    return () => {
      stop()
      closeTab(id)
    }
  }, [url])

  const address = tab?.address ?? url
  return (
    <section className="web-pane guide-pane" aria-label={t('guideBesideTitle')}>
      <div className="web-bar">
        <Tool
          icon="arrow"
          flipped
          label={t('back')}
          disabled={!tab?.canBack}
          onPress={() => tab && goBack(tab.id)}
        />
        <Tool
          icon={tab?.loading ? 'close' : 'sync'}
          label={t(tab?.loading ? 'stopPage' : 'reloadPage')}
          onPress={() =>
            tab && (tab.loading ? withView(tab.id, (view) => view.stop()) : reload(tab))
          }
        />
        <p className="guide-site" title={address}>
          {address.startsWith('http:') ? (
            <span title={t('pageNotPrivate')} role="img" aria-label={t('pageNotPrivate')}>
              <Icon name="alert" size={18} />
            </span>
          ) : null}
          {siteName(address)}
        </p>
        {/* A notice about the page has this same button. */}
        {tab?.refusedWith || tab?.trouble ? null : (
          <button
            type="button"
            className="action"
            onClick={() => {
              openOutside(address)
              onOutside?.()
            }}
          >
            <Icon name="openOutside" size={18} inherit />
            {t('openInMyBrowser')}
          </button>
        )}
        <Tool icon="close" label={t('besideClose')} onPress={props.onClose} />
      </div>
      {tab?.trouble || tab?.refusedWith ? null : (
        <ExportHint address={address} onNoButton={onNoButton} />
      )}
      <PageNotices tab={tab} onOutside={onOutside} />
      <div className="web-pages">
        {tab ? (
          <>
            {tab.loading ? <i className="web-loading" /> : null}
            <WebPage key={tab.id} tab={tab} shown={!tab.trouble} onMenu={setMenu} />
            <PageTrouble tab={tab} onOutside={onOutside} />
            {menu?.tab === tab.id ? <PageMenu request={menu} onClose={closeMenu} /> : null}
          </>
        ) : null}
      </div>
    </section>
  )
}

/**
 * What the person is doing in the first run, and a guide beside it once there is an address. The pane
 * takes its place in the whole screen, so what is inside never opens again when a guide opens.
 */
export function GuideBeside(
  props: { address: string | null; children: React.ReactNode } & Beside
): React.JSX.Element {
  const { t } = useText()
  const { address, children, ...beside } = props
  const inside = useRef<HTMLDivElement>(null)
  const [screen, setScreen] = useState<Element | null>(null)
  useLayoutEffect(() => setScreen(inside.current?.closest('.setup') ?? null), [])
  const url = address === null ? null : guideAddress(address)
  return (
    <div ref={inside} className="beside-guide">
      {address !== null && !url ? (
        <p className="loss" role="alert">
          {t('webRefused')}
        </p>
      ) : null}
      {children}
      {url && screen ? createPortal(<GuidePane url={url} {...beside} />, screen) : null}
    </div>
  )
}
