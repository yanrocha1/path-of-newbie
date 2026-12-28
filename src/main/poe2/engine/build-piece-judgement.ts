import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2CannotTell,
  type Poe2JudgedPlace,
  type Poe2MeasuredPlan,
  type Poe2PieceAnswer,
  type Poe2PieceFacts,
  type Poe2PieceJudgement,
  type Poe2ReadPiece
} from '../../../shared/poe2/engine'
import {
  answerFor,
  losesNothing,
  noPlaceReason,
  unreadableText,
  withoutWarning,
  solvedBy,
  worthOf
} from '../../../shared/poe2/upgrades'
import { CraftChoice } from './build-optimizer-crafts'
import { netWorth } from './build-optimizer-prune'
import { measurePlans, readPieces, type SendToEngine } from './pob-engine-readings'
import { asList, asRec, numOrNull } from './pob-engine-upgrade-values'

const BEST_FIRST: readonly Poe2PieceAnswer[] = [
  'better',
  'better-later',
  'trade-off',
  'cannot-tell',
  'not-better'
]
const OTHER_BUILD: readonly Poe2CannotTell[] = ['other-weapon', 'wrong-slot']
const UNDECIDED: readonly Poe2PieceAnswer[] = ['cannot-tell', 'not-better']
const goal = 'both'

type Measured = {
  readonly place: Poe2JudgedPlace
  readonly plan: Poe2MeasuredPlan
  readonly worth: number
}
type Judge = { readonly minion: boolean; readonly net: (one: Poe2MeasuredPlan) => number }

/** The weapon set the main skill does not use, and its strongest skill. */
type OtherSet = { readonly group: number; readonly skill: string }

/** Whether one copied item is worth wearing in this build, and why. Only one with sockets
 *  that is not better as it is takes longer: it may come with runes that suit someone else. */
export async function judgePiece(
  send: SendToEngine,
  text: string,
  /** The only places to measure it in; without them, all where it may go. */
  only?: readonly string[]
): Promise<Poe2PieceJudgement> {
  const raw = withoutWarning(text)
  const nothing = {
    reason: null,
    facts: null,
    unread: [],
    minion: false,
    places: [],
    withRunes: null
  }
  const unreadable = unreadableText(raw)
  if (unreadable) {
    return { ...nothing, answer: 'cannot-tell', reason: unreadable }
  }
  const read = asRec(await send({ op: 'pieceFacts', params: { raw } }))
  const known = factsOf(read)
  // Worn by the build in another place says nothing of the places asked about.
  const isElsewhere = only !== undefined && !only.some((slot) => slot === known?.wornAt)
  const facts = known && isElsewhere ? { ...known, wornAt: null, same: false } : known
  if (!facts) {
    return { ...nothing, answer: 'cannot-tell', reason: 'not-recognised' }
  }
  if (facts.same) {
    return { ...nothing, facts, answer: 'same' }
  }
  if (facts.kind === 'flask' || facts.kind === 'charm') {
    return { ...nothing, facts, answer: 'cannot-tell', reason: 'flask' }
  }

  const otherSet = otherSetOf(read.otherSet)
  const main = await judgePlaces(send, raw, facts, null, only)
  const other = otherSet && (await judgePlaces(send, raw, facts, otherSet, only))
  const { piece, minion } = main
  const { unread } = piece
  const places = [...main.places, ...(other?.places ?? [])].toSorted(
    (a, b) =>
      BEST_FIRST.indexOf(a.place.answer) - BEST_FIRST.indexOf(b.place.answer) ||
      solvedBy(b.place.change) - solvedBy(a.place.change) ||
      b.worth - a.worth
  )
  const onlyInOtherSet = read.otherSet !== undefined && !otherSet
  const [best] = places
  if (onlyInOtherSet && (!best || UNDECIDED.includes(best.place.answer))) {
    const reason = 'other-set'
    const measured = { minion, places: placesOf(places) }
    return { ...nothing, ...measured, facts, unread, answer: 'cannot-tell', reason }
  }
  if (!best) {
    const reasons = [other ?? main, main].map((one) => noPlaceReason(one.piece, facts))
    // Only what is so in both weapon sets is said not to serve.
    const reason = reasons.find((one) => !OTHER_BUILD.includes(one)) ?? reasons[0]!
    const answer = OTHER_BUILD.includes(reason) ? 'other-build' : 'cannot-tell'
    return { ...nothing, facts, unread, answer, reason }
  }
  const { answer, otherSetSkill } = best.place
  const mayMend = (answer === 'trade-off' || answer === 'not-better') && facts.sockets > 0
  const mend = mayMend && otherSetSkill === null && facts.level <= facts.characterLevel
  const withRunes = mend ? await runesThatFix(send, best, main) : null
  return {
    answer: withRunes ? 'with-runes' : answer,
    reason: answer === 'cannot-tell' ? 'not-counted' : null,
    facts,
    unread,
    minion,
    places: placesOf(places),
    withRunes
  }
}

const placesOf = (places: readonly Measured[]): readonly Poe2JudgedPlace[] =>
  places.map(({ place }) => place)

