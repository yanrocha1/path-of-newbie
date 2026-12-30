import { vi } from 'vitest'
import type { CopiedItemState } from '../../../../shared/poe2/copied-item'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import { NO_SESSION_HELP, type FilterState } from '../../../../shared/poe2/session-help'
import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import type { Poe2WindowsState } from '../../../../shared/poe2/windows/windows-state'
import { useAiAccess } from '../access/ai-access-store'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useLive } from '../live/live-store'
import { usePicturesSetting } from '../pictures/pictures-setting'
import { useSessionHelp } from '../session-help/session-help-store'
import { useWindows } from '../windows/windows-store'
import { forgetDraft } from './ready-draft'
import { useReadyScreen } from './ready-screen'

type Told = {
  live?: Partial<LiveState>
  copied?: Partial<CopiedItemState>
  over?: boolean
  filter?: Partial<FilterState>
  pictures?: boolean
}

/** What main would answer, keeping what is asked of it; without `told`, as in a new installation. */
export function pretendThings(told: Told = {}) {
  let live: LiveState = { ...LIVE_OFF, on: true, untold: true, ...told.live }
  let copied: CopiedItemState = {
    on: true,
    broken: false,
    card: null,
    untold: true,
    asksSite: true,
    siteUntold: true,
    ...told.copied
  }
  let windows = { over: { on: told.over ?? true, place: 'item' } } as Poe2WindowsState
  let help = {
    ...NO_SESSION_HELP,
    filter: { ...NO_SESSION_HELP.filter, folder: 'found' as const, ...told.filter }
  }
  const asked = {
    follow: vi.fn(async (on: boolean) => (live = { ...live, on, untold: false })),
    copied: vi.fn(async (on: boolean) => (copied = { ...copied, on, untold: false })),
    value: vi.fn(async (asksSite: boolean) => (copied = { ...copied, asksSite })),
    filter: vi.fn(
      async (on: boolean) =>
        (help = { ...help, filter: { ...help.filter, on, isOffByChoice: !on } })
    ),
    pictures: vi.fn(async (_on: boolean) => {}),
    windows: vi.fn(
      async ({ value }: { value: boolean }) =>
        (windows = { ...windows, over: { ...windows.over, on: value } })
    ),
    access: vi.fn(async (_mode: AiAccessMode) => {})
  }
  const never = () => () => {}
  Object.assign(window, {
    api: {
      app: { getFloatingTerminalCwd: async () => '/none' },
      fs: {
        readFile: async () => {
          throw new Error('ENOENT')
        },
        writeFile: async () => {}
      },
      poe2Live: { setOn: asked.follow, setAi: vi.fn(async () => live) },
      poe2CopiedItem: {
        get: async () => copied,
        setOn: asked.copied,
        setAsksSite: asked.value,
        siteTold: async (told: string) =>
          (copied = { ...copied, siteUntold: told !== 'closed' && copied.siteUntold })
      },
      poe2SessionHelp: { get: async () => help, look: async () => help, setFilter: asked.filter },
      poe2Pictures: {
        isOn: async () => told.pictures ?? true,
        setOn: asked.pictures,
        onChanged: never
      },
      poe2Windows: { get: async () => windows, change: asked.windows },
      poe2AiAccess: {
        getState: async () => useAiAccess.getState().state,
        setNewChatMode: asked.access,
        told: async () => {},
        onChanged: never
      }
    }
  })
  useLive.setState({ state: live, seenTrouble: null })
  useCopiedItem.setState({ state: copied })
  useWindows.setState({ state: windows })
  useSessionHelp.setState({ state: help, seenTrouble: null })
  usePicturesSetting.setState({ on: told.pictures ?? true })
  useAiAccess.setState({
    state: { newChatMode: 'ask', fullAccessTold: false, freeModelTold: false, chats: {} } as never
  })
  useReadyScreen.setState({ open: null, isSettled: false })
  forgetDraft()
  return asked
}
