import type {
  HeraldEstimate,
  Poe2CalculatedStats,
  Poe2EnginePhaseSnapshot,
  Poe2Unrecognised
} from '../../../shared/poe2/engine'

type Rec = Record<string, unknown>

const numOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null

const asRec = (v: unknown): Rec => (v && typeof v === 'object' ? (v as Rec) : {})

function normalizeResist(raw: unknown) {
  const o = asRec(raw)
  return {
    value: numOrNull(o.value),
    overCap: numOrNull(o.overCap),
    max: numOrNull(o.max)
  }
}

const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : [])

/** Null while everything is known, which is nearly always. The engine's tables have no order. */
function normalizeUnrecognised(raw: unknown): Poe2Unrecognised | null {
  const root = asRec(raw)
  const pieces = list(root.pieces)
    .map(asRec)
    .map(({ place, id }) => ({ place: String(place), id: String(id) }))
    .sort((a, b) => a.place.localeCompare(b.place))
  const gems = [...new Set(list(root.gems).map(String))]
  const points = [...new Set(list(root.points).map(Number))].sort((a, b) => a - b)
  return pieces.length + gems.length + points.length > 0 ? { pieces, gems, points } : null
}

function normalizeHerald(raw: unknown): HeraldEstimate | null {
  const root = asRec(raw)
  const [decay, increased, scale] = [root.decay, root.increased, root.scale].map(numOrNull)
  if (typeof root.name !== 'string' || !decay || !increased || !scale) {
    return null
  }
  return {
    name: root.name,
    level: Number(root.level ?? 1),
    source: String(root.source ?? ''),
    decay,
    increased,
    decayPerHit: numOrNull(root.decayPerHit) ?? decay * increased,
    hitSet: root.hitSet === 2 ? 2 : 1,
    scale,
    explosionSet: root.explosionSet === 2 ? 2 : 1,
    full: numOrNull(root.full),
    rest: numOrNull(root.rest) ?? 0,
    usualHits: numOrNull(root.usualHits),
    usualCycle: numOrNull(root.usualCycle),
    hits: numOrNull(root.hits),
    cycle: numOrNull(root.cycle),
    stored: numOrNull(root.stored),
    explosion: numOrNull(root.explosion),
    damagePerSecond: numOrNull(root.damagePerSecond),
    attack: numOrNull(root.attack),
    attackSkill: typeof root.attackSkill === 'string' ? root.attackSkill : null,
    attackSpeed: numOrNull(root.attackSpeed),
    isShown: root.isShown === true
  }
}

