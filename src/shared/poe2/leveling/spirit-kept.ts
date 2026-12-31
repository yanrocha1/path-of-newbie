import { efficiencyOf, lessWith, spiritForEach, spiritKinds, spiritOf } from '../gem-order/gem-asks'
import { skillFacts } from '../gem-order/gem-facts'
import { ENDGAME_LEVEL } from './act-levels'

type Efficiency = {
  /** A kind of skill, `skill` for any, or `non-minion`. */
  readonly of: string
  readonly percent: number
  readonly isMore: boolean
}
export type SpiritRules = {
  /** What the lines surely give, the least of a range, and by how many percent they raise it. */
  readonly flat: number
  readonly raised: number
  readonly efficiency: readonly Efficiency[]
  /** Percent less that something keeps, by its kind. */
  readonly less: readonly { readonly of: string; readonly percent: number }[]
  /** False with a line nobody here can count of what skills keep. */
  readonly isSure: boolean
  /** A line gives more Spirit, and not how much: a guide may leave the number out. */
  readonly isOpen: boolean
}

/** "+# to Spirit", or one that depends on something else. */
const GIVES_MORE = /to (?:Maximum )?Spirit\b|(?:increased|more) Spirit\b(?! Reservation)/i

/** The number or the dash of a list somebody wrote by hand. */
const LISTED = /^\s*(?:\d+\s*[.):]\s+|\d\s*-\s+|\d+\s*-\s+(?!\d+(?!\d|\s*\+))|[-*•–]\s+)/

const RANGE = String.raw`\(?(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?\)?`
/** As the game writes it, and as an author does: "(50-60) to Spirit", "60+ Spirit". */
const FLAT =
  /^\+?\s*\(?(\d+)(?:\s*(?:[-–]|to|a)\s*(\d+))?\)?\s*\+?\s+(?:(?:to|of|de)\s+)?(?:Maximum )?Spirit$/i
/** "Spirit: 60+", "Spirit 50-60". */
const FLAT_AFTER =
  /^(?:Maximum )?Spirit\s*[:=]?\s*\+?\s*\(?(\d+)(?:\s*(?:[-–]|to|a)\s*(\d+))?\)?\s*\+?$/i
const RAISED = new RegExp(`^${RANGE}% (increased|reduced) Spirit$`, 'i')
const OF = String.raw`(?:(non-)?(minion|herald|companion|meta|banner|totem|remnant) )?skills`
const AFTER = new RegExp(
  `^${RANGE}% (increased|reduced|more|less) (?:Spirit )?Reservation Efficiency(?: of ${OF})?$`,
  'i'
)
const BEFORE = new RegExp(
  `^${OF} have ${RANGE}% (increased|reduced|more|less) (?:Spirit )?Reservation Efficiency$`,
  'i'
)
const BUFFS_LESS = /^Persistent Buffs have (\d+)% less Reservation$/i
const ALL_LESS = /^Skills reserve (\d+)% less Spirit$/i
/** They speak of Spirit or of what is reserved, and change neither what there is nor what skills keep. */
const NO_MATTER =
  /Mana Reservation|Life Reserv|Life Reserved|(?:Azmeri|Ancestral|Bear|Raging) Spirit|per \d+ (?:Unr|R)eserved|per \d+ Spirit/i

const kindIn = (non: string | undefined, kind: string | undefined): string =>
  kind === undefined ? 'skill' : `${non ? 'non-' : ''}${kind.toLowerCase()}`
/** Of a range, the end that is better for the person: a warning is only for what is sure. */
const signedOf = (low: string, high: string | undefined, word: string): number =>
  /increased|more/i.test(word) ? Number(high ?? low) : -Number(low)

