import type { Poe2BuildItem, Poe2ItemHeader } from '../build'
import { jewelItem, withoutEnding, writtenMods } from './item-alone'

const HEADER = {
  armour: 'Armour',
  evasion: 'Evasion Rating',
  energyShield: 'Energy Shield',
  ward: '(?:Runic )?Ward',
  spirit: 'Spirit'
} as const

const numberOf = (text: string, label: string): number | undefined => {
  const said = new RegExp(`^${label}: \\+?([\\d,]+)`, 'm').exec(text)?.[1]
  return said === undefined ? undefined : Number(said.replaceAll(',', ''))
}

function headerOf(text: string): Poe2ItemHeader {
  const sockets = /^Sockets: ([S ]+)/m.exec(text)?.[1]?.replaceAll(' ', '').length
  const said = Object.entries(HEADER).flatMap(([key, label]) => {
    const value = numberOf(text, label)
    return value === undefined ? [] : [[key, value]]
  })
  return {
    ...Object.fromEntries(said),
    ...(sockets && { sockets }),
    ...(/^Mirrored\b/m.test(text) && { mirrored: true })
  }
}

/** What the person copied, as the app reads a piece of the build: each line under where it is from. */
export function itemFromText(id: string, text: string): Poe2BuildItem {
  const written = writtenMods(text)
  const from = (isIt: (line: string) => boolean): readonly string[] =>
    written.filter(isIt).map(withoutEnding)
  const isRune = (line: string): boolean => line.endsWith('(rune)')
  const isEnchant = (line: string): boolean => line.endsWith('(enchant)')
  const isImplicit = (line: string): boolean => line.endsWith('(implicit)')
  return {
    ...jewelItem(id, text),
    quality: numberOf(text, 'Quality(?: \\([^)]*\\))?') ?? null,
    enchantLines: from(isEnchant),
    runeLines: from(isRune),
    implicitLines: from(isImplicit),
    explicitLines: from((line) => !isRune(line) && !isEnchant(line) && !isImplicit(line)),
    header: headerOf(text)
  }
}
