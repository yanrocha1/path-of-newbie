// The way of the build into the game, over the Build tab of the invented app.
import type { ToGameLook } from '../../../../shared/poe2/to-game'
import { inApp } from '../playing/pretend-app.fixture-data'

const LOOK: ToGameLook = {
  id: 'pretend',
  name: 'Pretend Lich',
  stages: [
    { from: 12, to: 27, points: 15, gems: 3, items: 8 },
    { from: 28, to: 44, points: 35, gems: 5, items: 12 },
    { from: 45, to: 64, points: 55, gems: 6, items: 13 },
    { from: 65, to: 89, points: 83, gems: 6, items: 13 },
    { from: 90, to: 100, points: 117, gems: 6, items: 13 }
  ],
  isGuessed: true,
  points: [],
  pointGains: {},
  swapsAt: null,
  skills: [],
  items: [],
  left: {
    jewels: 2,
    metaGems: ['Cast on Critical'],
    supports: [],
    gemsOff: 1,
    gemsUnknown: 0,
    points: 0,
    runes: 4,
    items: 0,
    stages: [],
    ascendancy: false
  },
  written: null,
  hasPlace: true,
  offers: false,
  mayFollow: true
}
const FILE = 'Pretend Lich.build'
const FRESH = { fileName: FILE, isOld: false, follows: true, isTouched: false }
const OLD: ToGameLook = { ...LOOK, written: { ...FRESH, isOld: true, follows: false } }
const OFFER: ToGameLook = { ...LOOK, offers: true }
const TOUCHED: ToGameLook = { ...LOOK, written: { ...FRESH, isOld: true, isTouched: true } }
const base = { tab: 'build', level: 30, toGame: LOOK } as const
const SAVED = { status: 'saved', fileName: FILE, isInGame: true } as const
const ASKS = { status: 'asks', fileName: FILE } as const
/** In a low window a notice is only its title, until it is pressed. */
const OFFERED = 'Veja a build dentro do jogo'
const CHANGED = 'O arquivo no jogo foi mudado'
const TAKE = 'Levar para o jogo'

/** Without the item copied last, the notice is in front. */
const offered = { ...base, card: null, toGame: OFFER } as const
export const offer = inApp({ ...offered, press: [OFFERED] })
export const offerFolded = inApp(offered)
export const offerInPlaying = inApp({ ...offered, tab: 'playing' })
export const offerEnglish = inApp({
  ...offered,
  language: 'en',
  press: ['See the build inside the game']
})
export const taken = inApp({ ...offered, toGameSaved: SAVED, press: [OFFERED, TAKE] })
export const takenEnglish = inApp({
  ...offered,
  language: 'en',
  toGameSaved: SAVED,
  press: ['See the build inside the game', 'Take to the game']
})
export const touched = inApp({ ...offered, toGame: TOUCHED, press: [CHANGED] })
export const touchedAsks = inApp({
  ...offered,
  toGame: TOUCHED,
  toGameSaved: ASKS,
  press: [CHANGED, 'Escolher o que fazer']
})
export const touchedEnglish = inApp({
  ...offered,
  language: 'en',
  toGame: TOUCHED,
  press: ['The file in the game was changed']
})

export const button = inApp(base)
export const buttonUpdate = inApp({ ...base, toGame: OLD })
export const buttonFresh = inApp({ ...base, toGame: { ...LOOK, written: FRESH } })
export const dialog = inApp({ ...base, press: [TAKE] })
export const dialogEnglish = inApp({ ...base, language: 'en', press: ['Take to the game'] })
export const dialogNoPlace = inApp({
  ...base,
  toGame: { ...LOOK, hasPlace: false },
  press: [TAKE]
})
export const dialogUpdate = inApp({ ...base, toGame: OLD, press: ['Atualizar no jogo'] })
export const dialogAsks = inApp({ ...base, toGameSaved: ASKS, press: [TAKE, 'Outra pasta'] })
export const dialogSaved = inApp({
  ...base,
  toGameSaved: { ...SAVED, isInGame: false },
  press: [TAKE, 'Outra pasta']
})
export const settings = inApp({
  ...base,
  over: 'settings',
  press: ['Personagem e build']
})