/** What the lines of pieces and points change in the Spirit there is and in what skills keep of it. */
export function spiritRules(lines: readonly string[]): SpiritRules {
  let [flat, raised, isSure, isOpen] = [0, 0, true, false]
  const efficiency: Efficiency[] = []
  const less: { of: string; percent: number }[] = []
  for (const said of lines.flatMap((one) => one.split('\n'))) {
    const line = said.replace(LISTED, '').trim()
    if (!/Spirit|Reserv/i.test(line)) {
      continue
    }
    const gives = FLAT.exec(line) ?? FLAT_AFTER.exec(line)
    const [raises, after, before] = [RAISED, AFTER, BEFORE].map((one) => one.exec(line))
    const [buffs, all] = [BUFFS_LESS.exec(line), ALL_LESS.exec(line)]
    if (gives) {
      flat += Math.min(Number(gives[1]), Number(gives[2] ?? gives[1]))
    } else if (raises) {
      raised += signedOf(raises[1]!, undefined, raises[3]!)
    } else if (after) {
      const [, low, high, word, non, kind] = after
      const percent = signedOf(low!, high, word!)
      efficiency.push({ of: kindIn(non, kind), percent, isMore: /more|less/i.test(word!) })
    } else if (before) {
      const [, non, kind, low, high, word] = before
      const percent = signedOf(low!, high, word!)
      efficiency.push({ of: kindIn(non, kind), percent, isMore: /more|less/i.test(word!) })
    } else if (buffs) {
      less.push({ of: 'buff', percent: Number(buffs[1]) })
    } else if (all) {
      less.push({ of: 'skill', percent: Number(all[1]) })
    } else if (!NO_MATTER.test(line)) {
      const isMore = GIVES_MORE.test(line)
      isOpen ||= isMore
      isSure &&= isMore
    }
  }
  return { flat, raised, efficiency, less, isSure, isOpen }
}

/** What there is, with what the campaign gave. */
export const spiritThere = (campaign: number, { flat, raised }: SpiritRules): number =>
  Math.floor((campaign + flat) * Math.max(0, 1 + raised / 100))

export type Keeping = {
  readonly skill: string
  readonly supports: Iterable<string>
  /** The other skills that are inside it, as the curses of a Blasphemy. */
  readonly inside: readonly string[]
  readonly gemLevel: number | null
}

const isOf = (of: string, kinds: readonly string[]): boolean =>
  of === 'skill' ||
  (of.startsWith('non-') ? !kinds.includes(of.slice('non-'.length)) : kinds.includes(of))

const isKind = (name: string, kind: string): boolean =>
  kind === 'curse' ? skillFacts(name)?.role === 'curse' : spiritKinds(name).includes(kind)

/** The least Spirit a skill keeps, counted as Path of Building does: one of each minion, and nothing of
 *  what a support multiplies. */
export function spiritKept(
  { skill, supports, inside, gemLevel }: Keeping,
  { efficiency, less }: SpiritRules,
  level: number
): number {
  const [all, each] = [[...supports], spiritForEach(skill)]
  // With none inside it does nothing: one there will be.
  const count = each
    ? Math.max(1, new Set([...inside, ...all].filter((one) => isKind(one, each.of))).size)
    : 0
  const base =
    (each ? each.spirit * count : spiritOf(skill, gemLevel)) +
    all.reduce((sum, one) => sum + (spiritKinds(one).length > 0 ? 0 : spiritOf(one, null)), 0)
  if (base === 0) {
    return 0
  }
  const kinds = spiritKinds(skill)
  const ofIt = efficiency.filter(({ of }) => isOf(of, kinds))
  const own = level >= ENDGAME_LEVEL ? efficiencyOf(skill) : 0
  const raised = ofIt.reduce((sum, one) => sum + (one.isMore ? 0 : one.percent), own)
  const more = ofIt.reduce((all, one) => all * (one.isMore ? 1 + one.percent / 100 : 1), 1)
  const part = [
    ...less.filter(({ of }) => isOf(of, kinds)).map(({ percent }) => percent),
    ...all.map(lessWith)
  ].reduce((rest, percent) => rest * (1 - percent / 100), 1)
  const divided = Math.max(0.01, 1 + raised / 100) * Math.max(0.01, more)
  return Math.round((base * part) / divided)
}
