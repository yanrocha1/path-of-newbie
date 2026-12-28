import type { Poe2ToGameApi, ToGameLook } from '../../../../shared/poe2/to-game'

/** With no build taken to the game yet. */
export const pretendToGame: Poe2ToGameApi = {
  look: async () => null,
  save: async () => ({ status: 'cancelled' }),
  choices: async () => ({ follows: true }),
  choose: async () => ({ follows: true })
}

export const LOOK: ToGameLook = {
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
