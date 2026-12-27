import {
  ASCENDANCIES_BY_CLASS,
  classNameId,
  isClassNameId,
  type ClassNameId
} from '../../../../shared/poe2/class-names'

const files = import.meta.glob<string>('../assets/classes/*.webp', {
  eager: true,
  query: '?url',
  import: 'default'
})

/** One shape a file, by the paintings' names: another drawing is only another file. */
const symbols = import.meta.glob<string>('../assets/class-symbols/*.svg', {
  eager: true,
  query: '?url',
  import: 'default'
})

export const ART_BY_CLASS = ASCENDANCIES_BY_CLASS

export type ArtId = ClassNameId
/** `class` follows the character, `off` shows none. */
export type ArtChoice = 'class' | 'off' | ArtId

export const isArtId = isClassNameId

export function isArtChoice(value: unknown): value is ArtChoice {
  return value === 'class' || value === 'off' || isArtId(value)
}

export type CharacterClass = { className?: string | null; ascendancy?: string | null }

/** Who a kept line such as "Lich · Level 90" is about. */
export function classOfLine(line: string | undefined): CharacterClass | null {
  const className = line?.split(' · ')[0]
  return classNameId(className) ? { className } : null
}

/** The ascendancy's drawing, else its class's; a class without one simply has no drawing. */
export function artFor(choice: ArtChoice, character: CharacterClass | null): ArtId | null {
  if (choice === 'off') {
    return null
  }
  if (choice !== 'class') {
    return choice
  }
  return classNameId(character?.ascendancy) ?? classNameId(character?.className)
}

export function artUrl(id: ArtId): string | null {
  return files[`../assets/classes/${id}.webp`] ?? null
}

export function symbolUrl(id: ArtId): string | null {
  return symbols[`../assets/class-symbols/${id}.svg`] ?? null
}

/** The names are the game's own, as the game writes them. */
export function artName(id: ArtId): string {
  return id
    .split('-')
    .map((word) =>
      word === 'of' || word === 'at' ? word : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(' ')
    .replace('Master at Arms', 'Master-at-Arms')
}
