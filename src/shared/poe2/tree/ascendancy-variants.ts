import type { Poe2CompactTree, Poe2TreeNode } from './tree-types'

export const LICH = 'Lich'
export const ABYSSAL_LICH = 'Abyssal Lich'

/** The points the Abyssal Lich has where the Lich has others, the same in every tree with it. The app's
 *  small trees only bring those of the Lich; a test reads these again from Path of Building's own. */
const OF_ABYSSAL_LICH: Readonly<Record<string, Pick<Poe2TreeNode, 'name' | 'stats'>>> = {
  2516: {
    name: 'Steward of Kulemak',
    stats: ['Damaging Spells consume a Power Charge if able to trigger Abyssal Apparition']
  },
  2877: {
    name: 'Unwilling Offering',
    stats: [
      'Your Offerings can target Enemies in Culling range',
      'Your Offerings affect you instead of your Minions',
      'Offerings created by Culling Enemies have 1% increased Effect per Power of Culled Enemy'
    ]
  },
  20772: { name: 'Minion Duration', stats: ['15% increased Minion Duration'] },
  23352: {
    name: 'Rupture the Flesh',
    stats: [
      'Cursed Enemies Killed by you, or by Allies in your Presence, have a 33% chance to Explode, dealing a quarter of their maximum Life as Physical Damage'
    ]
  },
  26085: {
    name: 'Umbral Well',
    stats: [
      'Skeletal Minions you would create instead grant you Umbral Souls for each Minion you would have created'
    ]
  },
  51142: {
    name: 'Minion Reservation Efficiency',
    stats: ['6% increased Reservation Efficiency of Minion Skills']
  }
}
/** The Lich of the first trees had no other beside it. */
const WITHOUT_IT: readonly string[] = ['0_1', '0_2']

export const hasAbyssalLich = ({ version }: Pick<Poe2CompactTree, 'version'>): boolean =>
  !WITHOUT_IT.includes(version)

/** Whether the Lich and the Abyssal Lich have different points there. */
export const differsByLich = (id: number): boolean => OF_ABYSSAL_LICH[id] !== undefined

const made = new WeakMap<Poe2CompactTree, Poe2CompactTree>()

/** The tree with the points of that ascendancy, by the names and the effects the game shows in it. */
export function treeFor(tree: Poe2CompactTree, ascendancy: string | null): Poe2CompactTree {
  if (ascendancy?.toLowerCase() !== ABYSSAL_LICH.toLowerCase() || !hasAbyssalLich(tree)) {
    return tree
  }
  const known = made.get(tree)
  if (known) {
    return known
  }
  const nodes = Object.fromEntries(
    Object.entries(tree.nodes).map(([id, node]) => [
      id,
      node.ascendancy === LICH
        ? {
            ...node,
            ...(node.kind === 'ascendancy-start' ? { name: ABYSSAL_LICH } : OF_ABYSSAL_LICH[id]),
            ascendancy: ABYSSAL_LICH
          }
        : node
    ])
  )
  const own = { ...tree, nodes }
  made.set(tree, own)
  return own
}
