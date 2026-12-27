import type { Localized } from '../i18n/use-text'
import maps from './example-maps.json'

/** x, y, art (atlas file name or cell of the skill sheet), name, allocated, large. */
type MapNode = readonly [number, number, string | readonly number[], string, boolean, boolean]
export type PassiveMap = {
  nodes: Readonly<Record<string, MapNode>>
  edges: readonly (readonly [string, string])[]
}

const loaded = maps as unknown as { tree: PassiveMap; atlas: PassiveMap }

/** Example data: replaced by the build engine. */
export const EXAMPLE_TREE = {
  map: loaded.tree,
  planned: ['62436', '3215'] as readonly string[],
  /** Given up on the way to the goal. */
  replaced: ['41372', '6715'] as readonly string[],
  plan: [
    { node: '62436', title: { pt: '+15% de escudo máximo', en: '+15% maximum shield' } },
    {
      node: '3215',
      title: { pt: 'Melding', en: 'Melding' },
      detail: { pt: '+40% de escudo · −10% de mana', en: '+40% shield · −10% mana' }
    },
    { title: { pt: '+5 de inteligência', en: '+5 intelligence' } },
    { title: { pt: '+15% de escudo máximo', en: '+15% maximum shield' } },
    { title: { pt: 'Recarga começa 6% mais cedo', en: 'Recharge starts 6% sooner' } }
  ] as readonly { node?: string; title: Localized; detail?: Localized }[],
  free: 2,
  shieldBonus: { current: 143, goal: 178 },
  chaosDamage: { pt: '+64% de dano de caos', en: '+64% chaos damage' } satisfies Localized,
  jewels: [
    { pt: 'Safira · +12% de dano de caos', en: 'Sapphire · +12% chaos damage' },
    { pt: 'Safira · +10% de escudo máximo', en: 'Sapphire · +10% maximum shield' }
  ] as readonly Localized[]
} as const

/** The game's own words stay in English, as in the game; points have no name here. */
export const EXAMPLE_ATLAS = {
  total: 75,
  map: loaded.atlas,
  start: '25703',
  firstStep: 2,
  steps: [
    {
      node: '26077',
      effect: {
        pt: '+300% de chance de Summoning Circles',
        en: '+300% chance of Summoning Circles'
      }
    },
    {
      node: '47355',
      effect: { pt: '10% de chance de invocação extra', en: '10% chance of an extra summon' }
    },
    {
      node: '1621',
      effect: { pt: '+10% de Waystones', en: '+10% Waystones' }
    },
    {
      node: '10745',
      effect: { pt: '+300% de chance de Essences', en: '+300% chance of Essences' }
    },
    {
      node: '53033',
      effect: { pt: '50% de chance de raro extra', en: '50% chance of an extra rare' }
    },
    {
      node: '63810',
      effect: {
        pt: '+150% de chance da Essence escolhida',
        en: '+150% chance of the chosen Essence'
      }
    },
    {
      node: '43159',
      effect: { pt: '+300% de chance de Shrines', en: '+300% chance of Shrines' }
    },
    {
      node: '56321',
      effect: { pt: '+50% de duração dos Shrines', en: '+50% Shrine duration' }
    },
    {
      node: '35678',
      effect: { pt: '+100% de chance do Shrine escolhido', en: '+100% chance of the chosen Shrine' }
    },
    {
      node: '9153',
      effect: { pt: '+300% de chance de Strongboxes', en: '+300% chance of Strongboxes' }
    }
  ] as readonly { node: string; effect: Localized }[]
} as const
