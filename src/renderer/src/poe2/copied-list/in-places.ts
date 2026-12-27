import type { ListedCopy } from '../../../../shared/poe2/copied-item'
import type { Poe2Texts } from '../i18n/texts'
import { placeGroup } from './list-words'

/** With fewer than this one order says it all. */
const MANY = 8

type Group = { readonly title: string | null; readonly items: readonly ListedCopy[] }

/** By the place of the body only when it helps: many of them, and some that compete for one place. The
 *  numbers stay those of the whole order. What has none comes last, apart. */
export function inPlaces(
  items: readonly ListedCopy[],
  isAll: boolean,
  texts: Poe2Texts
): readonly Group[] {
  const ranked = items.filter(({ rank }) => rank !== null)
  const still = items.filter(({ group }) => group === 'waiting')
  const apart = items.filter(({ rank, group }) => rank === null && group !== 'waiting')
  const last = [
    { title: texts.t('listStill'), items: still },
    { title: texts.t('listApart'), items: apart }
  ].filter(({ items: of }) => of.length > 0)
  const byPlace = new Map<string, ListedCopy[]>()
  for (const item of ranked) {
    const title = placeGroup(item, texts)
    byPlace.set(title, [...(byPlace.get(title) ?? []), item])
  }
  const competes = [...byPlace.values()].some((of) => of.length > 1)
  const isSplit = isAll && ranked.length >= MANY && byPlace.size > 1 && competes
  return [
    ...(isSplit
      ? [...byPlace].map(([title, of]) => ({ title, items: of }))
      : ranked.length > 0
        ? [{ title: null, items: ranked }]
        : []),
    ...last
  ]
}
