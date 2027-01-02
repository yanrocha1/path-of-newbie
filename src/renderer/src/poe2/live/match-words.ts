import {
  CHOSEN_BY_NUMBER,
  rewardOf,
  type FoundBonuses,
  type MatchQuestion
} from '../../../../shared/poe2/leveling/match-ways'
import type { Poe2Texts, TextKey } from '../i18n/texts'

/** What a combination of bonuses says of the person, as they would say it. Null is none of the others. */
export function sayBonuses(
  { t, l }: Pick<Poe2Texts, 't' | 'l'>,
  bonuses: FoundBonuses | null,
  why: MatchQuestion['why'] = 'marked'
): string {
  if (!bonuses) {
    return t(why === 'missed' ? 'matchLacksNone' : 'matchLeave')
  }
  const groups = new Map<string, { how: TextKey; when: string; what: string[] }>()
  for (const [id, found] of Object.entries(bonuses)) {
    const { act, level, title, options } = rewardOf(id)
    const option = options.find((one) => one.id === (found || CHOSEN_BY_NUMBER[id]))
    const how: TextKey = option
      ? found
        ? 'matchChose'
        : 'matchDidNotChoose'
      : found
        ? 'matchTook'
        : 'matchDidNotTake'
    const when = level === null ? t('matchAfter') : t('matchInAct', { n: act })
    const key = `${how}/${when}`
    const group = groups.get(key) ?? { how, when, what: [] }
    group.what.push(l(option?.gives ?? title))
    groups.set(key, group)
  }
  const said = [...groups.values()].map(({ how, when, what }) =>
    t(how, { what: what.join(', '), when })
  )
  return said.length > 0 ? said.join('; ') : t('matchNone')
}
