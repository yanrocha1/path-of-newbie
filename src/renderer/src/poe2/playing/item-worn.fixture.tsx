// The copied item of someone the app knows little of, and one copied twice. The items are invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { useOwnPieces } from '../live/own-pieces-store'
import { CARD, inApp, type Story } from './pretend-app.fixture-data'

const ALONE: CopiedItemCard = {
  ...CARD,
  teach: true,
  result: {
    ...CARD.result!,
    answer: 'alone',
    place: { slot: 'Ring 1', out: null, skill: null },
    alone: {
      slot: 'Ring 1',
      why: 'unknown',
      goal: 'Far Band, Gold Ring',
      meets: 'some',
      lacks: ['fire']
    },
    reasons: [
      { is: 'gives', what: 'cold', amount: 30, percent: true, wanted: true, goal: 45 },
      { is: 'gives', what: 'life', amount: 55, percent: false, wanted: true, goal: null },
      { is: 'gives', what: 'mana', amount: 40, percent: false, wanted: false, goal: null }
    ]
  }
}
const SWAPPED: CopiedItemCard = {
  ...CARD,
  kept: { is: 'kept', slot: 'Ring 2', instead: ['Old Loop'], already: false, character: null },
  result: { ...CARD.result!, answer: 'same', against: 'mine', reasons: [] }
}
const CHARM: CopiedItemCard = {
  ...SWAPPED,
  head: { ...CARD.head, name: 'Doom Ward', base: 'Thawing Charm', kind: 'charm' },
  text: 'Item Class: Charms\r\nRarity: Rare\r\nDoom Ward\r\nThawing Charm',
  kept: { is: 'kept', slot: 'Charm 1', instead: ['Old Ward'], already: false, character: null }
}

const copied = (card: CopiedItemCard, more: Partial<Story> = {}) => {
  const shown = inApp({ isNew: true, card, ...more })
  return {
    ...shown,
    interact: async (...all: Parameters<NonNullable<typeof shown.interact>>) => {
      await shown.interact?.(...all)
      const slot = card.kept?.is === 'kept' ? card.kept.slot : null
      useOwnPieces.setState({ worn: slot && { card: card.id, slot } })
    }
  }
}

export const fresh = copied(ALONE)
export const freshEnglish = copied(ALONE, { language: 'en' })
export const swapped = copied(SWAPPED)
export const swappedCharmEnglish = copied(CHARM, { language: 'en' })

/** All of an item with nothing of the person to compare it with: every line, and its search. */
const FIVE: CopiedItemCard = {
  ...ALONE,
  text: `${CARD.text}\r\n--------\r\n+80 to maximum Life\r\n+35% to Fire Resistance`,
  asksWorth: true,
  worth: {
    is: 'range',
    total: 37,
    at: 0,
    league: 'Pretend League',
    search: {
      status: { option: 'available' },
      type: 'Sapphire Ring',
      stats: [],
      filters: { type_filters: { filters: {} } }
    },
    low: 2,
    high: 3,
    currency: 'exalted',
    trust: 'high',
    why: 'many-near',
    sellers: 9
  },
  result: {
    ...ALONE.result!,
    alone: {
      slot: 'Ring 1',
      why: 'unknown',
      goal: null,
      meets: null,
      lacks: [],
      more: 2,
      rest: [
        { is: 'gives', what: 'lightning', amount: 15, percent: true, wanted: false, goal: null },
        { is: 'gives', what: 'str', amount: 12, percent: false, wanted: false, goal: null }
      ]
    }
  }
}
const lines = (...says: readonly string[]): Story['lines'] =>
  says.map((one, at) => ({ key: one, says: [one], value: 30 + at, min: 25, counted: at < 2 }))
const LINES_PT = lines(
  '+30% à resistência a dano de frio',
  '+31 de Vida máxima',
  '+32 de Mana máxima'
)
const LINES_EN = lines('+30% to Cold Resistance', '+31 to maximum Life', '+32 to maximum Mana')
export const cut = copied(FIVE)
export const whole = copied(FIVE, { lines: LINES_PT, click: '.copied-all' })
export const wholeEnglish = copied(FIVE, { lines: LINES_EN, click: '.copied-all', language: 'en' })
/** The conversation, closed, has a card with this button too. */
const searchOpen = (language: 'pt' | 'en'): ReturnType<typeof copied> => {
  const lines = language === 'pt' ? LINES_PT : LINES_EN
  const shown = copied(FIVE, { lines, click: '.copied-all', language })
  return {
    ...shown,
    interact: async (...all) => {
      await shown.interact(...all)
      document.querySelector<HTMLElement>('.pl-over .copied-adjust button')?.click()
    }
  }
}
export const wholeSearch = searchOpen('pt')
export const wholeSearchEnglish = searchOpen('en')
