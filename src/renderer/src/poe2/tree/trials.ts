import {
  POINTS_EACH_ASCENSION,
  type AscendancyOrder
} from '../../../../shared/poe2/live/ascendancy-order'
import type { Poe2CompactTree, Poe2TreeNode } from '../../../../shared/poe2/tree'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { PlayingTrial } from '../../../../shared/poe2/windows/playing-trial'
import type { Poe2Texts, TextKey } from '../i18n/texts'

/** The small mark on a point of the ascendancy: when to take it, or that it is taken. */
export type Trial =
  | { readonly state: 'taken' }
  | {
      readonly state: 'next' | 'ahead'
      readonly place: number
      /** The point it is chosen inside of. */
      readonly inside?: number
    }
export type Trials = ReadonlyMap<number, Trial>

function trialsIn(places: readonly PlayingTrial[], taken: readonly number[]): Trials {
  return new Map<number, Trial>([
    ...taken.map((id) => [id, { state: 'taken' }] as const),
    ...places.map(
      ({ point, place, inside, isNow }) =>
        [
          point,
          { state: isNow ? 'next' : 'ahead', place, ...(inside !== undefined && { inside }) }
        ] as const
    )
  ])
}

/** As the Playing tab has them. */
export const trialsOfPath = ({
  trials = [],
  won = []
}: Pick<PlayingTree, 'trials' | 'won'>): Trials => trialsIn(trials, won)

/** What the hint over a point says of it. */
export const trialAbout = (
  { trial }: { readonly trial?: Trial },
  tree: Poe2CompactTree
): { readonly trial?: Trial; readonly inside?: Poe2TreeNode } =>
  trial ? { trial, ...('inside' in trial && { inside: tree.nodes[String(trial.inside)] }) } : {}

/** The order in the shape the windows pass on. */
export const placesOf = ({ places, next }: AscendancyOrder): readonly PlayingTrial[] =>
  places.map(({ id, place, inside }) => ({
    point: id,
    place,
    ...(inside !== undefined && { inside }),
    ...(next !== null && (id === next || inside === next) && { isNow: true })
  }))

export const trialsOf = (order: AscendancyOrder | null): Trials | undefined =>
  order ? trialsIn(placesOf(order), order.taken) : undefined

const WHEN: readonly TextKey[] = ['trialFirst', 'trialSecond', 'trialThird', 'trialFourth']

/** One line for the hint; nothing of a point already taken, which the hint says by itself. */
export function trialWords(
  trial: Trial | undefined,
  t: Poe2Texts['t'],
  /** The name of the point it is chosen inside of. */
  inside?: string
): readonly string[] {
  if (!trial || trial.state === 'taken') {
    return []
  }
  const when = WHEN[Math.ceil(trial.place / POINTS_EACH_ASCENSION) - 1]
  return [
    ...(when ? [t(when, { n: trial.place })] : []),
    ...(inside === undefined ? [] : [t('trialInside', { name: inside })])
  ]
}
