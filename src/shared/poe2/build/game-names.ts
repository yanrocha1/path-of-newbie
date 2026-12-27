import names from './game-names.json'

const BASES: ReadonlySet<string> = new Set(names.bases)
const UNIQUES: ReadonlySet<string> = new Set(names.uniques)
const GEMS: ReadonlySet<string> = new Set(names.gems)

const MOST_WORDS = 12

/** The longest one, and of two as long the last: "Heavy Crown Mace" is a Crown Mace, not a Heavy Crown. */
function baseAmong(words: readonly string[]): string | null {
  for (let length = words.length; length > 0; length -= 1) {
    for (let start = words.length - length; start >= 0; start -= 1) {
      const candidate = words.slice(start, start + length).join(' ')
      if (BASES.has(candidate)) {
        return candidate
      }
    }
  }
  return null
}

/** The game's base inside a written one: a magic item's carries its affixes too, as in
 *  "Withered Wand of Turmoil". The answer always comes from the game's list, never from the text. */
export function officialBase(written: string): string | null {
  const words = written.split(' ').slice(0, MOST_WORDS)
  const suffix = words.indexOf('of')
  // A few bases have the word in their own name.
  return (suffix > 0 ? baseAmong(words.slice(0, suffix)) : null) ?? baseAmong(words)
}

let spellings: ReadonlyMap<string, string> | null = null

/** A name of the game written with other capitals, as the game writes it. */
export function gameSpelling(written: string): string | null {
  spellings ??= new Map(
    [...names.gems, ...names.uniques, ...names.bases].map((name) => [name.toLowerCase(), name])
  )
  return spellings.get(written.toLowerCase()) ?? null
}

export function officialUnique(written: string): string | null {
  return UNIQUES.has(written) ? written : null
}

export function officialGem(written: string): string | null {
  return GEMS.has(written) ? written : null
}
