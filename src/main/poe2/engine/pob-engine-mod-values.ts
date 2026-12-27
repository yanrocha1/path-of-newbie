import type { Poe2ItemModValue, Poe2ItemModValues } from '../../../shared/poe2/engine'

type Rec = Record<string, unknown>

const asRec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {})
const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null
const amount = (v: unknown): number => Math.max(0, numOrNull(v) ?? 0)

function normalizeMod(raw: unknown): Poe2ItemModValue[] {
  const mod = asRec(raw)
  const value = numOrNull(mod.value)
  const ids = Array.isArray(mod.ids) ? mod.ids.filter((id) => typeof id === 'string') : []
  if (value === null || ids.length === 0 || typeof mod.text !== 'string') {
    return []
  }
  return [
    {
      ids,
      text: mod.text,
      affix: mod.affix === 'prefix' || mod.affix === 'both' ? mod.affix : 'suffix',
      onlyFromBreach: mod.breach === true,
      value,
      worn: numOrNull(mod.worn),
      damage: numOrNull(mod.damage),
      toughness: numOrNull(mod.toughness)
    }
  ]
}

/** `values` is null when the trade site has no search for this kind of piece. */
export function normalizeItemModValues(
  slot: string,
  raw: unknown
): { readonly values: Poe2ItemModValues | null; readonly nextCursor: number | null } {
  const root = asRec(raw)
  if (root.supported !== true || typeof root.category !== 'string') {
    return { values: null, nextCursor: null }
  }
  const keep = asRec(root.keep)
  const resistances = asRec(keep.resistances)
  const attributes = asRec(keep.attributes)
  const wornGain = asRec(root.wornGain)
  const properties = asRec(root.properties)
  return {
    values: {
      slot,
      category: root.category,
      grantingBase: typeof root.grantingBase === 'string' ? root.grantingBase : null,
      grantedDamage: amount(root.grantedDamage),
      level: numOrNull(root.level) ?? 1,
      measured: root.measured === 'included-skills' ? 'included-skills' : 'main-skill',
      mainSkill: String(root.mainSkill ?? ''),
      keep: {
        resistances: {
          fire: amount(resistances.fire),
          cold: amount(resistances.cold),
          lightning: amount(resistances.lightning),
          chaos: amount(resistances.chaos)
        },
        attributes: {
          str: amount(attributes.str),
          dex: amount(attributes.dex),
          int: amount(attributes.int)
        },
        spirit: amount(keep.spirit)
      },
      wornGain: {
        damage: numOrNull(wornGain.damage),
        toughness: numOrNull(wornGain.toughness)
      },
      properties: {
        armour: numOrNull(properties.armour),
        evasion: numOrNull(properties.evasion),
        energyShield: numOrNull(properties.energyShield),
        spirit: numOrNull(properties.spirit),
        damagePerSecond: numOrNull(properties.damagePerSecond),
        runes: amount(properties.runes)
      },
      mods: Array.isArray(root.mods) ? root.mods.flatMap(normalizeMod) : []
    },
    nextCursor: numOrNull(root.nextCursor)
  }
}

export function joinItemModValues(parts: readonly Poe2ItemModValues[]): Poe2ItemModValues | null {
  const [first] = parts
  return first ? { ...first, mods: parts.flatMap((part) => part.mods) } : null
}
