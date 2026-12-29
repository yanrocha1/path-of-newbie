import { useMemo } from 'react'
import { officialGem } from '../../../../shared/poe2/build/game-names'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { useGameWords } from '../game-tip/use-game-words'

/** The card with what the item says of itself in the language the person reads. */
export function cardInWords(card: CopiedItemCard, words: GameWords): CopiedItemCard {
  const { about, head } = card
  if (!about?.line) {
    return card
  }
  const gem = officialGem(head.name ?? '')
  const line = gem ? words.about(gem, about.line) : words.line(about.line)
  return line === about.line ? card : { ...card, about: { ...about, line } }
}

export function useCardInWords(card: CopiedItemCard): CopiedItemCard {
  const words = useGameWords()
  return useMemo(() => cardInWords(card, words), [card, words])
}
