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
  setRoomMost: 'At your level the game shows {n} at most.',
  setRoomUse: 'Use',
  setRoomErase: 'Erase my number',
  setFull: 'Set {set} is full: refund {n} points this stage does not use.',
  setFullOne: 'Set {set} is full: refund 1 point this stage does not use.',
  setFullSome: 'Set {set} is full: refund {n} points.',
  setFullSomeOne: 'Set {set} is full: refund 1 point.',
  setReturns: '{n} of them come back later.',
  setReturnsOne: '1 of them comes back later.',
  setReturnsIt: 'It comes back later.',
  setNoWhich: 'The app cannot tell which.',
  setCheck: 'Set {set}: check in the game how many points still fit.',
  setTell: 'Enter it',
  setCheckFirst: 'Check the game to go on',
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
  setBackDone: 'Go back',
  setBackAt: 'Refund, {n}: {name}',
  setBackFirst: 'Refund points to go on'
}
