import type { Poe2PieceWish, Poe2WishGain } from '../../../../shared/poe2/engine'
import type { GameWords } from '../../../../shared/poe2/game-language'
import type { ItemKind } from '../../../../shared/poe2/build/item-kinds'
import type { ItemSlot, StatId } from '../../../../shared/poe2/highlight-targets'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { readLine, type Read } from '../screens/compare-lines'
import { NUMBER_LOOKS } from '../swap/number-looks'

type Texts = Pick<Poe2Texts, 't' | 'n'>

const PLACE = {
  weapon: 'improveWeapon',
  offhand: 'improveOffhand',
  helmet: 'improveHelmet',
  body: 'improveBody',
  gloves: 'improveGloves',
  boots: 'improveBoots',
  belt: 'improveBelt',
  amulet: 'improveAmulet',
  ring1: 'improveRing1',
  ring2: 'improveRing2',
  lifeFlask: 'improveLifeFlask',
  manaFlask: 'improveManaFlask',
  charm1: 'improveCharm',
  charm2: 'improveCharm',
  charm3: 'improveCharm'
} as const satisfies Record<ItemSlot, TextKey>
const HELD: Partial<Record<ItemKind, TextKey>> = {
  wand: 'improveWand',
  staff: 'improveStaff',
  quarterstaff: 'improveStaff',
  bow: 'improveBow',
  focus: 'improveFocus',
  shield: 'improveShield',
  buckler: 'improveShield'
}

/** The piece of a place inside a sentence, with its little word: "a varinha". */
export function thePiece(slot: ItemSlot, kind: ItemKind | null, { t }: Pick<Texts, 't'>): string {
  const held = (slot === 'weapon' || slot === 'offhand') && kind ? HELD[kind] : undefined
  return t(held ?? PLACE[slot])
}

/** A title with its last part in italic ember: the piece, and not only its last word. */
export function swapTitle(key: TextKey, piece: string, { t }: Pick<Texts, 't'>): [string, string] {
  return [t(key, { piece: '' }).trim(), piece]
}

type Resisted = 'fire' | 'cold' | 'lightning' | 'chaos'
/** One name for each damage, the one the lines of a piece have: alone, and after "dano". */
export const ELEMENT = {
  fire: 'improveFire',
  cold: 'improveCold',
  lightning: 'improveLightning',
  chaos: 'improveChaos'
} as const satisfies Record<Resisted, TextKey>
export const OF_ELEMENT = {
  fire: 'improveOfFire',
  cold: 'improveOfCold',
  lightning: 'improveOfLightning',
  chaos: 'improveOfChaos'
} as const satisfies Record<Resisted, TextKey>
export const RESISTANCE = {
  fire: 'improveResistFire',
  cold: 'improveResistCold',
  lightning: 'improveResistLightning',
  chaos: 'improveResistChaos'
} as const satisfies Record<Resisted, TextKey>

const SHORT: Partial<Record<string, TextKey>> = {
  moveSpeed: 'improveSpeed',
  shield: 'shieldShort',
  ...ELEMENT
}
const LITTLE: Partial<Record<string, TextKey>> = {
  life: 'improveLittleLife',
  shield: 'improveLittleShield',
  moveSpeed: 'improveLittleSpeed'
}
const MENDED = {
  str: 'strength',
  dex: 'dexterity',
  int: 'intelligence',
  spirit: 'swapSpirit'
} as const satisfies Record<string, TextKey>
const isResisted = (what: string): what is Resisted => what in ELEMENT

export type GainWords = {
  /** What grows, over the big number. */
  readonly name: string
  readonly value: string
  /** The same in a line: "17 fogo". */
  readonly short: string
  /** What the piece is wanting, in two or three words. */
  readonly why: string
  /** The person's number today and with it, or how much is missing. */
  readonly detail: string | null
}

const lower = (word: string): string => word.toLowerCase()

