import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { PortalContainerContext } from '@/components/ui/portal-container-context'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import { useCount } from '../count/count-store'
import { useText } from '../i18n/use-text'
import { IconButton } from '../system/Button'
import { Field } from '../system/Field'
import { SideMenu, WindowFrame } from '../system/WindowFrame'
import { findSettings, SETTINGS_GROUPS, SETTINGS_PAGES } from './settings-pages'
import { keepFocus } from './keep-focus'
import { useHasLimits } from './use-has-limits'
import { closeSettings, useSettingsPlace, type SettingsPageId } from './settings-place'
import { AboutPage } from './pages/AboutPage'
import { AccountsPage } from './pages/AccountsPage'
import { AgentPage } from './pages/AgentPage'
import { CharacterPage } from './pages/CharacterPage'
import { DataPage } from './pages/DataPage'
import { FilterPage } from './pages/FilterPage'
import { FoldersPage } from './pages/FoldersPage'
import { GeneralPage } from './pages/GeneralPage'
import { LookPage } from './pages/LookPage'
import { NotebookPage } from './pages/NotebookPage'
import { NoticesPage } from './pages/NoticesPage'
import { ProfilePage } from './pages/ProfilePage'
import { ShortcutsPage } from './pages/ShortcutsPage'
import { VoicePage } from './pages/VoicePage'

const PAGES: Record<SettingsPageId, () => React.JSX.Element | null> = {
  general: GeneralPage,
  look: LookPage,
  shortcuts: ShortcutsPage,
  voice: VoicePage,
  filter: FilterPage,
  notices: NoticesPage,
  agent: AgentPage,
  accounts: AccountsPage,
  folders: FoldersPage,
  profile: ProfilePage,
  notebook: NotebookPage,
  character: CharacterPage,
  data: DataPage,
  about: AboutPage
}

function show(page: SettingsPageId): void {
  useSettingsPlace.setState({ page, menu: false })
}

/** In a low window the open page can be below the end of the menu. */
const intoView = (item: Element | null): void => {
  // The window only has a size once it opens.
  requestAnimationFrame(() => item?.scrollIntoView?.({ block: 'nearest' }))
}

function Menu({ page }: { page: SettingsPageId }): React.JSX.Element {
  const { t } = useText()
  const [typed, setTyped] = useState('')
  const menu = useRef<HTMLDivElement>(null)
  const hasLimits = useHasLimits()
  const isCountHere = useCount(({ state }) => state?.isHere === true)
  const found = findSettings(typed, t, [
    ...(hasLimits ? [] : (['usageLimits'] as const)),
    ...(isCountHere ? [] : (['setCount'] as const)),
    ...(POE2_APP_IDENTITY.gamePictures ? [] : (['setPictures'] as const)),
    ...(POE2_APP_IDENTITY.tradeValues ? [] : (['setAsksSite'] as const))
  ])
  const isSearching = typed.trim() !== ''
  const open = (next: SettingsPageId): void => {
    show(next)
    setTyped('')
  }
  useEffect(() => intoView(menu.current?.querySelector('[aria-current]') ?? null), [page])
  return (
    <div ref={menu} className="settings-menu">
      <SideMenu
        label={t('settings')}
        search={
          <Field
            type="search"
            symbol="find"
            label={t('setSearch')}
            labelHidden
            placeholder={t('setSearch')}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              const first = found[0]
              if (event.key === 'Enter' && first) {
                open(first.page.id)
              } else if (event.key === 'Escape' && typed) {
                // The first Esc clears the search; the next one closes the window.
                event.preventDefault()
                setTyped('')
              }
            }}
          />
        }
        groups={
          isSearching
            ? [
                {
                  pages: found.map(({ page: { id, title, icon }, row }, at) => ({
                    id: `${id} ${at}`,
                    name: t(row ?? title),
                    symbol: icon,
                    ...(row ? { text: t(title) } : {})
                  }))
                }
              ]
            : SETTINGS_GROUPS.map((group) => ({
                name: t(group.title),
                pages: group.pages.map(({ id, title, icon }) => ({
                  id: id as string,
                  name: t(title),
                  symbol: icon
                }))
              }))
        }
        open={isSearching ? null : page}
        onOpen={(id) => {
          const next = SETTINGS_PAGES.find((entry) => entry.id === id.split(' ')[0])
          if (next) {
            open(next.id)
          }
        }}
      >
        {isSearching && found.length === 0 ? (
          <p role="status" className="settings-none">
            {t('setNothingFound')}
          </p>
        ) : null}
      </SideMenu>
    </div>
  )
}

function OpenWindow(): React.JSX.Element {
  const { t } = useText()
  const { page, menu } = useSettingsPlace()
  const dialog = useRef<HTMLDialogElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  // Lists open inside the window: outside it they would be behind it.
  const [lists, setLists] = useState<HTMLDivElement | null>(null)
  const pressedOutside = useRef(false)
  const entry = SETTINGS_PAGES.find(({ id }) => id === page) ?? SETTINGS_PAGES[0]
  const Page = PAGES[page]

  useLayoutEffect(() => {
    const element = dialog.current
    const before = document.activeElement
    element?.showModal()
    // Not in the search, where it would begin by itself.
    element?.focus()
    return () => {
      element?.close()
      if (before instanceof HTMLElement) {
        before.focus()
      }
    }
  }, [])
  useEffect(() => {
    scroller.current?.scrollTo(0, 0)
  }, [page])
  const shown = useRef({ page, menu })
  useEffect(() => {
    if (shown.current.page !== page || shown.current.menu !== menu) {
      shown.current = { page, menu }
      if (dialog.current) {
        keepFocus(dialog.current)
      }
    }
  }, [page, menu])

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className="settings-window"
      aria-label={t('settings')}
      onCancel={(event) => {
        event.preventDefault()
        closeSettings()
      }}
      // A drag that starts in a field and ends outside is not a click outside.
      onPointerDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === event.currentTarget) {
          closeSettings()
        }
      }}
    >
      <PortalContainerContext value={lists}>
        <div className="settings-body" data-menu={menu}>
          <WindowFrame
            above={t('settings')}
            title={entry ? t(entry.title) : ''}
            about={entry ? t(entry.about) : undefined}
            closeName={t('setClose')}
            scroller={scroller}
            onClose={closeSettings}
            back={
              <span className="settings-back">
                <IconButton
                  symbol="arrow"
                  name={t('back')}
                  onClick={() => useSettingsPlace.setState({ menu: true })}
                />
              </span>
            }
            menu={<Menu page={page} />}
          >
            <RecoverableRenderErrorBoundary
              boundaryId="poe2.settings"
              surface="workspace-shell"
              resetKey={page}
              title={t('crashed')}
              description={t('crashedHint')}
            >
              <Page />
            </RecoverableRenderErrorBoundary>
          </WindowFrame>
          <div ref={setLists} />
        </div>
      </PortalContainerContext>
    </dialog>
  )
}

/** Over the app, which stays as it was behind it. */
export function SettingsWindow(): React.JSX.Element | null {
  return useSettingsPlace((state) => state.open) ? <OpenWindow /> : null
}
