import type { AtlasPointKind } from '../atlas/atlas-types'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import type { LevelingGain, LevelingStepKind } from '../leveling'
import { fields, listOf, oneOf, orNull, wholeOrNull, words, wordsOrNull } from './fields'
import { isRoadId } from './playing-road'

/** What the drawing of a step needs, and nothing that tells where it is. */
export type PanelStepLook = {
  readonly kind: LevelingStepKind
  readonly gains?: readonly LevelingGain[]
  readonly gem?: string
  readonly slot?: ItemSlot
  readonly unique?: string | null
  readonly base?: string | null
}

/** A step of the campaign, in the app's words: what spoilers hide never gets here. */
export type PanelStep = {
  readonly id: string
  readonly name: string
  readonly note: string | null
  readonly level: number | null
  /** The word of its button. */
  readonly did: string
  readonly isDone: boolean
  readonly look: PanelStepLook
}

/** The points of the Atlas near the next one: the map draws only these. */
export type PanelAtlasPoint = {
  readonly id: number
  readonly x: number
  readonly y: number
  readonly point: AtlasPointKind
  readonly name: string
  readonly stats: readonly string[]
  readonly edges: readonly number[]
  readonly icon: string | null
}
export type PanelAtlas = {
  readonly name: string
  readonly line: string | null
  readonly next: number
  readonly left: number
  /** Of the names, which are the game's. */
  readonly language: string
  readonly points: readonly PanelAtlasPoint[]
  readonly placed: readonly number[]
  /** What is still to take here, in order, with its number in the route. */
  readonly ahead: readonly { readonly id: number; readonly n: number }[]
}

/** What only the panel over the game shows; the app works it out while it is open. */
export type PanelReport = {
  readonly isEndgame: boolean
  /** The campaign may be over, and only they can say it. */
  readonly asksCampaign: boolean
  /** They have a point to spend, or nobody knows that they have none. */
  readonly hasPoint: boolean
  /** Due already, and a loss if it is left behind. */
  readonly must: PanelStep | null
  /** The next step of the road, whatever it is. */
  readonly step: PanelStep | null
  /** The act they are in. */
  readonly act: {
    readonly name: string
    readonly now: string | null
    readonly steps: readonly PanelStep[]
  } | null
  readonly atlas: PanelAtlas | null
  /** The next improvement, when the app already worked one out. */
  readonly better: { readonly name: string; readonly line: string | null } | null
  /** What the next level brings. */
  readonly soon: { readonly level: number; readonly names: readonly string[] } | null
}

const NAME = 80
const LINE = 320
const KINDS = ['bonus', 'ascendancy', 'gem', 'support', 'piece', 'points', 'flask'] as const
const GAINS = [
  'points',
  'spirit',
  'fire',
  'cold',
  'lightning',
  'life',
  'mana',
  'charm',
  'choice'
] as const
const POINTS = ['start', 'free', 'choice', 'notable', 'small'] as const
export const MOST_STEPS = 60
/** As many as fit around one point, and a little more. */
export const MOST_ATLAS_POINTS = 90
const FARTHEST = 1_000_000

function readLook(raw: unknown): PanelStepLook | null {
  const from = fields(raw, 'drawing')
  const kind = oneOf(KINDS, from.kind)
  const slot = oneOf(ITEM_SLOTS, from.slot)
  const gem = wordsOrNull(from.gem, NAME)
  return (
    kind && {
      kind,
      ...(from.gains !== undefined && {
        gains: listOf(from.gains, 3, (one) => oneOf(GAINS, one))
      }),
      ...(gem && { gem }),
      ...(slot && {
        slot,
        unique: wordsOrNull(from.unique, NAME),
        base: wordsOrNull(from.base, NAME)
      })
    }
  )
}

function readStep(raw: unknown): PanelStep | null {
  const from = fields(raw, 'step')
  const look = readLook(from.look)
  return look && isRoadId(from.id)
    ? {
        id: from.id,
        name: words(from.name, NAME),
        note: wordsOrNull(from.note, LINE),
        level: wholeOrNull(from.level, 100),
        did: words(from.did, NAME),
        isDone: from.isDone === true,
        look
      }
    : null
}

const pointId = (raw: unknown): number | null => wholeOrNull(raw, FARTHEST)
const place = (raw: unknown): number | null =>
  typeof raw === 'number' && Math.abs(raw) <= FARTHEST ? raw : null

function readAtlasPoint(raw: unknown): PanelAtlasPoint | null {
  const from = fields(raw, 'point')
  const [id, x, y] = [pointId(from.id), place(from.x), place(from.y)]
  const point = oneOf(POINTS, from.point)
  return id === null || x === null || y === null || !point
    ? null
    : {
        id,
        x,
        y,
        point,
        name: words(from.name, NAME),
        stats: listOf(from.stats, 8, (one) => wordsOrNull(one, LINE)),
        edges: listOf(from.edges, 16, pointId),
        // A key into the app's own drawings, never an address.
        icon: typeof from.icon === 'string' && /^[\w/-]{1,80}$/.test(from.icon) ? from.icon : null
      }
}

function readAtlas(raw: unknown): PanelAtlas | null {
  const from = fields(raw, 'atlas')
  const next = pointId(from.next)
  const points = listOf(from.points, MOST_ATLAS_POINTS, readAtlasPoint)
  return next === null || !points.some(({ id }) => id === next)
    ? null
    : {
        name: words(from.name, NAME),
        line: wordsOrNull(from.line, LINE),
        next,
        left: Math.max(0, wholeOrNull(from.left, 1000) ?? 0),
        language: from.language === 'pt-BR' ? 'pt-BR' : 'en',
        points,
        placed: listOf(from.placed, MOST_ATLAS_POINTS, pointId),
        ahead: listOf(from.ahead, MOST_ATLAS_POINTS, (one) => {
          const { id, n } = fields(one, 'point')
          const [of, at] = [pointId(id), wholeOrNull(n, 1000)]
          return of === null || at === null ? null : { id: of, n: at }
        })
      }
}

/** Rebuilds it field by field, as everything that goes to another window. */
export function readPanelReport(raw: unknown): PanelReport | null {
  return orNull(raw, (given) => {
    const from = fields(given, 'panel')
    return {
      isEndgame: from.isEndgame === true,
      asksCampaign: from.asksCampaign === true,
      hasPoint: from.hasPoint === true,
      must: orNull(from.must, readStep),
      step: orNull(from.step, readStep),
      act: orNull(from.act, (one) => {
        const act = fields(one, 'act')
        return {
          name: words(act.name, NAME),
          now: isRoadId(act.now) ? act.now : null,
          steps: listOf(act.steps, MOST_STEPS, readStep)
        }
      }),
      atlas: orNull(from.atlas, readAtlas),
      better: orNull(from.better, (one) => {
        const better = fields(one, 'improvement')
        return { name: words(better.name, NAME), line: wordsOrNull(better.line, LINE) }
      }),
      soon: orNull(from.soon, (one) => {
        const soon = fields(one, 'level')
        const level = wholeOrNull(soon.level, 100)
        return level === null
          ? null
          : { level, names: listOf(soon.names, 3, (name) => wordsOrNull(name, NAME)) }
      })
    }
  })
}
