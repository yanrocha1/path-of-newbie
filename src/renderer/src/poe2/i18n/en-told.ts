import type { ptTold } from './pt-told'

export const enTold: Record<keyof typeof ptTold, string> = {
  setupTold: 'Before *you start*',
  toldBoth: 'Both are in Settings, to turn on or off whenever you want.',
  toldOne: 'It is in Settings, to turn on or off whenever you want.',
  toldPrice: 'The app looks up the price of the copied item',
  toldPriceText:
    'When you copy an item in the game, the app looks up its price on the official trade site. It does not use your account, and does not click or type in the game.',
  toldGame:
    'GGG, who makes the game, does not approve or guarantee any outside program. Using one is your own choice and responsibility.',
  toldRules: 'See the official rules',
  toldPriceOff:
    'Off. No price is looked up when you copy an item. To turn it on again: Settings, General.',
  toldPriceOffHere:
    'Off. No price is looked up when you copy an item. To turn it on again, use this switch.',
  toldPriceOffFailed:
    'It stopped now, but this could not be saved on this PC. If it stays like this, it comes back when the app opens again.',
  toldCountText:
    'Only a random number, the app version and the fact that it is open leave. Nothing about you.',
  toldCountOff: 'Off. Nothing leaves. To turn it on again: Settings, Data and cleanup.',
  toldOn: 'Turn on',
  setupMore: 'More below'
}
