import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import {
  ENGLISH_WORDS,
  gameWords,
  mixedWords,
  type GameLanguage,
  type GameTranslation,
  type GameWords
} from '../../../../shared/poe2/game-language'

/** A number at every level of the gem, or the same at all. */
export type ByLevel<Value = number> = Value | readonly (Value | null)[]
/** The sentence, then the numbers of `{0}`, `{1}`... */
export type GemLine = readonly [text: string, ...numbers: ByLevel<number | string | boolean>[]]

export type GemPart = {
  readonly label?: string
  readonly crit?: ByLevel
  readonly damage?: ByLevel
  readonly lines: readonly GemLine[]
  readonly quality?: {
    /** What it adds to numbers the part already says. */
    readonly more?: readonly GemLine[]
    /** By sentence with the sum, those of the part it takes the place of ("1 time", "2 times"). */
    readonly instead?: Readonly<Record<string, readonly string[]>>
    readonly lines?: readonly GemLine[]
  }
}

export type GemEffect = {
  readonly about?: string
  readonly cast?: number
  readonly level?: ByLevel
  readonly cost?: ByLevel<string>
  readonly crit?: ByLevel
  readonly cooldown?: ByLevel
  readonly uses?: ByLevel
  readonly spirit?: ByLevel
  readonly speed?: ByLevel
  readonly attackTime?: ByLevel
  readonly damage?: ByLevel
  readonly costMore?: ByLevel
  readonly parts: readonly GemPart[]
}

export type GemRecord = GemEffect & {
  readonly type: string
  readonly tags?: string
  readonly support?: boolean
  readonly req: readonly [str: number, dex: number, int: number]
  readonly best: number
  readonly needs?: string
  /** The kind and the level of the lowest uncut gem that gives it; missing when none does. */
  readonly uncut?: readonly [kind: 'skill' | 'support' | 'spirit', level: number]
  /** The game's names for the supports that go together: `gem-families.ts` reads them. */
  readonly family?: readonly string[]
  readonly more?: readonly (GemEffect & { readonly name: string })[]
}

export type WeaponRecord = {
  readonly CritChanceBase?: number
  readonly AttackRateBase?: number
  readonly ReloadTimeBase?: number
} & Readonly<Partial<Record<string, number>>>

export type BaseRecord = {
  readonly type?: string
  readonly sub?: string
  readonly sockets?: number
  readonly implicit?: readonly string[]
  readonly armour?: {
    readonly Armour?: number
    readonly Evasion?: number
    readonly EnergyShield?: number
    readonly Ward?: number
    readonly BlockChance?: number
  }
  readonly weapon?: WeaponRecord
  readonly flask?: {
    readonly life?: number
    readonly mana?: number
    readonly duration: number
    readonly chargesUsed: number
    readonly chargesMax: number
  }
  readonly charm?: {
    readonly duration: number
    readonly chargesUsed: number
    readonly chargesMax: number
    readonly buff: readonly string[]
  }
  readonly spirit?: number
  readonly req?: {
    readonly level?: number
    readonly str?: number
    readonly dex?: number
    readonly int?: number
  }
}

type Records<Of> = Readonly<Record<string, Of>>
type GameTexts = {
  readonly bases: Records<BaseRecord>
  readonly gems: Records<GemRecord>
  readonly portuguese: GameWords
  /** The same sentences, with the names inside them in English. */
  readonly portugueseLines: GameWords
  /** The game's version of the Portuguese texts; null while the app has none. */
  readonly portugueseVersion: string | null
}

export const useGameTexts = create<GameTexts & { portugueseRead: boolean }>(() => ({
  bases: {},
  gems: {},
  portuguese: ENGLISH_WORDS,
  portugueseLines: ENGLISH_WORDS,
  portugueseVersion: null,
  portugueseRead: false
}))

// Apart from the app's own code, and without types to check: they are big and written by a script.
const FILES = import.meta.glob<{ default: unknown }>('./data/*.json')

async function read<Content>(name: string): Promise<Content> {
  const file = FILES[`./data/${name}.json`]
  if (!file) {
    throw new Error(`no texts named ${name}`)
  }
  return (await file()).default as Content
}

/** Once for each; one that failed is asked again the next time. */
function once(load: () => Promise<void>): () => Promise<void> {
  let asked: Promise<void> | null = null
  return () =>
    (asked ??= load().catch((error: unknown) => {
      asked = null
      console.error('[poe2] the texts of the game were not read', error)
    }))
}

/** What the hints say of the bases and gems. Read ahead, so a hint opens at once. */
export const loadGameRecords = once(async () => {
  const [{ bases }, { gems }] = await Promise.all([
    read<Pick<GameTexts, 'bases'>>('bases'),
    read<Pick<GameTexts, 'gems'>>('gems')
  ])
  useGameTexts.setState({ bases, gems })
})

const loadPortuguese = once(async () => {
  const translation = await read<GameTranslation>('pt')
  const isEmpty = translation.version === null
  useGameTexts.setState({
    portuguese: isEmpty ? ENGLISH_WORDS : gameWords(translation),
    portugueseLines: isEmpty ? ENGLISH_WORDS : gameWords(translation, 'en'),
    portugueseVersion: translation.version,
    portugueseRead: true
  })
})

export const loadGameWords = (language: GameLanguage): Promise<void> =>
  language === 'pt' ? loadPortuguese() : Promise.resolve()

/** English until the others were read, and wherever there is no official translation. */
export const wordsIn = (language: GameLanguage): GameWords =>
  language === 'pt' ? useGameTexts.getState().portuguese : ENGLISH_WORDS

/** Names in the first language and sentences in the second. */
function wordsOf(
  names: GameLanguage,
  texts: GameLanguage,
  { portuguese, portugueseLines }: Pick<GameTexts, 'portuguese' | 'portugueseLines'>
): GameWords {
  if (names === 'pt') {
    return texts === 'pt' ? portuguese : mixedWords(portuguese, ENGLISH_WORDS)
  }
  return texts === 'pt' ? mixedWords(ENGLISH_WORDS, portugueseLines) : ENGLISH_WORDS
}

/** The words for languages chosen by the caller; see `useGameWords` for the person's own. */
export function useWordsIn(names: GameLanguage, texts: GameLanguage = names): GameWords {
  const portuguese = useGameTexts((state) => state.portuguese)
  const portugueseLines = useGameTexts((state) => state.portugueseLines)
  const isPortuguese = names === 'pt' || texts === 'pt'
  useEffect(() => void loadGameWords(isPortuguese ? 'pt' : 'en'), [isPortuguese])
  return useMemo(
    () => wordsOf(names, texts, { portuguese, portugueseLines }),
    [names, texts, portuguese, portugueseLines]
  )
}
