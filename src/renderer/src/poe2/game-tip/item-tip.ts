import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import { priceOfUnique } from '../../../../shared/poe2/prices'
import { baseName, rarityLook } from '../build/item-look'
import { sayPrice } from '../prices/price-words'
import {
  beltNumbers,
  blockNumber,
  defenceNumbers,
  itemNeeds,
  spiritNumber,
  weaponNumbers,
  type ItemNumber
} from './item-numbers'
import {
  factLine,
  isFilled,
  needsLine,
  recordOf,
  textLine,
  type TipContext,
  type TipLine,
  type TipSubject,
  type TipView
} from './tip-view'

const RARITY_TEXT = {
  normal: 'rarityNormal',
  magic: 'rarityMagic',
  rare: 'rarityRare',
  unique: 'rarityUnique'
} as const
const DAMAGE_TEXT = {
  Physical: 'tipPhysical',
  Fire: 'tipFire',
  Cold: 'tipCold',
  Lightning: 'tipLightning',
  Chaos: 'tipChaos'
} as const
const DEFENCE_TEXT = {
  armour: 'tipArmour',
  evasion: 'tipEvasion',
  energyShield: 'tipEnergyShield',
  ward: 'tipWard'
} as const

/** The name on the item: uniques have a translation, a rare's is only its own. */
export function itemName(item: Poe2BuildItem, { words }: Pick<TipContext, 'words'>): string {
  const look = rarityLook(item.rarity)
  return look === 'unique'
    ? words.name('uniques', item.name)
    : look === 'rare'
      ? item.name
      : words.name('bases', item.name)
}

function numbersOf(item: Poe2BuildItem, context: TipContext): readonly TipLine[] {
  const { t, n } = context
  const record = recordOf(context.bases, baseName(item)) ?? {}
  const weapon = weaponNumbers(item, record)
  const belt = beltNumbers(item, record)
  const fact = (
    label: string,
    number: ItemNumber | null | undefined,
    say = (value: number): string => n(value, 2)
  ): readonly TipLine[] =>
    !number
      ? []
      : number.value === null
        ? [factLine(label, t('notInformed'), 'unknown')]
        : [factLine(label, say(number.value), number.altered ? 'altered' : undefined)]
  const seconds = (value: number): string => t('tipSeconds', { n: n(value, 2) })
  const percent = (value: number): string => `${n(value, 2)}%`
  return [
    ...(item.quality ? [factLine(t('tipQuality'), `+${item.quality}%`, 'altered')] : []),
    ...(weapon?.damage ?? []).map(({ kind, range, altered }) =>
      range
        ? factLine(
            t(DAMAGE_TEXT[kind]),
            t('tipRange', { from: n(range[0]), to: n(range[1]) }),
            altered ? 'altered' : undefined
          )
        : factLine(t(DAMAGE_TEXT[kind]), t('notInformed'), 'unknown')
    ),
    ...fact(t('tipCrit'), weapon?.crit, percent),
    ...fact(t('tipAttacks'), weapon?.rate),
    ...fact(t('tipReload'), weapon?.reload, seconds),
    ...defenceNumbers(item, record).flatMap((number) => fact(t(DEFENCE_TEXT[number.kind]), number)),
    ...fact(t('tipBlock'), blockNumber(item, record), percent),
    ...fact(t('tipSpirit'), spiritNumber(item, record)),
    ...fact(t('tipLife'), belt?.life),
    ...fact(t('tipMana'), belt?.mana),
    ...fact(t('tipDuration'), belt?.duration, seconds),
    ...fact(t('tipChargesUsed'), belt?.used),
    ...fact(t('tipChargesMost'), belt?.most)
  ]
}

/** Runes by name, then what they give; or how many places are free. */
function socketsOf(
  item: Poe2BuildItem,
  runes: readonly string[],
  { t, words }: TipContext
): readonly TipLine[] {
  const sockets = Math.max(item.header?.sockets ?? 0, runes.length)
  const free = sockets - runes.length
  // Without the runes' names, their lines are the only sign that the places are taken.
  const isKnown = runes.length > 0 || item.runeLines.length === 0
  return [
    ...(sockets > 0
      ? [
          factLine(
            t('tipSockets'),
            free > 0 && isKnown ? t('tipSocketsFree', { n: sockets, free }) : String(sockets)
          )
        ]
      : []),
    ...runes.map((rune) => textLine(words.name('bases', rune), 'extra')),
    ...words.lines(item.runeLines).map((line) => textLine(line, 'extra'))
  ]
}

/** Only of a common unique: a foil one is worth something else. */
function priceLines(item: Poe2BuildItem, context: TipContext): readonly TipLine[] {
  const price =
    item.rarity === 'UNIQUE' ? priceOfUnique(context.prices, item.name, item.base) : null
  if (!price) {
    return []
  }
  const { value, known, about, warning } = sayPrice(price, context)
  return [
    factLine(context.t('priceEstimated'), value, known ? undefined : 'unknown'),
    ...(warning ? [textLine(warning, 'warning')] : []),
    ...(about ? [textLine(about, 'muted')] : [])
  ]
}

export function itemTip(
  { item, runes = [], note, worn, mine }: Extract<TipSubject, { kind: 'item' }>,
  context: TipContext
): TipView {
  const { t, words } = context
  const look = rarityLook(item.rarity)
  const official = baseName(item)
  const record = recordOf(context.bases, official) ?? {}
  const title = itemName(item, context)
  const base = words.name('bases', official)
  const lines = (list: readonly string[]): readonly TipLine[] =>
    words.lines(list).map((line) => textLine(line))
  // "Armour/Energy Shield" is two words of the game.
  const kinds = new Set([record.type, ...(record.sub?.split('/') ?? [])])
  const buffs = lines(record.charm?.buff ?? [])
  const state = [
    ...(item.corrupted ? [textLine(t('corrupted'), 'bad')] : []),
    ...(item.header?.mirrored ? [textLine(t('tipMirrored'), 'muted')] : []),
    ...(note ? [textLine(note, 'muted')] : [])
  ]
  return {
    tone: look,
    title,
    ...(title.includes(base) ? {} : { base }),
    type: [
      ...[...kinds].flatMap((kind) => (kind ? [words.name('words', kind)] : [])),
      t(RARITY_TEXT[look]),
      ...(item.itemLevel ? [t('itemLevel', { n: item.itemLevel })] : [])
    ].join(' · '),
    sections: [
      numbersOf(item, context),
      needsLine(itemNeeds(item, record), context, worn, mine),
      socketsOf(item, runes, context),
      words.lines(item.enchantLines).map((line) => textLine(line, 'extra')),
      [...lines(item.implicitLines), ...buffs],
      lines(item.explicitLines),
      state,
      priceLines(item, context)
    ].filter(isFilled)
  }
}
