import { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useAppStore } from '@/store'
import { ChatPanel } from '../chat/ChatPanel'
import { nameLinkPlaces, openLinksWith } from '../browser/app-links'
import { BrowserPane } from '../browser/BrowserPane'
import { openPage } from '../browser/open-page'
import { watchDocuments } from '../documents/documents-store'
import { DocumentsScreen } from '../documents/DocumentsScreen'
import { BuildDrop } from '../build/BuildDrop'
import { loadBuild, useBuild, watchBuildChanges } from '../build/current-build'
import { FollowedBuild } from '../build/FollowedBuild'
import { FollowOffer } from '../live/FollowOffer'
import { useBroughtBuild } from '../build/just-brought'
import { useCalculation } from '../build/use-calculation'
import { speakPlayerWords } from '../i18n/player-words'
import { GameTipLayer } from '../game-tip/GameTipLayer'
import { useText } from '../i18n/use-text'
import { loadAtlas, useAtlasOpen } from '../atlas/atlas-data'
import { followGameInAtlas } from '../atlas/follow-game'
import { loadAtlasPoints } from '../atlas/atlas-store'
import { watchCampaign } from '../atlas/campaign'
import { eraseLearnChats } from '../notebook/ask-hidden'
import { answerAiOnNotes } from '../chat/notebook'
import { answerAiInAtlas } from '../atlas/answer-ai'
import { keepAiToldOfAtlas } from '../atlas/tell-atlas'
import { keepAiToldOfGems } from '../gem-order/tell-gems'
import { watchVersion } from '../app-version/version-store'
import { useLive, watchLive } from '../live/live-store'
import { watchCopiedList } from '../copied-list/copied-list-store'
import { watchLastValues } from '../last-values/last-values-store'
import { watchPrices } from '../prices/prices-store'
import { noteLevels } from '../session-help/last-notices'
import { watchSessionHelp } from '../session-help/session-help-store'
import { watchShopping } from '../shopping/shopping-store'
import { watchToGame } from '../to-game/watch-to-game'
import { keepPlayingTold } from '../live/tell-playing'
import { watchOwnPieces } from '../live/own-pieces-store'
import { useLivingSymbols, useMotion, useMoveOnChange } from '../motion/use-motion'
import {
  loadPreferences,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import { AtlasPlace } from '../leveling/AtlasPlace'
import { watchLeveling } from '../leveling/leveling-store'
import { LevelingTab } from '../leveling/LevelingTab'
import { FollowedStage } from '../playing/FollowedStage'
import { PlayingTab } from '../playing/PlayingTab'
import { AtlasScreen } from '../screens/AtlasScreen'
import { BuildScreen } from '../screens/BuildScreen'
import { BuildTreeScreen, LoneTreeScreen } from '../screens/BuildTreeScreen'
import { NoCharacterScreen } from '../screens/NoCharacterScreen'
import type { ScreenProps } from '../screens/screen-parts'
import { MyBuildsScreen } from '../screens/MyBuildsScreen'
import { ShopScreen } from '../screens/ShopScreen'
import { TreeScreen } from '../screens/TreeScreen'
import { loadKeptBuilds, watchKeptBuilds } from '../build/kept-builds'
import { moveChats, watchChatMoves } from '../use-build/chat-moves'
import { watchMyReports } from '../report/my-reports-store'
import { watchPaths } from '../paths/path-store'
import { BringScreen } from '../bring/BringScreen'
import { BringWaiting } from '../bring/BringWaiting'
import { watchTalk } from '../bring/kept-talk'
import { startBring, watchBrought } from '../bring/bring-store'
import { SetupWizard, type SetupStep } from '../setup/SetupWizard'
import { ChatDivider } from './ChatDivider'
import {
  CHAT_LIST_WIDTH,
  chatListPlace,
  chatWidths,
  TWO_SIDES_MIN_WIDTH,
  useWindowWidth
} from './chat-width'
import { bringStorageBack } from '../settings/kept-storage'
import { useAppSizeKeys } from '../settings/app-size'
import { openSettings } from '../settings/settings-place'
import { SettingsWindow } from '../settings/SettingsWindow'
import { WindowsFeed } from '../windows/WindowsFeed'
import { changeWindows } from '../windows/windows-store'
import { firstScreenIsUp } from './after-first-screen'
import { AppNotices } from './AppNotices'
import { DialogProvider } from './dialog'
import { Ember } from './Ember'
import { CopiedCorner } from '../copied-item/CopiedCorner'
import { OpenChatButton } from './OpenChatButton'
import { tabHere, tabsShown, type TabId } from './tabs'
import { ReadyOffer } from '../ready-to-play/ReadyOffer'
import { ReadyScreen } from '../ready-to-play/ReadyScreen'
import { ShellBar } from './ShellBar'
import { ShellTop } from './ShellTop'
import { useShellPlace } from './shell-place'
import { useChatVisible } from './use-chat-visible'
import { useOrcaDefaults } from './use-orca-defaults'
import { useShortcuts } from './use-shortcuts'
import '../styles/poe2-theme.css'
import '../styles/poe2-base.css'
import '../styles/poe2-controls.css'
import '../styles/poe2-shell.css'
import '../styles/poe2-chat.css'
import '../styles/poe2-chat-history.css'
import '../styles/poe2-character.css'
import '../styles/poe2-screens.css'
import '../styles/poe2-edges.css'
import '../styles/poe2-motion.css'

speakPlayerWords()
openLinksWith(openPage)

type Screens = Record<
  Exclude<TabId, 'web' | 'documents'>,
  (props: ScreenProps) => React.JSX.Element | null
>

const EXAMPLE_SCREENS: Screens = {
  playing: PlayingTab,
  leveling: LevelingTab,
  build: BuildScreen,
  tree: TreeScreen,
  atlas: AtlasScreen,
  shop: ShopScreen,
  builds: MyBuildsScreen
}

/** With a real build no tab shows example data: it says what it knows and what comes later. */
const BUILD_SCREENS: Screens = {
  playing: PlayingTab,
  leveling: LevelingTab,
  build: BuildScreen,
  tree: BuildTreeScreen,
  atlas: AtlasPlace,
  shop: ShopScreen,
  builds: MyBuildsScreen
}

/** Whose data there is to show, once the saved build was looked for. */
function useShownSource(): 'none' | 'example' | 'build' | 'loading' {
  const source = usePoe2Preferences((state) => state.character)
  const hasBuild = useBuild((state) => state.build !== null)
  const loaded = useBuild((state) => state.loaded)
  if (source !== 'build' || hasBuild) {
    return source
  }
  return loaded ? 'none' : 'loading'
}

function TabScreen(props: {
  tab: Exclude<TabId, 'web'>
  onSetup: (step: SetupStep) => void
}): React.JSX.Element {
  const source = useShownSource()
  const hasLive = useLive(({ state }) => Boolean(state?.character))
  if (source === 'loading') {
    return (
      <div className="panel-empty" role="status">
        <Ember moving />
      </div>
    )
  }
  // The two screens that are not of one build: what the AI made, and where a build is chosen.
  if (props.tab === 'documents') {
    return <DocumentsScreen />
  }
  if (props.tab === 'builds') {
    return <MyBuildsScreen />
  }
  if (source === 'none' && props.tab === 'tree' && hasLive) {
    return <LoneTreeScreen />
  }
  if (source === 'none') {
    return <NoCharacterScreen />
  }
  const Screen = (source === 'build' ? BUILD_SCREENS : EXAMPLE_SCREENS)[props.tab]
  return (
    <>
      {source === 'example' && props.tab === 'build' ? <BringWaiting /> : null}
      <Screen onSetup={props.onSetup} />
    </>
  )
}

const setChatWidth = (chatWidth: number | null): void => updatePreferences({ chatWidth })
const renderChatWidth = (shell: HTMLElement, width: number): void =>
  shell.style.setProperty('--poe2-chat-width', `${width}px`)

/** Orca's sidebar drag, on the edge between the conversation and the tabs. */
function useChatResize() {
  const windowWidth = useWindowWidth()
  const saved = usePoe2Preferences((state) => state.chatWidth)
  const listOpen = usePoe2Preferences((state) => state.chatListOpen)
  const panelHidden = usePoe2Preferences((state) => state.panelHidden)
  const isBeside = chatListPlace(listOpen, windowWidth, panelHidden) === 'beside'
  const listWidth = isBeside ? CHAT_LIST_WIDTH : 0
  const widths = chatWidths(saved, windowWidth, listWidth)
  const handleRef = useRef<HTMLDivElement>(null)
  const readOut = useCallback((width: number) => {
    handleRef.current?.setAttribute('aria-valuenow', String(Math.round(width)))
  }, [])
  const resize = useSidebarResize<HTMLDivElement>({
    isOpen: true,
    width: widths.width,
    minWidth: widths.min,
    maxWidth: widths.max,
    deltaSign: 1,
    setWidth: setChatWidth,
    onDraftWidthChange: readOut,
    applyRenderedSize: renderChatWidth
  })
  return { ...resize, widths, listWidth, handleRef, twoSides: windowWidth >= TWO_SIDES_MIN_WIDTH }
}

const SCREEN_ARRIVES = [
  { opacity: 0.2, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'none' }
]

function Workspace(props: {
  onSetup: (step: SetupStep) => void
  /** The step by step is over it. */
  isCovered: boolean
}): React.JSX.Element {
  const { onSetup, isCovered } = props
  const { t } = useText()
  const { tab: asked, view, chatting } = useShellPlace()
  const atlasOpen = useAtlasOpen()
  const tabs = tabsShown(atlasOpen)
  // The conversation can still ask for a tab that is not there, and an older version can have left one.
  const tab = tabHere(asked, atlasOpen)
  // The band answers the press at once; the screen, drawn in pieces meanwhile, comes whole.
  const drawn = useDeferredValue(tab)
  const screen = useRef<HTMLDivElement>(null)
  useMoveOnChange(screen, drawn, SCREEN_ARRIVES, { duration: 200 })
  const brought = useBroughtBuild(screen, isCovered || drawn !== tab)
  useLivingSymbols(screen, `${drawn} ${brought}`, isCovered)
  useCalculation()
  useAppSizeKeys()
  const { containerRef, isResizing, onResizeStart, widths, listWidth, handleRef, twoSides } =
    useChatResize()
  const isTalking = useChatVisible()
  const alone = usePoe2Preferences((state) => state.panelHidden) && twoSides && isTalking
  useShortcuts()

  useEffect(() => nameLinkPlaces({ orca: t('openHere'), system: t('openInMyBrowser') }), [t])

  const orcaSettingsAsked = useAppStore((state) => state.activeView === 'settings')
  useEffect(() => {
    // Whoever asks for the second screen here gets its window; this side keeps its tabs.
    if (view === 'second') {
      useShellPlace.setState({ view: 'tabs' })
      void changeWindows({ name: 'second', value: true })
    }
  }, [view])
  useEffect(() => {
    // Buttons inside the conversation ask for Orca's settings page; ours answers instead.
    if (orcaSettingsAsked) {
      useAppStore.getState().closeSettingsPage()
      openSettings()
    }
  }, [orcaSettingsAsked])

  const chooseAi = (): void =>
    usePoe2Preferences.getState().aiLater ? onSetup('ai') : openSettings('accounts')
  return (
    <div
      ref={containerRef}
      className={['shell', isTalking && 'talking', chatting && 'chatting', alone && 'alone']
        .filter(Boolean)
        .join(' ')}
      style={{ '--poe2-list-width': `${listWidth}px` } as React.CSSProperties}
    >
      <ShellTop
        tabs={tabs}
        tab={tab}
        onOpen={(next) => useShellPlace.setState({ tab: next, chatting: false, bringing: false })}
      />
      <ShellBar onConnectAi={chooseAi} />
      <BringScreen />
      <div className="left-side">
        <ChatPanel onChooseAi={chooseAi} />
        <WindowsFeed />
        <FollowedBuild />
        <FollowedStage />
        <FollowOffer />
        <ReadyOffer />
      </div>
      <ChatDivider
        handleRef={handleRef}
        widths={widths}
        isResizing={isResizing}
        onResizeStart={onResizeStart}
        onWidthChange={setChatWidth}
      />
      <main>
        <AppNotices side="tabs" />
        <RecoverableRenderErrorBoundary
          boundaryId="poe2.tab"
          surface="workspace-shell"
          resetKey={drawn}
          title={t('crashed')}
          description={t('crashedHint')}
        >
          {drawn === 'web' ? null : (
            <div key={drawn} ref={screen} className="content">
              <TabScreen tab={drawn} onSetup={onSetup} />
            </div>
          )}
        </RecoverableRenderErrorBoundary>
        <RecoverableRenderErrorBoundary
          boundaryId="poe2.browser"
          surface="workspace-shell"
          resetKey="browser"
          title={t('crashed')}
          description={t('crashedHint')}
        >
          <BrowserPane shown={drawn === 'web' && !alone} />
        </RecoverableRenderErrorBoundary>
        <CopiedCorner />
        <OpenChatButton />
      </main>
    </div>
  )
}

export function Poe2Shell(): React.JSX.Element {
  const setupDone = usePoe2Preferences((state) => state.setupDone)
  const textSize = usePoe2Preferences((state) => state.textSize)
  const [editing, setEditing] = useState<SetupStep | null>(null)
  // Bringing a build has a screen of its own.
  const reopen = (step: SetupStep): void => (step === 'character' ? startBring() : setEditing(step))
  useOrcaDefaults()
  useMotion()
  useEffect(() => void bringStorageBack(), [])
  useEffect(() => watchCampaign(), [])
  useEffect(() => void loadAtlas(), [])
  useEffect(() => watchLive(), [])
  useEffect(() => watchPrices(), [])
  useEffect(() => watchToGame(), [])
  useEffect(() => watchSessionHelp(), [])
  useEffect(() => noteLevels(), [])
  useEffect(() => watchCopiedList(), [])
  useEffect(() => watchLastValues(), [])
  useEffect(() => watchShopping(), [])
  useEffect(() => watchLeveling(), [])
  useEffect(() => watchVersion(), [])
  useEffect(() => keepPlayingTold(), [])
  useEffect(() => watchOwnPieces(), [])
  useEffect(() => watchBrought(), [])
  useEffect(() => watchPaths(), [])
  useEffect(() => watchDocuments(), [])
  useEffect(() => watchMyReports(), [])
  useEffect(() => watchChatMoves(), [])
  // The choices first: they say whether the saved build is the one to show.
  useEffect(() => {
    let stop: (() => void) | undefined
    let stopTelling: (() => void) | undefined
    let active = true
    void loadPreferences().then(() => {
      if (!active) {
        return
      }
      void loadAtlasPoints()
      const stopKept = watchKeptBuilds()
      const stopBuild = watchBuildChanges()
      const stopAnswering = answerAiInAtlas()
      const stopFollowing = followGameInAtlas()
      const stopNoting = answerAiOnNotes()
      stop = () => {
        stopKept()
        stopBuild()
        stopAnswering()
        stopFollowing()
        stopNoting()
      }
      // The list first: it says at which stage the person left the build.
      void loadKeptBuilds()
        .then(loadBuild)
        .then(() => {
          void moveChats()
          void eraseLearnChats()
          firstScreenIsUp()
          if (active) {
            // The gems first: the Atlas saves what the AI reads as soon as it begins.
            const stops = [keepAiToldOfGems(), keepAiToldOfAtlas(), watchTalk()]
            stopTelling = () => stops.forEach((stopOne) => stopOne())
          }
        })
    })
    return () => {
      active = false
      stop?.()
      stopTelling?.()
    }
  }, [])
  return (
    <div className="poe2" data-text-size={textSize}>
      <DialogProvider>
        {setupDone ? <Workspace onSetup={reopen} isCovered={editing !== null} /> : null}
        <SettingsWindow />
        <ReadyScreen />
        <BuildDrop />
        <GameTipLayer />
        {!setupDone || editing ? (
          <div className="setup-layer">
            <SetupWizard only={setupDone ? editing : null} onDone={() => setEditing(null)} />
          </div>
        ) : null}
      </DialogProvider>
    </div>
  )
}
