// What the app's main process answers in the pictures: the only place these answers are made up.
// A new channel, or a new question in one, does not pass the type check until it is answered here.
import type { ManagedRuntimeInstallState } from '../../../../shared/agent-launch/installation/managed-runtime-install'
import type { PreloadApi } from '../../../../preload/api-types'
import type { AiAccessState } from '../../../../shared/poe2/ai-access'
import { NO_API_KEYS } from '../../../../shared/poe2/api-keys/api-keys'
import type { VersionState } from '../../../../shared/poe2/app-version'
import type { Poe2BuildImportResult } from '../../../../shared/poe2/build/build-ipc'
import { NO_VALUES, type CopiedItemState } from '../../../../shared/poe2/copied-item'
import type { Poe2PhaseCalculationResult } from '../../../../shared/poe2/engine/engine-ipc'
import type { FollowState } from '../../../../shared/poe2/followed-build'
import type { GameFilesState } from '../../../../shared/poe2/game-files'
import { LIVE_OFF, NO_PIECES } from '../../../../shared/poe2/live'
import type { PlanDecision, PlanState } from '../../../../shared/poe2/plan'
import type { SwapAnswer } from '../../../../shared/poe2/swap'
import { pretendCopies } from '../copied-list/pretend-copies.fixture-data'
import { pretendPages } from '../documents/pretend-documents.fixture-data'
import { pretendReport } from '../report/pretend-report.fixture-data'
import { pretendSessionHelp } from '../session-help/pretend-session-help.fixture-data'
import { pretendUseBuild } from '../use-build/pretend-use-build.fixture-data'
import {
  DEFAULT_MINI,
  DEFAULT_OVER,
  type Poe2WindowsState
} from '../../../../shared/poe2/windows/windows-state'
import { pretendToGame } from '../to-game/pretend-to-game.fixture-data'

type Channel = Extract<keyof PreloadApi, `poe2${string}`>
type Main = Pick<PreloadApi, Channel>
export type MainAnswers = { readonly [Name in Channel]?: Partial<Main[Name]> }

const nothing = async (): Promise<void> => {}
const no = async (): Promise<boolean> => false
const never = (): (() => void) => () => {}

const cancelled: Poe2BuildImportResult = { ok: false, cancelled: true }
const notCalculated: Poe2PhaseCalculationResult = {
  status: 'not-calculated',
  phaseKey: '',
  reason: 'engine-disabled'
}
const refused: SwapAnswer = { status: 'refused', reason: 'engine-disabled' }
const noPlan: PlanState = { status: 'none' }
const noDecision: PlanDecision = { state: noPlan, refused: null, build: null }
const noVersion: VersionState = {
  on: true,
  offer: null,
  notice: false,
  opened: false,
  update: { kind: 'idle' }
}
const noCopy: CopiedItemState = { on: false, broken: false, card: null }
const noFiles: GameFilesState = { mode: 'off', gameFolders: [], folders: [], askedBy: null }
const noAccess: AiAccessState = { newChatMode: 'ask', fullAccessTold: false, freeModelTold: false }
const notFollowing: FollowState = {
  on: false,
  file: null,
  notFollowed: null,
  readAt: null,
  differs: false,
  trouble: null,
  news: null
}
const noWindows: Poe2WindowsState = {
  mini: DEFAULT_MINI,
  over: DEFAULT_OVER,
  overHidden: false,
  miniShown: false,
  secondOpen: false,
  shortcutTaken: false,
  unsent: false,
  unsentFrom: null
}