export function normalizeCalculatedStats(raw: unknown): Poe2CalculatedStats {
  const root = asRec(raw)
  const ph = asRec(root.phase)
  const rs = asRec(root.resources)
  const at = asRec(root.attributes)
  const re = asRec(root.resistances)
  const df = asRec(root.defences)
  const rg = asRec(root.regeneration)
  const of = asRec(root.offence)
  const unrecognised = normalizeUnrecognised(root.unrecognised)
  const herald = normalizeHerald(of.herald)
  const rawSkills = Array.isArray(of.skills) ? (of.skills as Rec[]) : []

  return {
    kind: 'calculated-now',
    calculatedNow: true,
    pobVersion: String(root.pobVersion ?? '?'),
    phase: {
      level: numOrNull(ph.level),
      className: String(ph.className ?? ''),
      ascendancy: String(ph.ascendancy ?? ''),
      activeSpec: Number(ph.activeSpec ?? 1),
      activeItemSet: Number(ph.activeItemSet ?? 1),
      activeWeaponSet: ph.activeWeaponSet === 2 ? 2 : 1,
      activeSkillSet: Number(ph.activeSkillSet ?? 1),
      activeConfigSet: Number(ph.activeConfigSet ?? 1),
      mainSocketGroup: Number(ph.mainSocketGroup ?? 1),
      mainSkill: String(ph.mainSkill ?? ''),
      allocatedNodeCount: Number(ph.allocatedNodeCount ?? 0)
    },
    resources: {
      life: numOrNull(rs.life),
      energyShield: numOrNull(rs.energyShield),
      mana: numOrNull(rs.mana),
      spirit: numOrNull(rs.spirit),
      spiritReserved: numOrNull(rs.spiritReserved),
      spiritUnreserved: numOrNull(rs.spiritUnreserved)
    },
    attributes: {
      str: numOrNull(at.str),
      dex: numOrNull(at.dex),
      int: numOrNull(at.int),
      reqStr: numOrNull(at.reqStr),
      reqDex: numOrNull(at.reqDex),
      reqInt: numOrNull(at.reqInt),
      most: {
        str: numOrNull(asRec(at.most).str),
        dex: numOrNull(asRec(at.most).dex),
        int: numOrNull(asRec(at.most).int)
      }
    },
    resistances: {
      fire: normalizeResist(re.fire),
      cold: normalizeResist(re.cold),
      lightning: normalizeResist(re.lightning),
      chaos: normalizeResist(re.chaos)
    },
    defences: {
      totalEhp: numOrNull(df.totalEhp),
      armour: numOrNull(df.armour),
      physicalDamageReduction: numOrNull(df.physicalDamageReduction),
      evasion: numOrNull(df.evasion),
      evadeChance: numOrNull(df.evadeChance),
      physMaxHit: numOrNull(df.physMaxHit),
      fireMaxHit: numOrNull(df.fireMaxHit),
      coldMaxHit: numOrNull(df.coldMaxHit),
      lightningMaxHit: numOrNull(df.lightningMaxHit),
      chaosMaxHit: numOrNull(df.chaosMaxHit)
    },
    regeneration: {
      life: numOrNull(rg.life),
      energyShield: numOrNull(rg.energyShield),
      mana: numOrNull(rg.mana)
    },
    offence: {
      // poe2: preserve whether offence stats come from output.Minion or the player.
      damageSource: of.damageSource === 'minion' ? 'minion' : 'player',
      fullDpsSource:
        of.fullDpsSource === 'minion' || of.fullDpsSource === 'mixed' ? of.fullDpsSource : 'player',
      fullDps: numOrNull(of.fullDps),
      combinedDps: numOrNull(of.combinedDps),
      totalDps: numOrNull(of.totalDps),
      totalDotDps: numOrNull(of.totalDotDps),
      fullDotDps: numOrNull(of.fullDotDps),
      averageHit: numOrNull(of.averageHit),
      speed: numOrNull(of.speed),
      critChance: numOrNull(of.critChance),
      critMultiplier: numOrNull(of.critMultiplier),
      hitChance: numOrNull(of.hitChance),
      skills: rawSkills.map((sk) => ({
        name: String(sk.name ?? ''),
        dps: numOrNull(sk.dps),
        count: Number(sk.count ?? 1)
      })),
      ...(herald ? { herald } : {}),
      ...(of.unknown === 'stored' || of.unknown === 'zero' ? { unknown: of.unknown } : {}),
      ...(typeof of.unknownSkill === 'string' ? { unknownSkill: of.unknownSkill } : {})
    },
    ...(root.chaosImmune === true ? { chaosImmune: true } : {}),
    ...(unrecognised ? { unrecognised } : {})
  }
}

export function normalizeEngineSnapshot(raw: unknown): Poe2EnginePhaseSnapshot {
  const root = asRec(raw)
  return {
    stats: normalizeCalculatedStats(root.stats),
    specs: Array.isArray(root.specs) ? (root.specs as string[]) : [],
    equipped: asRec(root.equipped) as Poe2EnginePhaseSnapshot['equipped'],
    undoDepth: Number(root.undoDepth ?? 0),
    luaMemKB: Number(root.luaMemKB ?? 0)
  }
}
