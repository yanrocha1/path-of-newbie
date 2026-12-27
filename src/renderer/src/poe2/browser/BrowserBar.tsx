import { useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { siteName } from '../../../../shared/poe2/web'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon, type IconName } from '../shell/Icon'
import { closeTab, ownTabs, showTab, useBrowser, type WebTab } from './browser-store'
import { goToWritten } from './open-page'
import { goBack, goForward, reload, withView } from './web-views'

export const ADDRESS_ID = 'poe2-web-address'

export function focusAddress(): void {
  requestAnimationFrame(() => document.getElementById(ADDRESS_ID)?.focus())
}

export function Tool(props: {
  icon: IconName
  label: string
  flipped?: boolean
  pressed?: boolean
  disabled?: boolean
  onPress: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={props.flipped ? 'square flipped' : 'square'}
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.label}
      disabled={props.disabled}
      onClick={props.onPress}
    >
      <Icon name={props.icon} size={18} inherit />
    </button>
  )
}

export function BrowserTabs(): React.JSX.Element {
  const { t } = useText()
  const tabs = useBrowser(useShallow(ownTabs))
  const active = useBrowser((state) => state.active)
  return (
    <div className="web-tabs">
      <ul aria-label={t('openPages')}>
        {tabs.map((tab) => {
          const name = tab.title || siteName(tab.address)
          return (
            <li key={tab.id} className={tab.id === active ? 'now' : undefined}>
              <button
                type="button"
                aria-current={tab.id === active ? 'page' : undefined}
                title={name}
                onClick={() => showTab(tab.id)}
              >
                <Icon name={tab.trouble ? 'alert' : 'browser'} size={16} />
                <span>{name}</span>
              </button>
              <button
                type="button"
                aria-label={t('closePage', { name })}
                onClick={() => closeTab(tab.id)}
              >
                <Icon name="close" size={12} inherit />
              </button>
            </li>
          )
        })}
      </ul>
      <Tool
        icon="new"
        label={t('newPage')}
        pressed={active === null}
        onPress={() => {
          showTab(null)
          focusAddress()
        }}
      />
    </div>
  )
}

export function BrowserBar({ tab }: { tab: WebTab | null }): React.JSX.Element {
  const { t } = useText()
  const [draft, setDraft] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const finding = useBrowser((state) => state.finding)
  const address = tab?.address ?? ''
  const open = address !== '' && tab?.trouble !== 'internal'
  return (
    <form
      className="web-bar"
      onSubmit={(event) => {
        event.preventDefault()
        if (goToWritten(draft ?? address)) {
          setDraft(null)
          field.current?.blur()
        }
      }}
    >
      {tab ? (
        <>
          <Tool
            icon="arrow"
            flipped
            label={t('back')}
            disabled={!tab.canBack}
            onPress={() => goBack(tab.id)}
          />
          <Tool
            icon="arrow"
            label={t('pageForward')}
            disabled={!tab.canForward}
            onPress={() => goForward(tab.id)}
          />
          <Tool
            icon={tab.loading ? 'close' : 'sync'}
            label={t(tab.loading ? 'stopPage' : 'reloadPage')}
            onPress={() => (tab.loading ? withView(tab.id, (view) => view.stop()) : reload(tab))}
          />
        </>
      ) : null}
      <span className="web-address">
        {address.startsWith('http:') ? (
          <span title={t('pageNotPrivate')} role="img" aria-label={t('pageNotPrivate')}>
            <Icon name="alert" size={18} />
          </span>
        ) : null}
        <input
          id={ADDRESS_ID}
          ref={field}
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          aria-label={t('webAddress')}
          placeholder={t('webAddress')}
          value={draft ?? address}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setDraft(event.target.value)
            useBrowser.setState({ refused: null })
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setDraft(null)
              event.currentTarget.blur()
            }
          }}
          onBlur={() => {
            // On the start page what was written waits; over a page the address comes back.
            if (tab) {
              setDraft(null)
            }
          }}
        />
      </span>
      {tab ? (
        <>
          <Tool
            icon="find"
            label={t('findInPage')}
            pressed={finding && !tab.trouble}
            disabled={tab.trouble !== null}
            onPress={() => useBrowser.setState({ finding: !finding })}
          />
          <button
            type="button"
            className="action web-outside"
            aria-label={t('openInMyBrowser')}
            title={t('openInMyBrowser')}
            disabled={!open}
            onClick={() => openOutside(address)}
          >
            <Icon name="openOutside" size={18} inherit />
            <span>{t('openInMyBrowser')}</span>
          </button>
        </>
      ) : (
        <button type="submit" className="action" disabled={!draft?.trim()}>
          <Icon name="arrow" size={18} inherit />
          {t('openPage')}
        </button>
      )}
    </form>
  )
}
