import type { ptReadyToPlay } from './pt-ready-to-play'

export const enReadyToPlay: Record<keyof typeof ptReadyToPlay, string> = {
  readyOpenTitle: 'Get *ready to play*',
  setupPlay: 'All ready *to play*',
  setupPlayNote: 'I left these on. Turn off what you do not want.',
  readyGo: 'Turn on and continue',
  readyFollow:
    'Your tree moves with you. Reads a game file on this PC; the AI knows only if you ask.',
  readyFollowNever:
    'Conversations, players’ names and everything else in the file are ignored at once.',
  readyCopied:
    'Ctrl+C on an item says, over the game, if it fits. Any other copied text is ignored.',
  readyValue:
    'Says what the item is worth. Only the item goes to the official site, never your account.',
  readyFilter: 'Highlights what your build needs. Makes only the app’s file; yours stays as it is.',
  readyPictures: 'Gems and items in the game’s art, downloaded from the official site when shown.',
  readyFilterHow: 'In the game, choose it just once: Options > Game > Item Filter > {name}.',
  readyFilterOver:
    'On top of your {under}. In the game, once: Options > Game > Item Filter > {name}.',
  readyNoGame: 'I did not find the game’s folder. Open the game once and I turn it on.',
  readyNoFilterFolder:
    'I did not find the game’s folder. Open the game once and the filter comes in by itself.',
  readyOnlyOver: 'The answer already shows in the app. Only over the game is missing.',
  readyMore: 'Learn more',
  readyMoreOf: 'Learn more: {name}',
  readyFailed: 'I could not change that now. Try again.',
  readyUpdated: 'Want everything *ready to play?*',
  readyUpdatedNote: 'These are off. Nothing turns on without your click.',
  readyAll: 'Turn everything on',
  readyOpen: 'Get set to play',
  readyOpenNote: 'Turn on or off what you like. It counts right away.',
  readyOpenText: 'What helps while you play, all on one screen.',
  readyTurnOnOf: 'Turn on: {name}',
  readyAiMissed: 'The AI needs to know how you are in the game',
  readyPlaySummary: 'To play',
  readyPlayAll: 'Everything on',
  readyPlaySome: '{n} of {total} on',
  readyPlayNone: 'Everything off',
  readyValueLink: 'Turn on the value search',
  findReady: 'turn on everything start follow filter value'
}
