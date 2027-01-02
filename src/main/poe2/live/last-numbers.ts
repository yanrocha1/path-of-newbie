import { createHash } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import type { HeraldEstimate, Poe2CalculatedStats } from '../../../shared/poe2/engine'
import type { LastOwnNumbers, WeaponSet, WornPiece } from '../../../shared/poe2/live'
import { isJewelSlot, isOwnSlot } from '../../../shared/poe2/live/own-pieces'
import type { PersonRewards } from '../../../shared/poe2/leveling/person-rewards'
import type { SaidAttributes } from './own-attributes'
import { readText, writeWhole } from '../saved-data/held-files'

const FILE = 'poe2-last-numbers.json'
/** Before the second the points of any attribute counted as nothing; before the third the damage of a
 *  Herald that explodes was of the attack beside it; before the fourth the bonuses of the campaign were
 *  supposed. */
const VERSION = 4
/** Both sets of weapons of a few characters. */
const MOST = 12

/** All that has to be the same for the last numbers to still be of this person. */
export type NumbersOwner = {
  readonly character: string
  readonly build: string
  readonly xml: string | null
  readonly pieces: readonly WornPiece[]
  readonly said?: SaidAttributes | null
  readonly rewards?: PersonRewards
}
type Kept = { readonly whose: string; readonly of: string; readonly numbers: LastOwnNumbers }

type Part = 'resources' | 'attributes' | 'defences' | 'regeneration' | 'offence'
const PARTS: { readonly [P in Part]: readonly Exclude<keyof Poe2CalculatedStats[P], 'most'>[] } = {
  resources: ['life', 'energyShield', 'mana', 'spirit', 'spiritReserved', 'spiritUnreserved'],
  attributes: ['str', 'dex', 'int', 'reqStr', 'reqDex', 'reqInt'],
  defences: [
    'totalEhp',
    'armour',
    'physicalDamageReduction',
    'evasion',
    'evadeChance',
    'physMaxHit',
    'fireMaxHit',
    'coldMaxHit',
    'lightningMaxHit',
    'chaosMaxHit'
  ],
  regeneration: ['life', 'energyShield', 'mana'],
  offence: [
    'fullDps',
    'combinedDps',
    'totalDps',
    'totalDotDps',
    'fullDotDps',
    'averageHit',
    'speed',
    'critChance',
    'critMultiplier',
    'hitChance'
  ]
}
const RESISTANCES: readonly (keyof Poe2CalculatedStats['resistances'])[] = [
  'fire',
  'cold',
  'lightning',
  'chaos'
]
const HERALD_NUMBERS: readonly (keyof HeraldEstimate)[] = [
  'full',
  'usualHits',
  'usualCycle',
  'hits',
  'cycle',
  'stored',
  'explosion',
  'damagePerSecond',
  'attack',
  'attackSpeed'
]
const PHASE_NUMBERS: readonly (keyof Poe2CalculatedStats['phase'])[] = [
  'activeSpec',
  'activeItemSet',
  'activeSkillSet',
  'activeConfigSet',
  'mainSocketGroup',
  'allocatedNodeCount'
]

type Raw = Record<string, unknown>
const isRecord = (raw: unknown): raw is Raw =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw)
const isNumber = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw)
const isText = (raw: unknown): raw is string => typeof raw === 'string'
const isOneOf = (raw: unknown, ...all: readonly unknown[]): boolean => all.includes(raw)
const isListOf = (raw: unknown, isOne: (one: unknown) => boolean): boolean =>
  Array.isArray(raw) && raw.every(isOne)
/** A number that could not be worked out is null, and never missing. */
const hasNumbers = (raw: unknown, names: readonly string[]): raw is Raw =>
  isRecord(raw) && names.every((name) => raw[name] === null || isNumber(raw[name]))

function isPhase(raw: unknown): boolean {
  return (
    isRecord(raw) &&
    (raw.level === null || isNumber(raw.level)) &&
    PHASE_NUMBERS.every((name) => isNumber(raw[name])) &&
    [raw.className, raw.ascendancy, raw.mainSkill].every(isText) &&
    isOneOf(raw.activeWeaponSet, undefined, 1, 2)
  )
}

const isUnrecognised = (raw: unknown): boolean =>
  raw === undefined ||
  (isRecord(raw) &&
    isListOf(raw.pieces, (one) => isRecord(one) && isText(one.place) && isText(one.id)) &&
    isListOf(raw.gems, isText) &&
    isListOf(raw.points, isNumber))

const isHerald = (raw: unknown): boolean =>
  raw === undefined ||
  (hasNumbers(raw, HERALD_NUMBERS) &&
    [raw.name, raw.source].every(isText) &&
    (raw.attackSkill === null || isText(raw.attackSkill)) &&
    [raw.level, raw.decay, raw.increased, raw.decayPerHit, raw.scale, raw.rest].every(isNumber) &&
    isOneOf(raw.isShown, true, false) &&
    [raw.hitSet, raw.explosionSet].every((set) => isOneOf(set, 1, 2)))

