import type { ptSets } from './pt-sets'

export const enSets: Record<keyof typeof ptSets, string> = {
  setPoints: '{n} of {all}',
  setFix: 'Correct it with the number in the game',
  setLookAgain: 'Your points changed since. Check the number in the game.',
  setRoomAsk: 'How many points does the game still let you put in set {n}?',
  setRoomSupposed: 'The app supposes {n}: the game does not tell which set each point went in.',
  setRoomYours: 'This is the number you gave.',
  setRoomOff:
    'By the game there are {n} here, and the app supposed {was}. Which ones differ, the log does not tell.',
  setRoomUse: 'Use',
  setRoomErase: 'Erase my number',
  setFull: 'Set {set} is full: refund {n} points this stage does not use.',
  setFullOne: 'Set {set} is full: refund 1 point this stage does not use.',
  setTight: 'Set {set}: {open} of the {all} still missing fit. Refund {n} for the rest.',
  setTightOne: 'Set {set}: {open} of the {all} still missing fit. Refund 1 for the rest.',
  setSeeWhich: 'See which',
  setPaidIn: '{n} in set {set}',
  setAnd: ' and ',
  setCanWait: 'It can wait: you can still put {what}.',
  setCost: 'Refunding costs gold in the game.',
  setBackOrder: 'Refund them in the order of the numbers, so no point is left loose.',
  setBackUnknown:
    'The app cannot tell which {n} they are. Refund in the order of the numbers until the game opens the places.',
  setBackDone: 'Back to the next point',
  setBackAt: 'Refund, {n}: {name}',
  setBackFirst: 'Refund points to go on'
}
