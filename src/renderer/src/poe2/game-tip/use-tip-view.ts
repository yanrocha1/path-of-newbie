import { useMemo } from 'react'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { usePrices } from '../prices/prices-store'
import { withAuthor } from './author-tip'
import { gemTip } from './gem-tip'
import { useGameTexts } from './game-texts'
import { itemTip } from './item-tip'
import { pointTip, wordsTip } from './point-tip'
import type { TipContext, TipSubject, TipView } from './tip-view'
import { useGameWords } from './use-game-words'

function tipOf(subject: TipSubject, context: TipContext): TipView {
  switch (subject.kind) {
    case 'item':
      return itemTip(subject, context)
    case 'gem':
      return gemTip(subject, context)
    case 'point':
      return pointTip(subject, context)
    case 'words':
      return wordsTip(subject)
    case 'ready':
      return subject.view
  }
}

/** Turns what a hint is about into its words, for whoever is on the screen now. */
export function useTipWriter(): (subject: TipSubject) => TipView {
  const texts = useText()
  const words = useGameWords()
  const bases = useGameTexts((state) => state.bases)
  const gems = useGameTexts((state) => state.gems)
  const prices = usePrices((state) => state.prices)
  const character = useShownCharacter()
  return useMemo(() => {
    const attributes = character?.more?.attributes
    const short = character?.more?.short
    const context: TipContext = {
      ...texts,
      words,
      bases,
      gems,
      prices,
      person: {
        level: character?.level ?? null,
        str: attributes?.strength ?? null,
        dex: attributes?.dexterity ?? null,
        int: attributes?.intelligence ?? null,
        ...(short && { short }),
        ...(character?.more?.most && { most: character.more.most })
      }
    }
    return (subject) =>
      subject.kind === 'ready'
        ? subject.view
        : withAuthor(tipOf(subject, context), subject.author, context)
  }, [texts, words, bases, gems, prices, character])
}

export function useTipView(subject: TipSubject | null): TipView | null {
  const write = useTipWriter()
  return useMemo(() => subject && write(subject), [subject, write])
}
