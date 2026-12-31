// poe2: deny-by-default allowlist for the preload API and main IPC channels. The runtime's
// methods are in rpc-allowlist.ts.
// Any channel or API method not listed here is hidden from window.api and refused in main.

import { POE2_ATLAS_CHANNELS } from './atlas/atlas-ipc'
import { POE2_BUILD_REQUESTS } from './build'
import { NOTE_CHANNELS } from './notebook/ai-notes'
import { POE2_DOCUMENTS_CHANNELS } from './documents/kept-document'
import { POE2_ENGINE_CHANNELS } from './engine'
import { POE2_ACCOUNTS_CHANNELS } from './accounts'
import { POE2_ANTIGRAVITY_CHANNELS } from './antigravity'
import { PROGRAM_ACCOUNT_CHANNELS } from './program-account-channels'
import { WEB_CHANNELS } from './web/web-ipc'
import { POE2_VOICE_CHANNELS } from './voice'
import { POE2_SIGN_IN_CHANNELS } from './sign-in'
import { POE2_REPORT_CHANNELS } from './report'
import { POE2_SWAP_CHANNELS } from './swap'
import { POE2_COPIED_ITEM_REQUESTS } from './copied-item'
import { POE2_PRICES_CHANNELS } from './prices'
import { POE2_VERSION_REQUESTS } from './app-version'
import { POE2_COUNT_CHANNELS } from './count'
import { POE2_LIVE_HANDLED } from './live'
import { POE2_TO_GAME_CHANNELS } from './to-game'
import { POE2_SESSION_HELP_REQUESTS } from './session-help'
import { POE2_IMPROVE_CHANNELS } from './improve'
import { POE2_PLAN_CHANNELS } from './plan'
import { POE2_USE_BUILD_CHANNELS } from './use-build'
import { POE2_PATH_CHANNELS } from './paths/path-ipc'
import { POE2_SHOPPING_CHANNELS } from './shopping/shopping-ipc'
import { POE2_LEVELING_CHANNELS } from './leveling/leveling-ipc'
import { POE2_FOLLOW_REQUESTS } from './followed-build'
import { AI_ACCESS_REQUESTS } from './ai-access'
import { API_KEYS_REQUESTS } from './api-keys/api-keys'
import { GAME_FILES_REQUESTS } from './game-files'
import { ATTACHMENT_CHANNELS } from './attachments'
import { POE2_FORGET_CHANNELS } from './forget-me'
import { POE2_PICTURES_CHANNELS } from './game-pictures'
import { POE2_SAVED_DATA_CHANNELS } from './saved-data'
import { POE2_WINDOWS_HANDLED } from './windows/windows-state'
import { plainTextContextMenuTargetChannel } from '../editor/markdown/rich-markdown-context-menu'

/** Every channel the window may ask on; `changed` only ever goes the other way. */
function requests({ changed: _told, ...asked }: { changed: string }): string[] {
  return Object.values(asked)
}

