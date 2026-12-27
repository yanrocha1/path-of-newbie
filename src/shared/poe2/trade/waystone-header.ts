import { readLine } from './trade-stats'

/** What a waystone shows above its lines, by the name of the site's filter. The game no longer writes these
 *  among the lines: asked for there, no waystone comes. */
export const WAYSTONE_HEADER = {
  map_packsize: { field: 'min_pack_size', label: 'Pack Size' },
  map_magic_monsters: { field: 'min_monster_effectiveness', label: 'Monster Effectiveness' },
  map_iir: { field: 'min_item_rarity', label: 'Item Rarity' },
  map_rare_monsters: { field: 'min_monster_rarity', label: 'Monster Rarity' },
  map_revives: { field: 'min_revives', label: 'Revives Available' },
  map_bonus: { field: 'min_waystone_drop_chance', label: 'Waystone Drop Chance' }
} as const
export type HeaderName = keyof typeof WAYSTONE_HEADER
export type HeaderNumbers = Readonly<Partial<Record<HeaderName, number>>>
export const HEADER_NAMES = Object.keys(WAYSTONE_HEADER) as HeaderName[]

/** The other words for each: those of the site, and of the line the game used to write. */
const ALSO: Readonly<Record<HeaderName, readonly string[]>> = {
  map_packsize: ['packsize', 'monster pack size', 'waystone pack size', 'waystone packsize'],
  map_magic_monsters: [],
  map_iir: ['rarity of items', 'rarity of items found', 'waystone iir'],
  map_rare_monsters: [],
  map_revives: ['revives', 'waystone revives'],
  map_bonus: ['waystones found', 'quantity of waystones found']
}
const BY_WORDS: ReadonlyMap<string, HeaderName> = new Map(
  HEADER_NAMES.flatMap((name) =>
    [WAYSTONE_HEADER[name].label.toLowerCase(), ...ALSO[name]].map((said) => [said, name] as const)
  )
)
const AROUND = /\([^()]*\)|[#%:.+-]|^map has\b/g
const MORE_OR_LESS = /^(?:increased|more|reduced|less) /
const WHERE = / in (?:the |this |your )?(?:map|maps|area)$/

/** Which of them a line or a label is, and what it says. */
export function headerOf(
  line: string
): { readonly name: HeaderName; readonly value?: number; readonly isLess: boolean } | null {
  const { shape, numbers } = readLine(line)
  const words = shape.replace(AROUND, ' ').replaceAll(/\s+/g, ' ').trim()
  const name = BY_WORDS.get(words.replace(MORE_OR_LESS, '').replace(WHERE, ''))
  const [value] = numbers
  return name === undefined
    ? null
    : {
        name,
        ...(value !== undefined && { value }),
        isLess: /^(?:reduced|less) /.test(words) || shape.includes('-#')
      }
}

/** By what the item shows above its lines, each as "Pack Size: +25% (augmented)". */
export const headerNumbers = (shows: readonly string[]): HeaderNumbers =>
  Object.fromEntries(
    shows.flatMap((one) => {
      const { name, value } = (one.includes(':') && headerOf(one)) || {}
      return name === undefined || value === undefined ? [] : [[name, value]]
    })
  )

export const onlyHeader = (numbers: Readonly<Record<string, number>>): HeaderNumbers =>
  Object.fromEntries(
    HEADER_NAMES.flatMap((name) => (numbers[name] === undefined ? [] : [[name, numbers[name]]]))
  )
