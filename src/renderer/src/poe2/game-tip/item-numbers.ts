import type { Poe2BuildItem, Poe2ItemHeader } from '../../../../shared/poe2/build'
import type { BaseRecord } from './game-texts'

/** A number of the item as it is now. Null when a line of the item leaves it open, as "(5-8)" does. */
export type ItemNumber = { readonly value: number | null; readonly altered: boolean }
export type ItemRange = {
  readonly range: readonly [number, number] | null
  readonly altered: boolean
}

const DAMAGE_KINDS = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos'] as const
export type DamageKind = (typeof DAMAGE_KINDS)[number]

const VALUE = String.raw`[+-]?(?:\([\d.-]+\)|[\d.]+)`

/** Sums what the item's own lines give, or null when one of them has no settled number. */
function sumOf(lines: readonly string[], pattern: string): number | null {
  const wanted = new RegExp(`^${pattern.replaceAll('#', `(${VALUE})`)}$`, 'i')
  let sum = 0
  for (const line of lines) {
    const written = wanted.exec(line.trim())?.[1]
    if (written?.includes('(')) {
      return null
    }
    sum += Number(written ?? 0)
  }
  return sum
}

const says = (lines: readonly string[], sentence: RegExp): boolean =>
  lines.some((line) => sentence.test(line.trim()))

/** "increased" less "reduced", in percent. */
function percentOf(lines: readonly string[], what: string): number | null {
  const [more, less] = ['increased', 'reduced'].map((word) => sumOf(lines, `#% ${word} ${what}`))
  return more === null || less === null ? null : more - less
}

function numberOf(base: number, value: number | null, digits: number): ItemNumber {
  const shown = value === null ? null : Number(value.toFixed(digits))
  return { value: shown, altered: shown !== base }
}

const scaled = (base: number, added: number | null, percent: number | null): number | null =>
  added === null || percent === null ? null : (base + added) * (1 + percent / 100)

function damageOf(
  kind: DamageKind,
  { weapon = {} }: BaseRecord,
  lines: readonly string[],
  quality: number
): ItemRange | null {
  const added = lines.flatMap((line) => {
    const [, least, most] =
      new RegExp(`^Adds (${VALUE}) to (${VALUE}) ${kind} Damage$`, 'i').exec(line.trim()) ?? []
    return least === undefined || most === undefined ? [] : [[Number(least), Number(most)] as const]
  })
  if (kind === 'Physical' && says(lines, /^no physical damage$/i)) {
    return null
  }
  const percent =
    kind === 'Physical'
      ? percentOf(lines, 'Physical Damage')
      : kind === 'Chaos'
        ? 0
        : sumOf(lines, 'Has #% increased Elemental Damage')
  const base = [weapon[`${kind}Min`] ?? 0, weapon[`${kind}Max`] ?? 0] as const
  if (added.length === 0 && base[1] === 0) {
    return null
  }
  // In the order Path of Building multiplies: another one rounds some halves the other way.
  const whole = (sum: number): number =>
    Math.round(
      sum * (1 + (percent ?? Number.NaN) / 100) * (kind === 'Physical' ? 1 + quality / 100 : 1)
    )
  const least = whole(added.reduce((sum, [more]) => sum + more, base[0]))
  const most = whole(added.reduce((sum, [, more]) => sum + more, base[1]))
  return {
    range: Number.isFinite(least + most) ? [least, most] : null,
    altered: least !== base[0] || most !== base[1]
  }
}

export type WeaponNumbers = {
  readonly damage: readonly (ItemRange & { readonly kind: DamageKind })[]
  readonly crit: ItemNumber | null
  readonly rate: ItemNumber | null
  readonly reload: ItemNumber | null
}

/** The same sums Path of Building does for the weapon alone. */
export function weaponNumbers(item: Poe2BuildItem, record: BaseRecord): WeaponNumbers | null {
  const { weapon } = record
  if (!weapon) {
    return null
  }
  const { lines } = item
  const speed = percentOf(lines, 'Attack Speed')
  const reloadSpeed = percentOf(lines, 'Reload Speed')
  const { CritChanceBase: crit, AttackRateBase: rate, ReloadTimeBase: reload } = weapon
  const fixedCrit = sumOf(lines, "This Weapon's Critical Hit Chance is #%")
  return {
    damage: DAMAGE_KINDS.flatMap((kind) => {
      const damage = damageOf(kind, record, lines, item.quality ?? 0)
      return damage ? [{ kind, ...damage }] : []
    }),
    crit: crit
      ? numberOf(
          crit,
          fixedCrit ||
            scaled(
              crit,
              sumOf(lines, '#% to Critical Hit Chance'),
              percentOf(lines, 'Critical Hit Chance')
            ),
          2
        )
      : null,
    rate: rate ? numberOf(rate, scaled(rate, 0, speed), 2) : null,
    reload: reload
      ? numberOf(
          reload,
          speed === null || reloadSpeed === null
            ? null
            : reload / (1 + (speed + reloadSpeed) / 100),
          2
        )
      : null
  }
}