function isStats(raw: unknown): boolean {
  if (!isRecord(raw) || raw.kind !== 'calculated-now' || raw.calculatedNow !== true) {
    return false
  }
  const { resistances, offence } = raw
  return (
    isText(raw.pobVersion) &&
    isPhase(raw.phase) &&
    Object.entries(PARTS).every(([part, names]) => hasNumbers(raw[part], names)) &&
    isRecord(resistances) &&
    RESISTANCES.every((one) => hasNumbers(resistances[one], ['value', 'overCap', 'max'])) &&
    isRecord(offence) &&
    isOneOf(offence.damageSource, undefined, 'player', 'minion') &&
    isOneOf(offence.fullDpsSource, undefined, 'player', 'minion', 'mixed') &&
    isListOf(
      offence.skills,
      (one) => hasNumbers(one, ['dps']) && isText(one.name) && isNumber(one.count)
    ) &&
    isHerald(offence.herald) &&
    isOneOf(offence.unknown, undefined, 'stored', 'zero') &&
    (offence.unknownSkill === undefined || isText(offence.unknownSkill)) &&
    isOneOf(raw.chaosImmune, undefined, true) &&
    isUnrecognised(raw.unrecognised)
  )
}

const isJewel = (raw: unknown): boolean =>
  isRecord(raw) &&
  isText(raw.slot) &&
  isJewelSlot(raw.slot) &&
  isListOf(raw.lines, isText) &&
  isOneOf(raw.what, 'whole', 'around', 'lines')

const isAttributes = (raw: unknown): boolean =>
  raw === undefined ||
  (isRecord(raw) &&
    isNumber(raw.free) &&
    hasNumbers(raw.fixed, ['str', 'dex', 'int']) &&
    typeof raw.said === 'boolean')

const isKnown = (raw: unknown): boolean =>
  isRecord(raw) &&
  raw.status === 'calculated' &&
  isStats(raw.stats) &&
  isNumber(raw.ownPieces) &&
  isListOf(raw.unread, (one) => isText(one) && isOwnSlot(one)) &&
  (raw.jewels === undefined || isListOf(raw.jewels, isJewel)) &&
  typeof raw.withoutAscendancy === 'boolean' &&
  isOneOf(raw.progress, 'start', 'unknown', 'end') &&
  isOneOf(raw.rewardsUnknown, undefined, true) &&
  isOneOf(raw.restUnknown, undefined, true) &&
  isOneOf(raw.bonusesAssumed, undefined, true) &&
  (raw.emptySockets === undefined || isNumber(raw.emptySockets)) &&
  isAttributes(raw.attributes)

const isKept = (raw: unknown): raw is Kept =>
  isRecord(raw) && isText(raw.whose) && isText(raw.of) && isKnown(raw.numbers)

/** Only marks: what is worn and who wears it are kept elsewhere. */
const markOf = (of: unknown): string =>
  createHash('sha256').update(JSON.stringify(of)).digest('hex').slice(0, 32)

/** The last numbers of each character, to have some on the screen while the engine starts. */
export function lastNumbersBook(folder: string) {
  const file = path.join(folder, FILE)
  let work: Promise<unknown> = Promise.resolve()
  function next<T>(job: () => Promise<T>): Promise<T> {
    const mine = work.then(job)
    work = mine.catch(() => {})
    return mine
  }
  /** Missing, damaged or locked, there are none: they are measured again anyway. */
  async function read(): Promise<readonly Kept[]> {
    try {
      const saved: unknown = JSON.parse(await readText(file))
      return isRecord(saved) && saved.version === VERSION && Array.isArray(saved.numbers)
        ? saved.numbers.filter(isKept)
        : []
    } catch {
      return []
    }
  }
  const marks = (owner: NumbersOwner, weaponSet: WeaponSet) => ({
    whose: markOf([owner.character, weaponSet]),
    of: markOf([owner.build, owner.xml, owner.pieces, owner.said ?? null, owner.rewards ?? null])
  })
  return {
    of: (owner: NumbersOwner, weaponSet: WeaponSet): Promise<LastOwnNumbers | null> =>
      next(async () => {
        const { whose, of } = marks(owner, weaponSet)
        return (await read()).find((one) => one.whose === whose && one.of === of)?.numbers ?? null
      }),
    keep: (owner: NumbersOwner, weaponSet: WeaponSet, numbers: LastOwnNumbers): Promise<void> =>
      next(async () => {
        const mine: Kept = { ...marks(owner, weaponSet), numbers }
        const all = await read()
        if (JSON.stringify(all[0]) !== JSON.stringify(mine)) {
          const others = all.filter(({ whose }) => whose !== mine.whose).slice(0, MOST - 1)
          await writeWhole(file, JSON.stringify({ version: VERSION, numbers: [mine, ...others] }))
        }
      }),
    forget: (): Promise<void> =>
      next(async () => {
        for (const one of [`${file}.tmp`, file]) {
          await rm(one, { force: true, maxRetries: 5, retryDelay: 100 })
        }
      })
  }
}
export type LastNumbers = ReturnType<typeof lastNumbersBook>
