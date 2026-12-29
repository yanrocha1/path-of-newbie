import type { Random } from '../../../../shared/poe2/trade/pretend-kinds.test-support'
import { between } from '../../../../shared/poe2/trade/pretend-kinds.test-support'
import { isWanted, isWeak } from './fair-price.test-support'
import { shapeOf, type Base } from './game-data.test-support'
import {
  familiesFor,
  kindOf,
  modsFor,
  type Affix,
  type Made,
  type Piece
} from './kinds.test-support'
import { NO_SOCKETS, shownOf, topsOf, uniquesOf, usualSockets } from './pieces.test-support'

export const pick = <T>(random: Random, all: readonly T[]): T =>
  all[Math.floor(random() * all.length)]
const whole = (random: Random, low: number, high: number): number =>
  Math.floor(between(random, low, high + 1))
export const round = (at: number): number => Math.round(at * 20) / 20

/** What the piece is meant to be, so that each kind has some of everything. */
export const GOALS = [
  'junk',
  'mixed',
  'wanted',
  'top',
  'low-level',
  'rare-line',
  'corrupted',
  'desecrated',
  'crafted',
  'more-sockets',
  'unidentified',
  'to-finish',
  'good-base',
  'weak-beside',
  'unique'
] as const
export type Goal = (typeof GOALS)[number]

const ONLY_MAGIC = /^(?:flask|charm|relic)$/
const roomOf = (kind: string, rarity: Piece['rarity']): number =>
  rarity === 'Magic' ? 1 : kind === 'jewel' || kind === 'tablet' ? 2 : 3

type Wish = {
  readonly many: number
  readonly tiers: readonly [number, number]
  readonly wanted: number
}
const WISHES: Readonly<Partial<Record<Goal, Wish>>> = {
  junk: { many: 3, tiers: [0.5, 1], wanted: 0.1 },
  mixed: { many: 5, tiers: [0, 1], wanted: 0.4 },
  wanted: { many: 5, tiers: [0, 0.45], wanted: 0.7 },
  top: { many: 6, tiers: [0, 0.12], wanted: 1 },
  'low-level': { many: 4, tiers: [0, 0.6], wanted: 0.6 },
  corrupted: { many: 5, tiers: [0, 0.4], wanted: 0.7 }
}

function drawAffixes(
  piece: Piece,
  wish: Wish,
  random: Random,
  given: readonly Affix[] = []
): readonly Affix[] {
  const room = roomOf(piece.kind, piece.rarity)
  const tops = topsOf(piece.kind)
  const free = [...familiesFor(piece).values()]
    .map((mods) => mods.filter(({ level }) => level <= piece.itemLevel))
    .filter((mods) => mods.length > 0)
  const wanted = free.filter(([{ lines }]) =>
    lines.some(({ text }) => isWanted(shapeOf(text), piece.kind, tops))
  )
  const affixes = [...given]
  for (let tries = 0; tries < 60 && affixes.length < wish.many; tries += 1) {
    const from = random() < wish.wanted && wanted.length > 0 ? wanted : free
    const mods = pick(random, from)
    const { type, group } = mods[0]
    const same = affixes.filter(({ mod }) => mod.type === type).length
    if (
      same < room &&
      !affixes.some(({ mod }) => mod.group === group || mod.family === mods[0].family)
    ) {
      const at = Math.min(mods.length - 1, Math.floor(between(random, ...wish.tiers) * mods.length))
      affixes.push({ mod: mods[at], tier: at + 1, at: round(random()), made: 'explicit' })
    }
  }
  return affixes
}
const madeAs = (affixes: readonly Affix[], at: number, made: Made): readonly Affix[] =>
  affixes.map((one, index) => (index === at ? { ...one, made } : one))

const levelRange = (base: Base): number => base.requires.level ?? 0
function basesFor(kind: string, goal: Goal): readonly Base[] {
  const { bases } = kindOf({ kind })
  const sorted = bases.toSorted((one, other) => levelRange(one) - levelRange(other))
  const from = goal === 'low-level' ? 0 : sorted.length * (goal === 'junk' ? 0.3 : 0.6)
  const to = goal === 'low-level' ? sorted.length * 0.4 : sorted.length
  return sorted.slice(Math.floor(from), Math.max(Math.floor(from) + 1, Math.ceil(to)))
}

const headerOf = (kind: string, goal: Goal, base: Base, random: Random): Piece['header'] => {
  if (kind === 'tablet') {
    return { uses: whole(random, goal === 'junk' ? 1 : 6, 10) }
  }
  if (kind !== 'waystone') {
    return {}
  }
  const good = goal === 'top' ? 1 : goal === 'junk' || goal === 'low-level' ? 0.2 : random()
  const drawn = (most: number, from: number): number =>
    random() < from ? 0 : Math.round(most * between(random, good * 0.6, 0.3 + 0.7 * good))
  return Object.fromEntries(
    Object.entries({
      tier: Number(/\d+/.exec(base.name)?.[0]),
      map_packsize: drawn(45, 0.2),
      map_iir: drawn(80, 0.2),
      map_rare_monsters: drawn(60, 0.4),
      map_magic_monsters: drawn(40, 0.5),
      map_bonus: drawn(120, 0)
    }).filter(([, value]) => value > 0)
  )
}

