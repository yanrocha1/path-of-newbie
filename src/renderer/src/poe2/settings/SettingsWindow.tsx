import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PortalContainerContext } from '@/components/ui/portal-container-context'
import { cn } from '@/lib/class-names'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import { useText, type TextKey } from '../i18n/use-text'
import {
  findSettings,
  SETTINGS_GROUPS,
  SETTINGS_PAGES,
  type SettingsPageEntry
} from './settings-pages'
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
import '../styles/poe2-settings.css'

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

const ITEM =
  'scroll-my-10 flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-md px-3 py-1 text-left text-[13px] leading-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-accent'

function show(page: SettingsPageId): void {
  useSettingsPlace.setState({ page, menu: false })
}

/** In a low window the open page can be below the end of the menu. */
const intoView = (item: HTMLButtonElement | null): void => {
  // The window only has a size once it opens.
  requestAnimationFrame(() => item?.scrollIntoView?.({ block: 'nearest' }))
}

function MenuItem(props: {
  page: SettingsPageEntry
  row?: TextKey | null
  current: boolean
  onOpen: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { page, row, current } = props
  const Icon = page.icon
  return (
    <button
      type="button"
      ref={current ? intoView : undefined}
      aria-current={current ? 'page' : undefined}
      className={cn(
        ITEM,
        current
          ? 'bg-accent font-medium text-primary'
          : 'text-foreground/85 hover:bg-accent/60 hover:text-foreground'
      )}
      onClick={props.onOpen}
    >
      <Icon className={cn('size-4 shrink-0', !current && 'opacity-75')} aria-hidden />
      <span className="min-w-0 flex-1 wrap-anywhere">
        {t(row ?? page.title)}
        {row ? (
          <span className="block text-xs leading-4 text-muted-foreground">{t(page.title)}</span>
        ) : null}
      </span>
      <ChevronRight className="settings-menu-arrow size-4 text-muted-foreground" aria-hidden />
    </button>
  )
}

function Menu({ page }: { page: SettingsPageId }): React.JSX.Element {
  const { t } = useText()
  const [typed, setTyped] = useState('')
  const hasLimits = useHasLimits()
  const found = findSettings(typed, t, [
    ...(hasLimits ? [] : (['usageLimits'] as const)),
    ...(POE2_APP_IDENTITY.gamePictures ? [] : (['setPictures'] as const)),
    ...(POE2_APP_IDENTITY.tradeValues ? [] : (['setAsksSite'] as const))
  ])
  const open = (next: SettingsPageId): void => {
    show(next)
    setTyped('')
  }
  return (
    <div className="settings-menu">
      <div className="settings-search relative p-3">
        <Search
          className="pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          className="h-8"
          aria-label={t('setSearch')}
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
      </div>
      <nav
        aria-label={t('settings')}
        className="scrollbar-sleek min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3"
      >
        {typed.trim() ? (
          <div>
            {found.map(({ page: entry, row }) => (
              <MenuItem
                key={`${entry.id}.${row}`}
                page={entry}
                row={row}
                current={false}
                onOpen={() => open(entry.id)}
              />
            ))}
            {found.length === 0 ? (
              <p role="status" className="px-3 text-[13px] text-muted-foreground">
                {t('setNothingFound')}
              </p>
            ) : null}
          </div>
        ) : (
          SETTINGS_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                {t(group.title)}
              </p>
              {group.pages.map((entry) => (
                <MenuItem
                  key={entry.id}
                  page={entry}
                  current={entry.id === page}
                  onOpen={() => open(entry.id)}
                />
              ))}
            </div>
          ))
        )}
      </nav>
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
        <div className="poe2-native settings-body" data-menu={menu}>
          <Menu page={page} />
          <section className="settings-page">
            <header className="settings-top">
              <span className="settings-back -ml-3">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('back')}
                  onClick={() => useSettingsPlace.setState({ menu: true })}
                >
                  <ArrowLeft />
                </Button>
              </span>
              <h2>
                <small className="settings-page-title" aria-hidden="true">
                  {t('settings')}
                </small>
                <span className="settings-page-title">{entry ? t(entry.title) : null}</span>
                <span className="settings-menu-title">{t('settings')}</span>
              </h2>
              <Button
                variant="ghost"
                size="icon-sm"
                className="ml-auto"
                aria-label={t('setClose')}
                title={t('setClose')}
                onClick={closeSettings}
              >
                <X />
              </Button>
            </header>
            <div ref={scroller} className="settings-scroll scrollbar-sleek">
              <p className="mb-5 text-sm text-muted-foreground">{entry ? t(entry.about) : null}</p>
              <RecoverableRenderErrorBoundary
                boundaryId="poe2.settings"
                surface="workspace-shell"
                resetKey={page}
                title={t('crashed')}
                description={t('crashedHint')}
              >
                <div className="flex flex-col gap-7">
                  <Page />
                </div>
              </RecoverableRenderErrorBoundary>
            </div>
          </section>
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