/** The engine's number, short, and never a zero for something that was measured. */
export function gainWords(
  gain: Poe2WishGain,
  texts: Texts,
  words: Pick<GameWords, 'name'>,
  own: Partial<Readonly<Record<StatId, number>>>,
  /** Joins names in the language of the app. */
  list: (names: readonly string[]) => string
): GainWords {
  const { t, n } = texts
  const written = (value: number): string => n(value, Math.abs(value) < 10 ? 1 : 0)
  const from = (before: number | undefined, after: (was: number) => number, unit = '') =>
    before === undefined ? null : `${n(before)}${unit} → ${n(Math.round(after(before)))}${unit}`
  if (gain.is === 'mend') {
    const name = t(MENDED[gain.what])
    const value = written(gain.missing - gain.left)
    return {
      name,
      value,
      short: `${value} ${gain.what === 'spirit' ? name : lower(name)}`,
      why: t('improveLacks', { what: gain.what === 'spirit' ? name : lower(name) }),
      detail: gain.left > 0 ? t('improveMissing', { n: written(gain.missing) }) : null
    }
  }
  if (gain.is === 'share') {
    const value = `${written(gain.by * 100)}%`
    if (gain.what === 'effectiveLife') {
      return {
        name: t('effectiveLife'),
        value,
        short: `${value} ${lower(t('life'))}`,
        why: t('improveLittleLife'),
        detail: null
      }
    }
    return {
      name: gain.skill
        ? t('improveOfSkill', { skill: words.name('gems', gain.skill) })
        : t(gain.minion ? 'improveMinions' : 'damagePerSecond'),
      value,
      short: `${value} ${lower(t('damageShort'))}`,
      why: t('improveLittleDamage'),
      detail: gain.skill || gain.minion ? null : from(own.damage, (was) => was * (1 + gain.by))
    }
  }
  const [what] = gain.what
  const resists = gain.what.filter(isResisted)
  if (resists.length > 1) {
    const value = `${written(gain.by)}%`
    const all = list(resists.map((one) => t(OF_ELEMENT[one])))
    return {
      name: t('improveResistances', { what: all }),
      value,
      short: value,
      why: t('improveResistances', { what: all }),
      detail: null
    }
  }
  const isResistance = isResisted(what)
  const value =
    what === 'moveSpeed'
      ? `${written(gain.by * 100)}%`
      : `${written(gain.by)}${isResistance ? '%' : ''}`
  const name = t(isResisted(what) ? RESISTANCE[what] : NUMBER_LOOKS[what][0])
  const short = SHORT[what]
  return {
    name,
    value,
    short: `${isResistance ? written(gain.by) : value} ${lower(short ? t(short) : name)}`,
    why: isResistance
      ? gain.short === null
        ? t('improveLittleResistance')
        : t('improveLacks', { what: lower(name) })
      : t(LITTLE[what] ?? 'improveLittle'),
    detail:
      what === 'life' || what === 'shield'
        ? from(own[what], (was) => was + gain.by)
        : isResistance
          ? from(own[what as StatId], (was) => was + gain.by, '%')
          : null
  }
}

export type LookLine = {
  readonly name: string
  readonly now: string
  readonly wanted: string
  /** The whole line as a piece has it: theirs, or the wanted one while there is none. */
  readonly said: string
  /** Free to go: nothing to look for. */
  readonly goes?: true
}

/** In Portuguese the number comes last, after what says that it scales. */
const SCALED = /( aumentad[oa]s?) em …$/
const readPlain = (line: string): Read & { line: string } => {
  const read = readLine(line)
  return {
    ...read,
    line,
    name: read.name.replace(SCALED, '$1'),
    short: read.short.replace(SCALED, '')
  }
}
/** A number that adds and one that scales are never the same line. */
const keyOf = ({ kind, name }: Read): string => `${kind} ${name}`

/** The lines to look for beside those of the worn piece, and at the end what may go for them. */
export function lookLines(
  wishes: readonly Pick<Poe2PieceWish, 'lines' | 'instead' | 'better'>[],
  worn: readonly string[],
  { t }: Pick<Texts, 't'>
): readonly LookLine[] {
  const theirs = worn.map(readPlain)
  const has = new Map(theirs.map((line) => [keyOf(line), line]))
  const wanted = wishes.flatMap(({ lines }) => lines).map(readPlain)
  const named = new Set(wanted.map(keyOf))
  const gone = wishes
    .flatMap(({ instead, better }) => (instead === null || better ? [] : [readPlain(instead)]))
    .filter((line) => !named.has(keyOf(line)) && named.add(keyOf(line)))
  // Beside a line of the same thing that adds, the one that scales says so.
  const all = [...wanted, ...gone, ...theirs]
  const nameOf = ({ name, short }: Read): string =>
    all.some((other) => other.short === short && other.name !== name) ? name : short
  return [
    ...wanted.map((line) => ({
      name: nameOf(line),
      now: has.get(keyOf(line))?.value ?? (line.value ? '0' : t('buildHasNot')),
      wanted: line.value ? t('improveOrMore', { n: line.value }) : t('buildHas'),
      said: (has.get(keyOf(line)) ?? line).line
    })),
    ...gone.map((line) => ({
      name: nameOf(line),
      now: line.value || t('buildHas'),
      wanted: t('improveMayLose'),
      said: line.line,
      goes: true as const
    }))
  ]
}