const RUNES = [0, 0, 0, 18, 36]
/** One piece of the kind, as the game could have made it. */
export function drawPiece(kind: string, goal: Goal, random: Random): Piece {
  const isWorn = !/^(?:tablet|waystone|relic|jewel)$/.test(kind)
  const base = pick(random, basesFor(kind, goal))
  const tops = topsOf(kind)
  const hasTotals = Object.keys(tops).length > 0
  const usual = usualSockets(kind)
  const blank: Piece = {
    kind,
    base,
    rarity: ONLY_MAGIC.test(kind) || goal === 'to-finish' ? 'Magic' : 'Rare',
    affixes: [],
    implicitAt: round(random()),
    sockets: hasTotals ? whole(random, 0, usual) : 0,
    quality:
      isWorn && !NO_SOCKETS.test(kind)
        ? pick(random, [0, 0, 8, 13, 20, 20, 20])
        : kind === 'flask'
          ? pick(random, [0, 12, 20])
          : 0,
    itemLevel:
      goal === 'low-level'
        ? Math.max(8, Math.ceil(levelRange(base)) + whole(random, 0, 6))
        : whole(random, 75, 84),
    isCorrupted: false,
    isUnidentified: false,
    header: headerOf(kind, goal, base, random)
  }
  const rune = hasTotals && blank.sockets > 0 ? pick(random, RUNES) : 0
  const shown = shownOf(blank).totals
  const start: Piece = {
    ...blank,
    ...(rune > 0 && (shown.pdps || shown.ar || shown.ev || shown.es) && { rune })
  }
  const wish = WISHES[goal] ?? WISHES.wanted!
  const plain = (given: readonly Affix[] = []): Piece => ({
    ...start,
    affixes: drawAffixes(start, wish, random, given)
  })
  switch (goal) {
    case 'unique': {
      const unique = pick(random, uniquesOf(kind))
      const own = kindOf({ kind }).bases.find(({ name }) => name === unique.base)!
      return {
        ...start,
        base: own,
        rarity: 'Unique',
        unique,
        affixes: unique.lines.map(({ text, tags, stat }): Affix => ({
          mod: {
            id: `${unique.name} ${text}`,
            file: 'Item',
            type: 'Unique',
            affix: '',
            lines: [{ text, stat }],
            family: shapeOf(text),
            group: text,
            level: 0,
            tags,
            on: []
          },
          tier: 0,
          at: round(random()),
          made: 'explicit'
        }))
      }
    }
    case 'good-base': {
      const extra = NO_SOCKETS.test(kind) ? 0 : whole(random, 0, 1)
      const { rune: _, ...clean } = start
      return {
        ...clean,
        rarity: 'Normal',
        sockets: usual + extra,
        quality: 0,
        itemLevel: whole(random, 79, 84)
      }
    }
    case 'unidentified':
      return { ...plain(), isUnidentified: true }
    case 'to-finish':
      return {
        ...start,
        affixes: drawAffixes(start, { many: 2, tiers: [0, 0.15], wanted: 1 }, random)
      }
    case 'weak-beside': {
      // The good ones, and beside them lines, a socket and a mark that nobody pays for.
      const wanted = drawAffixes(start, { many: 3, tiers: [0, 0.1], wanted: 1 }, random)
      const weak = [...familiesFor(start).values()].filter(([{ lines }]) =>
        lines.every(({ text }) => isWeak(shapeOf(text), kind, tops))
      )
      const affixes = [...wanted]
      for (let tries = 0; tries < 60 && weak.length > 0 && affixes.length < 6; tries += 1) {
        const [mod] = pick(random, weak)
        const isTaken = affixes.some(
          (one) => one.mod.group === mod.group || one.mod.family === mod.family
        )
        if (
          !isTaken &&
          mod.level <= start.itemLevel &&
          affixes.filter((one) => one.mod.type === mod.type).length < 3
        ) {
          affixes.push({ mod, tier: 1, at: round(random()), made: 'explicit' })
        }
      }
      return {
        ...start,
        affixes,
        ...(hasTotals &&
          !tops.pdps && { sockets: usual + whole(random, 0, 1), isSanctified: random() < 0.5 })
      }
    }
    case 'more-sockets':
      return hasTotals ? { ...plain(), sockets: usual + 1, isCorrupted: random() < 0.6 } : plain()
    case 'crafted': {
      const piece = plain()
      return piece.kind === 'jewel' || !isWorn || piece.rarity === 'Magic'
        ? piece
        : {
            ...piece,
            affixes: madeAs(piece.affixes, whole(random, 0, piece.affixes.length - 1), 'crafted')
          }
    }
    case 'corrupted': {
      const piece = plain()
      const enchants = modsFor(piece).filter(
        ({ file, type }) => file === 'Corrupted' && type === 'Corrupted'
      )
      return {
        ...piece,
        isCorrupted: true,
        ...(enchants.length > 0 &&
          random() < 0.7 && {
            corruption: {
              mod: pick(random, enchants),
              tier: 0,
              at: round(random()),
              made: 'explicit'
            }
          })
      }
    }
    case 'rare-line': {
      const rare = modsFor(start).filter(
        ({ file, type }) => file === 'Bloodmarked' && type === 'Suffix'
      )
      const given =
        rare.length > 0
          ? [{ mod: pick(random, rare), tier: 1, at: round(random()), made: 'fractured' } as const]
          : []
      const piece = plain(given)
      // Where there is no such pool, a plain line is fractured.
      return given.length > 0 || !isWorn || piece.rarity === 'Magic'
        ? piece
        : { ...piece, affixes: madeAs(piece.affixes, 0, 'fractured') }
    }
    case 'desecrated': {
      const veiled = modsFor(start).filter(
        ({ file, type }) => file === 'Veiled' && (type === 'Suffix' || type === 'Prefix')
      )
      return plain(
        veiled.length > 0
          ? [{ mod: pick(random, veiled), tier: 1, at: round(random()), made: 'desecrated' }]
          : []
      )
    }
    default:
      return plain()
  }
}