/** Exact `ipcMain.handle` channels permitted in Path of Newbie. */
export const POE2_ALLOWED_IPC_HANDLE_CHANNELS: ReadonlySet<string> = new Set([
  ...POE2_BUILD_REQUESTS,
  POE2_ATLAS_CHANNELS.getData,
  // The person's points had only the window's storage, which reaches the disk seconds later: one
  // marked just before a crash was lost. They write one file of their own, whose name main knows,
  // as it does the one of the copy of a damaged file.
  POE2_ATLAS_CHANNELS.readPoints,
  POE2_ATLAS_CHANNELS.keepPoints,
  // main/poe2/atlas-tools/ask-window.ts: only text, and only to a call of the AI that main still waits for.
  POE2_ATLAS_CHANNELS.answered,
  // main/poe2/notebook/notebook-ipc.ts: the window's answer to a line the AI asked to note, by the id main
  // gave. It is a yes or no and one short text for that AI; it opens and writes nothing.
  NOTE_CHANNELS.answered,
  // `checkUp` goes with no arguments and `pieceWishes` with a place of the closed list and a level;
  // main/poe2/engine/pob-engine-ipc.ts and main/poe2/live/piece-wishes-ipc.ts check every one.
  ...requests(POE2_ENGINE_CHANNELS),
  WEB_CHANNELS.answer,
  WEB_CHANNELS.forgetSites,
  // Only a page the person moved may lead to their own browser, and only to the trade site.
  WEB_CHANNELS.pressed,
  ...requests(POE2_ACCOUNTS_CHANNELS),
  // main/poe2/antigravity/account-ipc.ts: both take nothing.
  ...Object.values(POE2_ANTIGRAVITY_CHANNELS),
  ...requests(POE2_SIGN_IN_CHANNELS),
  // main/poe2/report/report-ipc.ts: `cancel` takes the number of one of the person's own reports, and
  // `photo`, `mine`, `look`, `closed` and `closedTold` nothing. `photo` answers with this same window's page.
  ...requests(POE2_REPORT_CHANNELS),
  // main/poe2/swap/swap-ipc.ts checks every field; accept and undo take only the card's id.
  ...Object.values(POE2_SWAP_CHANNELS),
  // `look` and `choices` take nothing; to-game-ipc.ts checks `save`, which has no field for a place, and
  // `choose`, one of five fixed words.
  ...Object.values(POE2_TO_GAME_CHANNELS),
  // What was found of the item copied last, for the app's own window only: `get` takes nothing,
  // `setOn` and `setAsksSite` one yes or no, `siteTold` one of two words, `dismiss` a card's id of at most 80 letters. Of the last
  // values, `get` takes nothing and `searchAgain` such an id. Of the list of the copied ones, `watch`
  // takes one yes or no, `drop` such an id, and the others nothing.
  ...POE2_COPIED_ITEM_REQUESTS,
  // main/poe2/prices/prices-ipc.ts: takes nothing, and answers what our own file said last.
  POE2_PRICES_CHANNELS.get,
  // main/poe2/app-version/version-ipc.ts: `setOn` takes one yes or no, `step` one of
  // three words, and the others nothing.
  ...POE2_VERSION_REQUESTS,
  // main/poe2/count/count-ipc.ts: `setOn` takes one yes or no, and the others nothing.
  ...requests(POE2_COUNT_CHANNELS),
  // main/poe2/build/build-ipc.ts: `get` and `readNow` take nothing, `setOn` one yes or no, `take`
  // and `keep` the id of the news main itself told, of at most 80 letters.
  ...POE2_FOLLOW_REQUESTS,
  // main/poe2/live/live-ipc.ts checks every field and refuses the rest.
  ...POE2_LIVE_HANDLED,
  // main/poe2/session-help/session-help-ipc.ts: `get` takes nothing, `setFilter` and `setVendors` one
  // yes or no, `setBase` an id main gave, `clean` one change of a closed list, and `seen` one of two words.
  ...POE2_SESSION_HELP_REQUESTS,
  // main/poe2/plan/plan-ipc.ts takes a goal of three words and a yes or no to start, and otherwise
  // only the plan's id and a step's number; anything else is refused.
  ...requests(POE2_PLAN_CHANNELS),
  // main/poe2/improve/improve-ipc.ts: `start`, `stop` and `get` take nothing, and none of them reaches
  // the internet: a search on the trade site is an address the person opens.
  ...requests(POE2_IMPROVE_CHANNELS),
  // main/poe2/paths/path-ipc.ts takes the id of a kept build, the id of a path and, to rename, one
  // short line; anything else is refused, and the original is never changed nor taken out.
  ...requests(POE2_PATH_CHANNELS),
  // main/poe2/use-build/use-build-ipc.ts takes only the id of a card main gave, and `moves` nothing.
  ...requests(POE2_USE_BUILD_CHANNELS),
  // main/poe2/shopping: `mark` takes a known place, the offer's id and one of three words; it buys nothing.
  ...requests(POE2_SHOPPING_CHANNELS),
  // main/poe2/documents/documents-ipc.ts: `get` takes nothing, `leave`, `comeBack` and `erase` the id of one
  // page the AI made, and `save` the finished file of one with its name: the folder comes from the system's
  // picker, opened by main. The window never writes in a page.
  ...requests(POE2_DOCUMENTS_CHANNELS),
  // main/poe2/leveling/leveling-ipc.ts: `mark` takes a step of the plan on the screen and a yes or no,
  // `choose` a bonus and one of its options, `useOwn` a yes or no, `sayCampaign` one of two words with the name `readCampaign` gave, and the others nothing.
  ...requests(POE2_LEVELING_CHANNELS),
  // The person's choice of what the AI may read; `setMode` takes one of three words, `addFolder`
  // takes nothing and `removeFolder` only a folder already on the list.
  ...Object.values(GAME_FILES_REQUESTS),
  // How much the AI may do without asking; main checks each value and holds the warnings' answers.
  ...Object.values(AI_ACCESS_REQUESTS),
  // The person's own API keys: `save` takes one of three names and the key, which never comes back;
  // `use` and `erase` one of the names; `test` a model, for one question to the company's own address;
  // `spend` a conversation, for how much it used.
  ...Object.values(API_KEYS_REQUESTS),
  // What the person attaches: `keep` takes a name and bytes, never a path of the PC; the others take only
  // the path of a copy in Orca's attachment folder, and main refuses any other.
  ...Object.values(ATTACHMENT_CHANNELS),
  // Stops the conversations and erases the app's own copies of what the person wrote; no arguments.
  POE2_FORGET_CHANNELS.eraseCopies,
  // The game's pictures, so the window itself never reaches the internet: `get` takes the name of a
  // gem or piece, which main looks up in its own list, and never an address; `setOn` one yes or no.
  ...requests(POE2_PICTURES_CHANNELS),
  // main/poe2/saved-data/saved-data-ipc.ts refuses any argument; `goBack` closes and opens the app.
  ...Object.values(POE2_SAVED_DATA_CHANNELS),
  // Opens, sets and feeds our two small windows; the reason of each is written beside it.
  ...POE2_WINDOWS_HANDLED,
  'app:getIdentity',
  'app:getFloatingTerminalCwd',
  'app:setWindowMaterialSuppressed',
  'app:await-before-unload-checkpoint',
  'app:prepareTerminalStartupRestoration',
  'app:holdsStructuredAgentSessions',
  'app:quit',
  'app:reload',
  'fs:readFile',
  'fs:writeFile',
  'shell:openUrl',
  'settings:get',
  'settings:set',
  'ui:get',
  'ui:set',
  'ui:consumePendingOpenSettings',
  'ui:performNativeSelectionAction',
  'clipboard:readText',
  'clipboard:writeText',
  // main/poe2/print-image-policy.ts: only a real picture, kept with the conversation's attachments.
  'clipboard:saveImageAsTempFile',
  'window:isMaximized',
  'window:isActive',
  'session:get',
  'session:list-host-ids',
  'session:set',
  'session:patch',
  'session:patch-entries',
  'session:desktop-relays-version',
  'session:apply-desktop-relays',
  'session:flush',
  'runtime:getStatus',
  'runtime:call',
  'runtime:subscribe',
  'runtime:syncWindowGraph',
  'preflight:refreshAgents',
  'preflight:detectAgents',
  ...PROGRAM_ACCOUNT_CHANNELS,
  'rateLimits:get',
  ...POE2_VOICE_CHANNELS
])

/** Exact `ipcMain.on` channels permitted in Path of Newbie. */
export const POE2_ALLOWED_IPC_ON_CHANNELS: ReadonlySet<string> = new Set([
  'app:stage-before-unload-sync',
  'app:native-unload-received',
  'app:native-unload-prepared',
  'settings:get-sync',
  'ui:performNativePaste',
  'ui:sync-window-chrome',
  'ui:window-revealed',
  plainTextContextMenuTargetChannel,
  'window:minimize',
  'window:maximize',
  'window:request-close',
  'window:close-request-received',
  'window:confirm-close',
  'window:close-cancelled',
  'menu:popup',
  'runtime:unsubscribe',
  // The recording's direct line to the local recognizer; it carries only the recording's id here.
  'speech:audioPort'
])

export const isPoe2AllowedIpcHandleChannel = (channel: string): boolean =>
  POE2_ALLOWED_IPC_HANDLE_CHANNELS.has(channel)

export const isPoe2AllowedIpcOnChannel = (channel: string): boolean =>
  POE2_ALLOWED_IPC_ON_CHANNELS.has(channel)
