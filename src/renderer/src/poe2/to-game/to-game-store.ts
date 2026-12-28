import { create } from 'zustand'
import type {
  ToGameChoice,
  ToGameChoices,
  ToGameLook,
  ToGameRequest,
  ToGameSaved
} from '../../../../shared/poe2/to-game'
import { loadGameRecords, loadGameWords, useGameTexts, wordsIn } from '../game-tip/game-texts'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { treeOf } from '../tree/use-tree-data'
import { entryWords } from './entry-words'

/** `look`: what the file of the build on the screen would tell; null while it is not known. `taken`: the
 *  name of the build a notice just took to the game, until the person closes what to do there. */
export const useToGame = create<{ look: ToGameLook | null; taken: string | null }>(() => ({
  look: null,
  taken: null
}))

let asked = 0

export async function lookAgain(): Promise<void> {
  const own = (asked += 1)
  const look = await window.api.poe2ToGame.look().catch((error: unknown) => {
    console.error('[poe2] what the game would take was not read', error)
    return null
  })
  if (own === asked) {
    useToGame.setState({ look })
  }
}

/** Another build is on the screen: the look of the last one no longer counts. */
export function forgetLook(): void {
  asked += 1
  useToGame.setState({ look: null })
}

async function wordsOf(look: ToGameLook): Promise<Record<string, string>> {
  const { gameLanguage } = usePoe2Preferences.getState()
  // The ids of the file are of the present tree, whatever tree the build was made in.
  const [tree] = await Promise.all([treeOf('1_0'), loadGameRecords(), loadGameWords(gameLanguage)])
  return entryWords(look, {
    texts: textsIn(gameLanguage),
    words: wordsIn(gameLanguage),
    gems: useGameTexts.getState().gems,
    tree
  })
}

export async function takeToGame(look: ToGameLook, to: ToGameRequest['to']): Promise<ToGameSaved> {
  try {
    const saved = await window.api.poe2ToGame.save({ id: look.id, notes: await wordsOf(look), to })
    // Nobody sees the answer to what nobody pressed: the look tells why it was not done.
    if (saved.status === 'saved' || saved.status === 'build-changed' || to === 'follow') {
      await lookAgain()
    }
    return saved
  } catch (error) {
    console.error('[poe2] the build was not written for the game', error)
    return { status: 'failed' }
  }
}

export const chooseToGame = (choice: ToGameChoice): Promise<ToGameChoices | null> =>
  window.api.poe2ToGame.choose(choice).catch((error: unknown) => {
    console.error('[poe2] the choice about the game was not kept', error)
    return null
  })
