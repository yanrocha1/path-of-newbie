import { CAMPAIGN } from '../../../../shared/poe2/leveling/campaign-table'

/** The best flask somebody of this level can use, by its English name. */
export function usualFlask(slot: 'lifeFlask' | 'manaFlask', level: number): string | null {
  const best = CAMPAIGN.flasks.findLast((flask) => flask.level <= level)
  return best ? `${best.name} ${slot === 'lifeFlask' ? 'Life' : 'Mana'} Flask` : null
}