function otherSetOf(raw: unknown): OtherSet | null {
  const { group, skill } = asRec(raw)
  const place = numOrNull(group)
  return place === null ? null : { group: place, skill: String(skill ?? '') }
}

/** What it changes in each place it may go, holding one weapon set or the other. */
async function judgePlaces(
  send: SendToEngine,
  raw: string,
  facts: Poe2PieceFacts,
  otherSet: OtherSet | null,
  only: readonly string[] | undefined
): Promise<Judge & { readonly piece: Poe2ReadPiece; readonly places: readonly Measured[] }> {
  const view = { ahead: true, ...(otherSet ? { otherSet: otherSet.group } : {}) }
  const [read] = await readPieces(send, [raw], view)
  const piece = only
    ? { ...read, places: read.places.filter(({ slot }) => only.includes(slot)) }
    : read
  const { unread } = piece
  const open = piece.places.filter(
    ({ slot, refused, path, opens }) =>
      refused === null &&
      path.length === 0 &&
      opens === null &&
      // A second one of what the person already wears does not exist.
      (facts.wornAt === null || facts.wornAt === slot)
  )
  const plans = open.map(({ slot }) => ({ ...UNCHANGED_PLAN, items: [{ slot, raw }] }))
  const found = open.length > 0 ? await measurePlans(send, plans, view) : null
  const minion = found?.minion ?? false
  const levelShort = facts.level > facts.characterLevel
  const net = (one: Poe2MeasuredPlan): number =>
    netWorth(one, ({ gain }) => worthOf(gain, goal, minion))
  const places = open.flatMap(
    ({ refused: _refused, path: _path, opens: _opens, ...where }, at): Measured[] => {
      const plan = found?.plans[at]
      if (!plan) {
        return []
      }
      const change = changeOf(plan)
      const answer = answerFor(change, { minion, levelShort })
      const mayDoMore = unread.length > 0 || where.newSkills.length > 0
      return [
        {
          plan,
          worth: net(plan),
          place: {
            ...where,
            otherSetSkill: otherSet?.skill ?? null,
            otherSetGroup: otherSet?.group ?? null,
            change,
            answer: answer === 'not-better' && mayDoMore ? 'cannot-tell' : answer,
            unsure: [unread, where.outUnread, where.lostSkills].some((one) => one.length > 0)
          }
        }
      ]
    }
  )
  return { piece, places, minion, net }
}

/** Runes in the new piece that leave nothing worse; the rest of the build stays as it is. Null when
 *  new runes in the worn piece would do as much: then it is not the piece that is better. */
async function runesThatFix(
  send: SendToEngine,
  { place: { slot }, plan: from }: Measured,
  { minion, net }: Judge
): Promise<Poe2PieceJudgement['withRunes']> {
  const crafts = await CraftChoice.read(send, { goal }, minion, slot)
  const measure = async (plans: readonly Poe2BuildPlan[]) =>
    (await measurePlans(send, plans, { ahead: true }))?.plans ?? []
  // What the piece takes away weighs nothing in its worth: any choice that mends it comes first.
  const mended = (one: Poe2MeasuredPlan): number => (losesNothing(one) ? net(one) : -Infinity)
  const fixed = await crafts.choose(from, {
    measure,
    net: (one) => (one === from ? mended(one) : net(one))
  })
  const change = changeOf(fixed)
  if (fixed === from || answerFor(change, { minion, levelShort: false }) !== 'better') {
    return null
  }
  const [today] = await measure([UNCHANGED_PLAN])
  const worn = today && (await crafts.choose(today, { measure, net }))
  return worn && net(worn) >= net(fixed)
    ? null
    : { runes: crafts.describeRunes(fixed.plan, []), change }
}

const changeOf = ({
  gain,
  worse,
  better,
  lacks,
  mends
}: Poe2MeasuredPlan): Poe2JudgedPlace['change'] => ({
  gain,
  worse,
  better: better ?? [],
  lacks,
  ...(mends ? { mends } : {})
})

function factsOf(raw: unknown): Poe2PieceFacts | null {
  const root = asRec(raw)
  if (root.recognised !== true) {
    return null
  }
  const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)
  return {
    name: String(root.name ?? ''),
    title: text(root.title),
    base: String(root.base ?? ''),
    unique: root.unique === true,
    kind: (['jewel', 'flask', 'charm'] as const).find((one) => one === root.kind) ?? 'gear',
    level: numOrNull(root.level) ?? 0,
    itemLevel: numOrNull(root.itemLevel),
    characterLevel: numOrNull(root.characterLevel) ?? 1,
    sockets: numOrNull(root.sockets) ?? 0,
    exceptional: root.exceptional === true,
    category: text(root.category),
    wornAt: text(root.wornAt),
    same: root.same === true,
    mods: asList(root.mods).map(({ line, value, tier, tiers, likeTier, likeTiers, ids }) => ({
      line: String(line ?? ''),
      value: numOrNull(value) ?? 0,
      tier: numOrNull(tier),
      tiers: numOrNull(tiers),
      likeTier: numOrNull(likeTier),
      likeTiers: numOrNull(likeTiers),
      ids: Array.isArray(ids) ? ids.map(String) : []
    }))
  }
}
