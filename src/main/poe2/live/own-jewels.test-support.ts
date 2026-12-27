import type { Poe2CompactTree } from '../../../shared/poe2/tree'

const jewel = (rarity: string, name: string, base: string, ...lines: readonly string[]): string =>
  ['Item Class: Jewels', `Rarity: ${rarity}`, name, base, '--------', ...lines]
    .filter(Boolean)
    .join('\r\n')
const LEVEL = ['Item Level: 80', '--------'] as const

/** As copied with the mouse over the socket, in the game's own passive tree. */
export const HERALD = jewel(
  'Rare',
  'Doom Star',
  'Emerald',
  ...LEVEL,
  '4% increased Attack Speed',
  '14% increased Elemental Ailment Threshold',
  'Herald Skills deal 24% increased Damage'
)
/** The same one from the bag, where the game also says how to use it. */
export const HERALD_IN_BAG = `${HERALD}\r\n--------\r\nPlace into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.`
export const HERALD_IN_PORTUGUESE = [
  'Classe do Item: Joias',
  'Raridade: Raro',
  'Doom Star',
  'Esmeralda',
  '--------',
  'Nível do Item: 80',
  '--------',
  'Velocidade de ataque aumentada em 4%',
  'Resistência-limite a afecções elementais aumentada em 14%',
  'Habilidades de arauto causam dano aumentado em 24%'
].join('\r\n')
export const SHIELD = jewel(
  'Rare',
  'Glyph Heart',
  'Sapphire',
  ...LEVEL,
  '12% increased maximum Energy Shield'
)
export const SMALL_SHIELD = jewel(
  'Magic',
  'Azure Sapphire',
  '',
  ...LEVEL,
  '6% increased maximum Energy Shield'
)
export const AROUND = jewel(
  'Rare',
  'Lost Star',
  'Time-Lost Sapphire',
  'Radius: Large',
  '--------',
  ...LEVEL,
  'Small Passive Skills in Radius also grant 5% increased maximum Energy Shield'
)
export const UNIQUE = jewel(
  'Unique',
  'Grand Spectrum',
  'Sapphire',
  'Limited to: 3',
  '--------',
  ...LEVEL,
  '+6% to all Elemental Resistances per socketed Grand Spectrum'
)
export const TIMELESS = jewel(
  'Unique',
  'Heroic Tragedy',
  'Timeless Jewel',
  'Radius: Very Large',
  '--------',
  ...LEVEL,
  'Remembrancing 4000 songworthy deeds by the line of Vorana',
  'Passives in radius are Conquered by the Kalguur',
  'Historic'
)
export const UNIDENTIFIED = jewel('Rare', 'Ruby', '', ...LEVEL, 'Unidentified')
export const WITH_ODD_LINE = `${SHIELD}\r\nZorbles dance around you`

/** The nearest sockets to where a class begins, and all the points on the way to them. */
export function waysToSockets(
  { nodes }: Poe2CompactTree,
  start: number,
  many: number
): { readonly sockets: readonly number[]; readonly taken: readonly number[] } {
  const from = new Map<number, number | null>([[start, null]])
  const sockets: number[] = []
  for (const [id] of from) {
    for (const next of nodes[id]?.edges ?? []) {
      const node = nodes[next]
      if (node && !from.has(next) && !node.ascendancy && node.kind !== 'class-start') {
        from.set(next, id)
        if (node.kind === 'jewel') {
          sockets.push(next)
        }
      }
    }
  }
  const taken = new Set<number>()
  for (const socket of sockets.slice(0, many)) {
    for (let at: number | null | undefined = socket; at; at = from.get(at)) {
      taken.add(at)
    }
  }
  return { sockets: sockets.slice(0, many), taken: [...taken] }
}
