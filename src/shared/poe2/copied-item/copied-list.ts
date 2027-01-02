import type { Poe2PieceJudgement } from '../engine'
import { rankPieces, type JudgedCopy, type RankedPiece } from '../upgrades/piece-ranking'
import type {
  CopiedItemCard,
  CopiedNeed,
  CopiedPlace,
  CopiedResult,
  CopiedWhose
} from './copied-item'

/** The items copied since the app opened, in order. Only the app's own window asks and is told. */
export const POE2_COPIED_LIST_CHANNELS = {
  get: 'poe2CopiedList:get',
  watch: 'poe2CopiedList:watch',
  drop: 'poe2CopiedList:drop',
  restart: 'poe2CopiedList:restart',
  changed: 'poe2CopiedList:changed'
} as const

/** One the person copied in the game, and what was measured of it for who is in play now. */
export type CopyToOrder = Pick<
  CopiedItemCard,
  'id' | 'head' | 'text' | 'missed' | 'price' | 'worth' | 'hasOddLines'
> & {
  /** Null while it was not measured for this person and this build. */
  readonly found: {
    readonly result: CopiedResult
    /** Null when nothing was measured. */
    readonly judgement: Poe2PieceJudgement | null
  } | null
}

/** By PoB2's name, what the person sees move when what they can take does. */
const TOUGHNESS = [
  ['Life', 'life'],
  ['FireResist', 'fire'],
  ['ColdResist', 'cold'],
  ['LightningResist', 'lightning'],
  ['ChaosResist', 'chaos'],
  ['EnergyShield', 'shield']
] as const
export type ToughnessPart = (typeof TOUGHNESS)[number][1]

export type ListedCopy = Omit<CopyToOrder, 'found'> &
  Pick<RankedPiece, 'rank' | 'damage' | 'toughness'> & {
    /** `other-set`: good, but with the skill of the other weapons, so it has no place in this order.
     *  `not-for`: this build cannot use it. */
    readonly group:
      | Exclude<RankedPiece['group'], 'cannot-tell'>
      | 'other-set'
      | 'worn'
      | 'not-for'
      | 'waiting'
      | 'cannot-tell'
    /** Where it does best. */
    readonly place: CopiedPlace | null
    /** What it changes there. */
    readonly reasons: CopiedResult['reasons']
    /** What moves the toughness, the same way it goes. Empty when it is none of these. */
    readonly toughnessBy: readonly ToughnessPart[]
    /** What they would be short of with it there, and are not today, or not as much. */
    readonly lacks: readonly CopiedNeed[]
    readonly result: CopiedResult | null
  }

export type CopiedListState = {
  /** The best first, and what cannot be told last. */
  readonly items: readonly ListedCopy[]
  /** How many are still to be measured. */
  readonly waiting: number
  /** Why none can be measured. */
  readonly why: CopiedWhose | null
}

export const NO_COPIES: CopiedListState = { items: [], waiting: 0, why: null }

export type Poe2CopiedListApi = {
  get: () => Promise<CopiedListState>
  /** What is missing is only measured while the list is open. */
  watch: (isOpen: boolean) => Promise<void>
  drop: (id: string) => Promise<void>
  restart: () => Promise<void>
  onChanged: (callback: (state: CopiedListState) => void) => () => void
}

const UNKNOWN: readonly CopiedResult['answer'][] = ['alone', 'cannot-tell', 'not-measured']
const LAST: readonly ListedCopy['group'][] = [
  'other-set',
  'worn',
  'not-for',
  'waiting',
  'cannot-tell'
]

/** Short of level, or told so by the game: as the card says it. */
const isForLater = ({ answer, needs }: CopiedResult): boolean =>
  answer === 'better-later' || needs.some(({ is }) => is === 'level' || is === 'game')

/** What the card says of the item in that place; nothing when it spoke only of others. */
function reasonsIn(result: CopiedResult, slot: string): CopiedResult['reasons'] {
  const { place, also } = result
  return place?.slot === slot ? result.reasons : also?.place.slot === slot ? also.reasons : []
}

const NEEDS = ['spirit', 'str', 'dex', 'int'] as const

function changesIn({
  change,
  toughness
}: Pick<RankedPiece, 'change' | 'toughness'>): Pick<ListedCopy, 'toughnessBy' | 'lacks'> {
  const moved = (toughness ?? 0) < 0 ? change?.worse : change?.better
  return {
    toughnessBy: TOUGHNESS.flatMap(([name, part]) => (moved?.includes(name) ? [part] : [])),
    lacks: NEEDS.filter((need) => (change?.lacks?.[need] ?? 0) > 0)
  }
}

/** Which of the copied items is best for the build of now. The card of each decides whether it can be
 *  told at all: what is worn in a place the person said nothing of is never guessed here. */
export function orderCopies(copies: readonly CopyToOrder[]): readonly ListedCopy[] {
  const judged: JudgedCopy[] = []
  const byText = new Map<string, CopyToOrder & { readonly result: CopiedResult }>()
  const last: ListedCopy[] = []
  for (const { found, ...copy } of copies) {
    const { result = null, judgement = null } = found ?? {}
    const group = !result
      ? 'waiting'
      : UNKNOWN.includes(result.answer)
        ? 'cannot-tell'
        : result.answer === 'same'
          ? 'worn'
          : !judgement || result.answer === 'other-build'
            ? 'not-for'
            : null
    if (group || !result || !judgement) {
      last.push({
        ...copy,
        group: group ?? 'cannot-tell',
        rank: null,
        damage: null,
        toughness: null,
        place: result?.place ?? null,
        reasons: result?.reasons ?? [],
        toughnessBy: [],
        lacks: [],
        result
      })
      continue
    }
    byText.set(copy.text, { ...copy, found, result })
    judged.push({ raw: copy.text, judgement, later: isForLater(result) })
  }
  const ranked = rankPieces(judged, { by: 'best' }).flatMap(
    ({ raw, rank, group, place, change, damage, toughness }): ListedCopy[] => {
      const copy = byText.get(raw)
      if (!copy) {
        return []
      }
      const { found: _found, result, ...rest } = copy
      const slot = place?.slot ?? result.place?.slot
      return [
        {
          ...rest,
          rank,
          group: rank === null ? (group === 'nothing' ? 'not-for' : 'other-set') : group,
          damage,
          toughness,
          place: place
            ? {
                slot: place.slot,
                out: place.out,
                ...(place.outToo && { outToo: place.outToo }),
                ...(place.emptyHand && { emptyHand: true }),
                skill: place.otherSetSkill
              }
            : result.place,
          reasons: slot ? reasonsIn(result, slot) : [],
          ...changesIn({ change, toughness }),
          result
        }
      ]
    }
  )
  const unranked = [...ranked.filter(({ rank }) => rank === null), ...last]
  return [
    ...ranked.filter(({ rank }) => rank !== null),
    ...unranked.toSorted((a, b) => LAST.indexOf(a.group) - LAST.indexOf(b.group))
  ]
}
