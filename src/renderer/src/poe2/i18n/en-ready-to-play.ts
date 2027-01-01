import type { ptReadyToPlay } from './pt-ready-to-play'

export const enReadyToPlay: Record<keyof typeof ptReadyToPlay, string> = {
  readyOpenTitle: 'Features *while you play*',
  setupPlay: 'Features *while you play*',
  setupPlayNote: 'I left these on. Turn off what you do not want.',
  readyGo: 'Turn on and continue',
  readyFollow:
    'Your tree moves with you. Reads a game file on this PC; the AI knows only if you ask.',
  readyFollowNever:
    'Conversations, players’ names and everything else in the file are ignored at once.',
  readyCopied:
    'Ctrl+C on an item shows, over the game, if it fits. Any other copied text is ignored.',
  readyValue:
    'Looks up the copied item’s price on the official trade site. Only the item goes, never your account.',
  readyFilter: 'Highlights what your build needs. Makes only the app’s file; yours stays as it is.',
  readyPictures:
    'Gems and items in the game’s art, downloaded from the official site or the PoE2 Wiki when shown.',
  readyFilterHow: 'In the game, choose it just once: Options > Game > Item Filter > {name}.',
  readyFilterOver:
    'On top of your {under}. In the game, once: Options > Game > Item Filter > {name}.',
  readyNoGame: 'I did not find the game’s folder. Open the game once and I turn it on.',
  readyNoFilterFolder:
    'I did not find the game’s folder. Open the game once and the filter comes in by itself.',
  readyOnlyOver: 'The result already shows in the app. Only over the game is missing.',
  readyMore: 'Learn more',
  readyMoreOf: 'Learn more: {name}',
  readyFailed: 'I could not change that now. Try again.',
  readyUpdated: 'Turn on the features *while you play?*',
  readyUpdatedNote: 'These are off. Nothing turns on without your click.',
  readyAll: 'Turn everything on',
  readyOpen: 'Features while you play',
  readyOpenNote: 'Turn on or off what you like. It counts right away.',
  readyOpenText: 'Turn them on or off, all on one screen.',
  readyTurnOnOf: 'Turn on: {name}',
  readyAiMissed: 'The AI needs to know how you are in the game',
  readyPlaySummary: 'While you play',
  readyPlayAll: 'Everything on',
  readyPlaySome: '{n} of {total} on',
  readyPlayNone: 'Everything off'
}
