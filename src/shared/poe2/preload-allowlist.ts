/** Exact `window.api` namespaces and member names exposed to the renderer process. */
export const POE2_ALLOWED_PRELOAD_API: Readonly<Record<string, readonly string[]>> = {
  platform: ['get'],
  // Plain names on purpose: the build reads this list as text to check the finished preload.
  // importDropped hands over the name and text of a file the person dropped on the window; main takes
  // only an .xml or a .build, under the same limits as a chosen file, and never a path.
  poe2Build: [
    'getCurrent',
    'importCode',
    'importLink',
    'importFile',
    'importDropped',
    'listFound',
    'importFound',
    // The builds a guide's own export button gave, after the person pressed it. Only the ids of that
    // list are taken; onBrought tells of a new one and carries no text of the file.
    'listBrought',
    'importBrought',
    // The phases of a guide, one file each. keepFiles takes the names and bytes of files the person
    // dropped, .build or a .zip of them, and keepFound the ids of listFound: both only put them beside
    // the ones above. partsOf and joinParts take ids and levels, and never a path or a text.
    'keepFiles',
    'keepFound',
    'partsOf',
    'joinParts',
    // The person's own builds: names and ids of the ones they brought. One of those ids puts it on the
    // screens or takes it out of the list, and keepStage keeps which stage they look at. No path.
    'listKept',
    'useKept',
    'removeKept',
    'keepStage',
    // A short name for one of them, which of them a character seen in the game is of, by the ids main
    // gave, and the points marked by hand in it: numbers of the tree, and nothing else.
    'renameKept',
    'linkCharacter',
    'keepMarked',
    // The number of free points of each set of weapons, beside those points.
    'keepRooms',
    // Two numbers with limits and the name of a skill, for the estimate of a Herald.
    'keepPace',
    'clear',
    'onChanged',
    'onKeptChanged',
    'onBrought'
  ],
  // The screen cannot say which file: the Atlas is read without arguments, and keepPoints takes only
  // the person's points, checked by src/shared/poe2/atlas/atlas-points-text.ts.
  poe2Atlas: ['getData', 'readPoints', 'keepPoints', 'onAsked', 'answered'],
  // What the AI asks to note comes to the window, which keeps the notebook and answers with a sentence.
  poe2Notebook: ['onAsked', 'answered'],
  poe2Engine: [
    'getCalculated',
    'selectPhase',
    'swapItem',
    'swapNode',
    'undo',
    // The build's numbers with the other set of weapons. The same check as `selectPhase`, and it only reads.
    'numbersAt',
    // What the build on the screen lacks, for the Build tab. It takes nothing and only reads.
    'checkUp',
    // What to look for in the piece the person clicked: a place and a level go, and it only reads.
    'pieceWishes',
    // Not 'gemGains' nor 'stopGemGains': with a real build of eleven gems it held the engine for ten
    // seconds and another question waited five. The order of the gems does without that last tie.
    'getTreeData',
    'onChanged'
  ],
  // Google's sign-in by the official program; both take nothing.
  poe2Antigravity: ['signIn', 'cancel'],
  poe2Accounts: ['get', 'onChanged', 'select', 'refreshLimits', 'rename', 'remove'],
  // The person's yes or no to what a page of the Browser tab asked, the news of those questions, and
  // "log me out of every site", which takes nothing.
  poe2Web: ['answer', 'forgetSites', 'pressed', 'onEvent'],
  poe2SignIn: ['current', 'openAgain', 'copyLink', 'useCode', 'sendCode', 'onChanged'],
  // People without a programmer's tools need a way to say what failed. No call takes a path or
  // an address: preview writes a report to read, save and send take the one last shown. Send goes only
  // to the address of our own file (report/send-address.json), only after the person pressed: without internet it waits on this PC, and cancel takes it out by its number.
  // photo gives this window's own page and never the desktop. mine and look list what was sent from this
  // PC, without the secrets. closed says whether the app closed by itself, and closedTold that it was offered.
  poe2Report: [
    'preview',
    'save',
    'canSend',
    'send',
    'photo',
    'mine',
    'look',
    'cancel',
    'closed',
    'closedTold',
    'onChanged'
  ],
  // The swap the AI suggests, for the person to accept or undo in the conversation. It names pieces
  // and gives the person's own item; never a path, a number or a whole build. Only the app's copy
  // of the build changes, and undo gives back the earlier one.
  poe2Swap: ['check', 'accept', 'undo', 'refused'],
  // The build written as a file of the game's own planner, from a button of the Build tab. The window
  // gives only the words of each point and gem: the folder is the game's own, found by main, or comes
  // from the system's picker, and a file the app did not write is replaced only after the person says
  // so. `choose` takes one of five fixed words: turn the following on or off, the offer was seen or
  // refused, leave a file alone.
  poe2ToGame: ['look', 'save', 'choices', 'choose'],
  // The plan of small steps, for the same purpose. The window asks for one, may stop the search, and
  // accepts or undoes the step on its screen; the engine alone finds the changes and their numbers.
  poe2Plan: ['start', 'cancel', 'get', 'accept', 'undo', 'onChanged'],
  // What to improve in the build, without any AI: the window only starts it, stops it and reads what the
  // engine found. Accepting a step goes through the plan above.
  poe2Improve: ['start', 'stop', 'get', 'onChanged'],
  poe2Shopping: ['get', 'mark', 'onChanged'],
  // The pages the AI makes. The window reads them, takes one out, brings it back or undoes its last change by its id, and hands
  // over a finished file for main to write where the person says; it never gives a place nor changes one.
  poe2Documents: ['get', 'leave', 'comeBack', 'undo', 'erase', 'save', 'onChanged'],
  // The road of the campaign, and whether the person ended it: files of ours, whose names main knows.
  poe2Leveling: [
    'get',
    'mark',
    'choose',
    'tookAll',
    'useOwn',
    'readCampaign',
    'sayCampaign',
    // The numbers the game shows, as whole numbers, which mark bonuses of the campaign of that character.
    'matchGame',
    'tookRest',
    'onChanged'
  ],
  // The person's own paths inside a build, beside the guide's original. The window lists them, puts one
  // on the screens, keeps one the conversation offered, gives it a short name, takes it out and asks for
  // the numbers of two. A build of another class is kept in My builds, and `undo` takes back that one
  // alone. It sends ids main gave and that name; never a place, a number or a build.
  poe2Path: [
    'list',
    'get',
    'use',
    'keep',
    'undo',
    'code',
    // Goes with "Delete all conversations": what they offered and nobody kept. It takes nothing.
    'forgetOffers',
    'rename',
    'remove',
    'compare',
    'onChanged'
  ],
  // The card of a build the AI found for the person to use: its id is all the window sends, and `moves` says
  // which conversation goes with which kept build.
  poe2UseBuild: ['get', 'use', 'goBack', 'moves', 'moved', 'onChanged'],
  // What the AI may read on this PC. Reading itself has no channel: the screen only says yes or no,
  // and a folder comes from the system's picker, opened by main.
  poe2GameFiles: ['getState', 'setMode', 'addFolder', 'removeFolder', 'dismiss', 'onChanged'],
  // How much the AI may do without asking. What it asks is answered in the conversation itself.
  poe2AiAccess: ['getState', 'setNewChatMode', 'told', 'onChanged'],
  // The person's own API keys. A key goes in once; the screen only ever gets its last four letters.
  poe2ApiKeys: ['getState', 'save', 'use', 'erase', 'test', 'spend', 'onChanged'],
  // The files the person puts in the conversation. The window hands over bytes and gets a copy's path.
  poe2Attachments: ['keep', 'look', 'open'],
  // "Forget what I wrote about me". It takes nothing, so the screen cannot say what to erase.
  poe2Forget: ['eraseCopies'],
  poe2Pictures: ['isOn', 'setOn', 'get', 'onChanged'],
  // What did not open after an update: which parts, and the person's yes or no to the copy. None takes
  // anything, so the screen can name neither a file nor a copy.
  poe2SavedData: ['get', 'goBack', 'leave'],
  // The second screen and the mini window: open them, set them, and send what they show. `onOpenChat`
  // only tells the app which of its own conversations a question kept in the mini window came from,
  // and `onPlaying` what was pressed on the panel there: a level, a point, or a tab to open.
  poe2Windows: [
    'get',
    'change',
    'publish',
    'answerQuestion',
    'onChanged',
    'onAsked',
    'onOpenChat',
    'onPlaying'
  ],
  // The item the person copied in the game, when they turned this on. The screen says yes or no and
  // closes the card; it cannot ask for the clipboard, and `onWanted` only tells it which button was
  // pressed in the mini window. `setAsksSite` is the person's yes or no to looking for the item on the
  // official trade site: the screen never says what to look for, main reads it from the copied text.
  // `siteTold` only says that the notice about it was seen or answered.
  // `checkCloser` is a press of the person, once for each item: it only names the card on the screen.
  // `adjust` is another one: it says which lines of that card count and the least of each, and main
  // checks them against the lines it read itself. `linesToAdjust` and `dropAdjusted` ask no site.
  poe2CopiedItem: [
    'get',
    'setOn',
    'setAsksSite',
    'siteTold',
    'checkCloser',
    'linesToAdjust',
    'adjust',
    'dropAdjusted',
    'dismiss',
    'onChanged',
    'onWanted'
  ],
  // The last items with a value. `searchAgain` names one by main's own id, and heeds `setAsksSite`.
  poe2LastValues: ['get', 'searchAgain', 'onChanged'],
  // What was copied since the app opened, in order. The screen says when the list is open, takes one
  // out by main's own id and empties it: it never says what an item is, nor asks for any price.
  poe2CopiedList: ['get', 'watch', 'drop', 'restart', 'onChanged'],
  // Uniques have a price worth knowing, and main reads it from one file of ours. The screen only
  // hears the whole list: it never says an address, nor which item it looks at.
  poe2Prices: ['get', 'onChanged'],
  // People get each version by hand, so the app tells them when there is a later one. The screen says
  // yes or no, asks to look now, and closes the notice. `download` opens in the person's own browser
  // the address main read and checked, and `checkFile` opens the system's file picker and only says
  // whether that is the published file: the screen never gives nor gets an address or a path.
  // `step` only carries one of three words, the person's press: main downloads the version of the notice
  // from GitHub, stops it, or opens its installer when it is the published file and no game is open.
  poe2Version: ['get', 'setOn', 'askNow', 'download', 'checkFile', 'dismiss', 'step', 'onChanged'],
  // How many use the app. The screen says yes or no, that the notice is there and that it was closed. It
  // never gets the drawn number, nor says what leaves nor where to: main does, and only main.
  poe2Count: ['get', 'setOn', 'shown', 'close', 'onChanged'],
  // The person saves their build in Path of Building and the app shows the new one. The screen turns
  // it on or off, asks to read that same file now, and says which build stays. It never names a file:
  // only its name comes back, and the file is one the person chose in `poe2Build`.
  poe2Follow: ['get', 'setOn', 'readNow', 'take', 'keep', 'onChanged'],
  // The level and the passive points the game writes in its own log, when the person turned this on.
  // The screen says yes or no, asks for the system's folder picker, and answers which character it is;
  // it never says a path nor gets a line of the log. `setAi` is their yes or no to the AI being told of
  // that character with their messages: main writes those words, the screen sends none.
  // `correct` takes one whole number, how many points the person says to have when the reading missed
  // some, or null to forget it; it is kept beside what was read and changes none of that.
  // `playing` takes the id of one of the kept builds, for a character the game told nothing of yet.
  // `levelDone` marks as done what the last levels changed: the id main gave, the level and the names of
  // skills that were on the screen, kept beside what was read so that it is not shown again.
  // `numbers` takes nothing and measures the person as they are now; `wear` keeps the pieces they
  // pressed "I'm wearing it" on, `undoWear` takes back the last change, or only the one it names, `rightPlace` passes one of
  // them to another place of its kind, `passWeapons` passes at most four of them between hands, and
  // `takeOff` takes only names of places. `givePieces` says which character the pieces kept without one are of, by the ids main gave,
  // `forgetPieces` takes nothing and forgets those of all, and `movePieces` takes two of those ids and the
  // name of a place, to pass a piece to the right character. None of them touches the build.
  poe2Live: [
    'get',
    'setOn',
    'setAi',
    'chooseFolder',
    'answer',
    'correct',
    'mark',
    'undoMark',
    // One small number, of one of the two sets of weapons of the character on the screen.
    'sayRoom',
    'playing',
    'levelDone',
    'onChanged',
    'numbers',
    // Those measured last, kept on this PC. It takes which set of weapons and only reads.
    'lastNumbers',
    // The person's numbers with one piece of the build on. It takes a place of the build and only reads.
    'numbersWith',
    // The three attributes the game shows, as small whole numbers, or null to forget them.
    'sayAttributes',
    // What the build will ask of the person, and where to get it. Both take nothing and only read.
    'ahead',
    'whereToGet',
    // How each character was at each level and piece. Takes nothing and only reads.
    'shots',
    'getPieces',
    'wear',
    'undoWear',
    'rightPlace',
    'passWeapons',
    'takeOff',
    // Only names of places: the person wears nothing there, and the app stops asking.
    'sayBare',
    'givePieces',
    'forgetPieces',
    'movePieces',
    'onPiecesChanged'
  ],
  // The loot filter of the build and the reminder of the vendors. The screen says yes or no, picks one of
  // the filters main found by main's own id, and says a notice was seen: never a path nor a word of the
  // file. Main writes one file of its own name in the game's folder, and touches no other. `neverSink` is
  // one of five words, or the id main gave a change of the AI, to undo it: the version, the address and the files are main's business.
  poe2SessionHelp: [
    'get',
    'look',
    'setFilter',
    'setBase',
    'clean',
    'neverSink',
    'setVendors',
    'seen',
    'onChanged'
  ],
  app: [
    'getIdentity',
    'getFloatingTerminalCwd',
    'setWindowMaterialSuppressed',
    'stageBeforeUnloadSync',
    'awaitBeforeUnloadCheckpoint',
    'prepareTerminalStartupRestoration',
    'holdsStructuredAgentSessions',
    'onStructuredAgentSessionsHeldChanged',
    'quit'
  ],
  fs: ['readFile', 'writeFile'],
  shell: ['openUrl'],
  settings: ['get', 'getSync', 'set', 'onChanged'],
  ui: [
    'get',
    'set',
    'setWithAck',
    'onStateChanged',
    'onOpenSettings',
    'consumePendingOpenSettings',
    'readClipboardText',
    'writeClipboardText',
    // A picture pasted or picked for the next message; ipc-guard.ts checks its bytes.
    'saveClipboardImageAsTempFile',
    'performNativePaste',
    'performNativeSelectionAction',
    'markPlainTextContextMenuTarget',
    'onAppMenuPaste',
    'onEditableContextPaste',
    'onAppMenuSelectionAction',
    'getZoomLevel',
    'setZoomLevel',
    // Ctrl and plus, minus or zero, which the main window takes before the page: only which of them.
    'onTerminalZoom',
    'hasNativeTitleBarOverlay',
    'syncWindowChrome',
    'minimize',
    'maximize',
    'isMaximized',
    'onMaximizeChanged',
    'isWindowActive',
    'onWindowActiveChanged',
    'requestClose',
    'popupMenu',
    'onWindowCloseRequested',
    'confirmWindowClose',
    'cancelWindowClose',
    'notifyWindowRevealed',
    'onFullscreenChanged',
    'onWindowWillMove',
    'onSystemResumed'
  ],
  session: [
    'get',
    'listHostIds',
    'set',
    'patch',
    'patchEntries',
    'desktopRelaysVersion',
    'applyDesktopRelays',
    'flush'
  ],
  // syncWindowGraph: main/poe2/window-presence-policy.ts lets it say only that the window is here.
  runtime: ['getStatus', 'call', 'subscribe', 'syncWindowGraph', 'onNativeChatLaunchDraftResolved'],
  preflight: ['refreshAgents', 'detectAgents'],
  claudeAccounts: [
    'list',
    'add',
    'select',
    'reauthenticate',
    'cancelPendingLogin',
    'onSelectedElsewhere'
  ],
  codexAccounts: ['list', 'add', 'reauthenticate', 'cancelPendingLogin'],
  rateLimits: ['get', 'onUpdate', 'onUsageUpdate'],
  // Kept to one local model by main/poe2/voice-policy.ts. Left out: the online engines, their keys,
  // and handing the text to an AI to clean up.
  speech: [
    'getModelStates',
    'downloadModel',
    'cancelDownload',
    'deleteModel',
    'startDictation',
    'feedAudio',
    'stopDictation',
    'cancelDictation',
    'onPartialTranscript',
    'onFinalTranscript',
    'onSpeechPending',
    'onDownloadProgress',
    'onReady',
    'onStopped',
    'onError'
  ]
}