const DEFENCES = [
  ['armour', 'Armour'],
  ['evasion', 'Evasion'],
  ['energyShield', 'EnergyShield'],
  ['ward', 'Ward']
] as const satisfies readonly (readonly [keyof Poe2ItemHeader, string])[]
export type DefenceKind = (typeof DEFENCES)[number][0]

const DEFENCE_WORDS = /armour|evasion|energy shield|runic ward|defences/i

/** The item's own text says them; without that, the base's while nothing on the item changes it. */
export function defenceNumbers(
  { header, lines, quality }: Poe2BuildItem,
  { armour }: BaseRecord
): readonly (ItemNumber & { readonly kind: DefenceKind })[] {
  return DEFENCES.flatMap(([kind, field]) => {
    const base = armour?.[field] ?? 0
    const said = header?.[kind]
    const isPlain = !quality && !lines.some((line) => DEFENCE_WORDS.test(line))
    const value = said ?? (isPlain ? base : null)
    return value === 0 || (value === null && base === 0)
      ? []
      : [{ kind, value, altered: value !== base }]
  })
}

export function blockNumber({ lines }: Poe2BuildItem, { armour }: BaseRecord): ItemNumber | null {
  const base = armour?.BlockChance
  if (!base) {
    return null
  }
  const value = scaled(base, sumOf(lines, '#% to Block Chance'), percentOf(lines, 'Block Chance'))
  return {
    value: value && Math.floor(value),
    altered: value === null || Math.floor(value) !== base
  }
}

export type BeltNumbers = {
  readonly life: ItemNumber | null
  readonly mana: ItemNumber | null
  readonly duration: ItemNumber
  readonly used: ItemNumber
  readonly most: ItemNumber
}

/** Flasks and charms. */
export function beltNumbers(item: Poe2BuildItem, record: BaseRecord): BeltNumbers | null {
  const { flask, charm } = record
  const own = flask ?? charm
  if (!own) {
    return null
  }
  const { lines } = item
  const quality = 1 + (item.quality ?? 0) / 100
  const rate = percentOf(lines, 'Recovery Rate')
  const recovered = (base: number | undefined, what: string): ItemNumber | null => {
    const percent = percentOf(lines, `(?:Amount|${what}) Recovered`)
    return base ? numberOf(base, scaled(base * quality, 0, percent), 0) : null
  }
  const duration = scaled(own.duration, 0, percentOf(lines, 'Duration'))
  const used = scaled(own.chargesUsed, 0, percentOf(lines, 'Charges per use'))
  return {
    life: recovered(flask?.life, 'Life'),
    mana: recovered(flask?.mana, 'Mana'),
    duration: numberOf(
      own.duration,
      duration === null || rate === null
        ? null
        : flask
          ? duration / (1 + rate / 100)
          : duration * quality,
      1
    ),
    used: numberOf(own.chargesUsed, used && Math.floor(used), 0),
    most: numberOf(
      own.chargesMax,
      scaled(
        own.chargesMax,
        sumOf(lines, '# to Maximum Charges'),
        percentOf(lines, '(?:Maximum )?Charges')
      ),
      0
    )
  }
}

export function spiritNumber(item: Poe2BuildItem, record: BaseRecord): ItemNumber | null {
  const { spirit } = record
  const said = item.header?.spirit
  if (!spirit) {
    return null
  }
  const isPlain = !item.lines.some((line) => /spirit/i.test(line))
  const value = said ?? (isPlain ? spirit : null)
  return { value, altered: value !== spirit }
}

/** What the item asks for, after its own lines about it. */
export function itemNeeds(
  item: Poe2BuildItem,
  { req }: BaseRecord
): { level: number | null; str: number; dex: number; int: number } {
  const { lines } = item
  const isFree = says(lines, /^has no attribute requirements$/i)
  const asked = (base = 0, attribute: string): number => {
    const added = sumOf(lines, `# ${attribute} Requirement`) ?? 0
    const percent = percentOf(lines, `(?:Attribute Requirements|${attribute} Requirement)`) ?? 0
    return isFree ? 0 : Math.floor((base + added) * (1 + percent / 100))
  }
  return {
    level: item.levelReq ?? req?.level ?? null,
    str: asked(req?.str, 'Strength'),
    dex: asked(req?.dex, 'Dexterity'),
    int: asked(req?.int, 'Intelligence')
  }
}