/** The app just installed: no build, no account, nothing turned on, and no event ever comes. */
const QUIET: Main = {
  poe2AiAccess: {
    getState: async () => noAccess,
    setNewChatMode: nothing,
    told: nothing,
    onChanged: never
  },
  poe2Accounts: {
    get: async () => ({ accounts: [], withoutAccount: ['claude', 'chatgpt', 'gemini'] }),
    onChanged: never,
    select: nothing,
    refreshLimits: nothing,
    rename: nothing,
    remove: nothing
  },
  poe2Antigravity: { signIn: nothing, cancel: nothing },
  poe2ApiKeys: {
    getState: async () => NO_API_KEYS,
    save: async () => ({ ok: false, reason: 'failed' }),
    use: nothing,
    erase: nothing,
    test: async () => 'failed',
    spend: async () => null,
    onChanged: never
  },
  poe2Atlas: {
    onAsked: never,
    answered: nothing,
    getData: async () => null,
    readPoints: async () => ({ text: null, hasDamaged: false }),
    keepPoints: nothing
  },
  poe2Build: {
    getCurrent: async () => null,
    importCode: async () => cancelled,
    importLink: async () => cancelled,
    importFile: async () => cancelled,
    importDropped: async () => cancelled,
    listFound: async () => [],
    importFound: async () => cancelled,
    listBrought: async () => [],
    importBrought: async () => cancelled,
    keepFiles: async () => ({ ids: [], refused: 0 }),
    keepFound: async () => ({ ids: [], refused: 0 }),
    partsOf: async () => [],
    joinParts: async () => cancelled,
    onBrought: never,
    listKept: async () => [],
    useKept: async () => cancelled,
    removeKept: nothing,
    renameKept: nothing,
    linkCharacter: nothing,
    keepMarked: nothing,
    keepStage: nothing,
    onKeptChanged: never,
    clear: nothing,
    onChanged: never
  },
  poe2CopiedItem: {
    get: async () => noCopy,
    setOn: async (on) => ({ ...noCopy, on }),
    setAsksSite: async (asksSite) => ({ ...noCopy, asksSite }),
    checkCloser: nothing,
    dismiss: nothing,
    onChanged: never,
    onWanted: never
  },
  poe2Engine: {
    getCalculated: async () => notCalculated,
    selectPhase: async () => notCalculated,
    swapItem: async () => notCalculated,
    swapNode: async () => notCalculated,
    undo: async () => notCalculated,
    checkUp: async () => notCalculated,
    numbersAt: async () => notCalculated,
    pieceWishes: async () => notCalculated,
    gemGains: async () => notCalculated,
    stopGemGains: nothing,
    getTreeData: async () => null,
    onChanged: never
  },
  poe2Follow: {
    get: async () => notFollowing,
    setOn: async (on) => ({ ...notFollowing, on }),
    readNow: async () => notFollowing,
    take: async () => 'stale',
    keep: nothing,
    onChanged: never
  },
  poe2Attachments: {
    keep: async () => ({ ok: false, why: 'failed' }),
    look: async (paths) => paths.map(() => null),
    open: async () => null
  },
  poe2Forget: { eraseCopies: async () => true },
  poe2GameFiles: {
    getState: async () => noFiles,
    setMode: nothing,
    addFolder: async () => ({ ok: false, reason: 'cancelled' }),
    removeFolder: nothing,
    dismiss: nothing,
    onChanged: never
  },
  poe2CopiedList: pretendCopies,
  poe2LastValues: { get: async () => NO_VALUES, searchAgain: nothing, onChanged: never },
  poe2Live: {
    get: async () => LIVE_OFF,
    setOn: async (on) => ({ ...LIVE_OFF, on }),
    setAi: async (ai) => ({ ...LIVE_OFF, ai: ai ? 'on' : 'off' }),
    chooseFolder: async () => LIVE_OFF,
    answer: async () => LIVE_OFF,
    playing: async () => LIVE_OFF,
    levelDone: async () => LIVE_OFF,
    correct: async () => LIVE_OFF,
    mark: async () => LIVE_OFF,
    undoMark: async () => LIVE_OFF,
    onChanged: never,
    numbers: async () => ({ status: 'not-calculated', reason: 'not-known' }),
    ahead: async () => null,
    whereToGet: async () => ({ of: null, rows: [] }),
    shots: async () => [],
    getPieces: async () => NO_PIECES,
    wear: async () => NO_PIECES,
    undoWear: async () => NO_PIECES,
    rightPlace: async () => NO_PIECES,
    passWeapons: async () => NO_PIECES,
    takeOff: async () => NO_PIECES,
    givePieces: async () => NO_PIECES,
    forgetPieces: async () => NO_PIECES,
    movePieces: async () => NO_PIECES,
    onPiecesChanged: never
  },
  poe2Pictures: { isOn: no, setOn: nothing, get: async () => null, onChanged: never },
  poe2Path: {
    list: async () => [],
    get: async () => null,
    use: async () => cancelled,
    keep: async () => ({ ok: false, reason: 'gone' }),
    undo: async () => ({ ok: false, reason: 'gone' }),
    code: async () => null,
    forgetOffers: async () => true,
    rename: async () => ({ ok: false, reason: 'gone' }),
    remove: async () => ({ ok: false, reason: 'gone' }),
    compare: async () => ({ before: null, after: null }),
    onChanged: never
  },
  poe2UseBuild: pretendUseBuild,
  poe2Plan: {
    start: async () => noPlan,
    cancel: async () => noPlan,
    get: async () => noPlan,
    accept: async () => noDecision,
    undo: async () => noDecision,
    onChanged: never
  },
  ...pretendPages,
  poe2Shopping: { get: async () => null, mark: async () => null, onChanged: never },
  poe2Leveling: {
    get: async () => null,
    mark: async () => false,
    choose: async () => false,
    readCampaign: async () => ({ answer: null, whose: '', isNew: false }),
    sayCampaign: async () => true,
    onChanged: never
  },
  poe2Prices: { get: async () => ({ is: 'off' }), onChanged: never },
  poe2Report: pretendReport,
  poe2SavedData: { get: async () => [], goBack: async () => false, leave: nothing },
  poe2SessionHelp: pretendSessionHelp,
  poe2SignIn: {
    current: async () => null,
    openAgain: nothing,
    copyLink: nothing,
    useCode: nothing,
    sendCode: async () => false,
    onChanged: never
  },
  poe2Swap: { check: async () => refused, accept: async () => refused, undo: async () => refused },
  poe2ToGame: pretendToGame,
  poe2Version: {
    get: async () => noVersion,
    setOn: async (on) => ({ ...noVersion, on }),
    askNow: async () => 'same',
    download: async () => false,
    checkFile: async () => 'cancelled',
    dismiss: nothing,
    step: nothing,
    onChanged: never
  },
  poe2Web: { answer: nothing, forgetSites: async () => true, pressed: nothing, onEvent: never },
  poe2Windows: {
    get: async () => noWindows,
    change: async () => noWindows,
    publish: nothing,
    answerQuestion: nothing,
    onChanged: never,
    onAsked: never,
    onOpenChat: never,
    onPlaying: never
  }
}

