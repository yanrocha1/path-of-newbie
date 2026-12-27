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