function put(over: Main, answers: MainAnswers): void {
  for (const name of Object.keys(QUIET) as Channel[]) {
    Reflect.set(window.api, name, { ...over[name], ...answers[name] })
  }
}

/** Every channel answers: with what the picture says, or as the app just installed. */
export const pretendMain = (answers: MainAnswers = {}): void => put(QUIET, answers)

/** Changes only these answers, after `pretendMain`. */
export const pretendAlso = (answers: MainAnswers): void => put(window.api, answers)

const runtime = window.api.runtime

/** The download of an AI's program begins, and stays halfway: nothing is fetched. */
export function pretendDownload(): void {
  const halfway: ManagedRuntimeInstallState = {
    agent: '',
    revision: 1,
    available: true,
    version: '1.0.0',
    installedVersion: null,
    installedCurrent: false,
    source: null,
    operation: {
      id: 'pretend',
      kind: 'install',
      phase: 'downloading',
      downloadedBytes: 58_000_000,
      totalBytes: 130_000_000
    }
  }
  const call: typeof runtime.call = async (request) =>
    request.method === 'managedRuntime.install'
      ? { id: 'pretend', ok: true, result: halfway, _meta: { runtimeId: 'pretend' } }
      : runtime.call(request)
  Reflect.set(window.api, 'runtime', { ...runtime, call })
}
