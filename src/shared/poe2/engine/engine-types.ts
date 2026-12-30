import type { Poe2BuildPlan } from './build-plan'
import type { ChaosFact, DamageFacts } from './herald-estimate'
import type { Poe2ItemModValuesRequest } from './item-mod-values'
import type { Poe2PieceWishesParams } from './piece-wishes'
import type { Poe2AttributeFit, Poe2ItemSwapParams, Poe2PiecesToWear } from './piece-swaps'
import type { Poe2PieceView } from './plan-pieces'
import type { Poe2ResistanceStat, Poe2SkillDpsEntry } from './stat-parts'
import type { Poe2Unrecognised } from './unrecognised'
import type { Poe2SupportSwapParams } from './upgrade-values'

export type Poe2PhaseIdentity = {
  readonly level: number | null
  readonly className: string
  readonly ascendancy: string
  readonly activeSpec: number
  readonly activeItemSet: number
  readonly activeWeaponSet?: 1 | 2
  readonly activeSkillSet: number
  readonly activeConfigSet: number
  readonly mainSocketGroup: number
  readonly mainSkill: string
  readonly allocatedNodeCount: number
}

/** Screen-ready numbers calculated by the PoB2 engine for one build phase. */
export type Poe2CalculatedStats = ChaosFact & {
  readonly kind: 'calculated-now'
  readonly calculatedNow: true
  readonly pobVersion: string
  readonly phase: Poe2PhaseIdentity
  readonly resources: {
    readonly life: number | null
    readonly energyShield: number | null
    readonly mana: number | null
    readonly spirit: number | null
    readonly spiritReserved: number | null
    readonly spiritUnreserved: number | null
  }
  readonly attributes: {
    readonly str: number | null
    readonly dex: number | null
    readonly int: number | null
    readonly reqStr: number | null
    readonly reqDex: number | null
    readonly reqInt: number | null
    /** The most each one reaches with the points whose choice nobody told, while the other two still
     *  have what they are asked. */
    readonly most?: Readonly<Record<'str' | 'dex' | 'int', number | null>>
  }
  readonly resistances: {
    readonly fire: Poe2ResistanceStat
    readonly cold: Poe2ResistanceStat
    readonly lightning: Poe2ResistanceStat
    readonly chaos: Poe2ResistanceStat
  }
  readonly defences: {
    readonly totalEhp: number | null
    readonly armour: number | null
    readonly physicalDamageReduction: number | null
    readonly evasion: number | null
    readonly evadeChance: number | null
    readonly physMaxHit: number | null
    readonly fireMaxHit: number | null
    readonly coldMaxHit: number | null
    readonly lightningMaxHit: number | null
    readonly chaosMaxHit: number | null
  }
  readonly regeneration: {
    readonly life: number | null
    readonly energyShield: number | null
    readonly mana: number | null
  }
  readonly offence: {
    /** poe2: distinguishes player DPS from minion DPS (per minion, matching PoB's "Minion:" sidebar block). */
    readonly damageSource?: 'player' | 'minion'
    /** poe2: whose damage fullDps adds up; it can count skills other than the main one. */
    readonly fullDpsSource?: 'player' | 'minion' | 'mixed'
    readonly fullDps: number | null
    readonly combinedDps: number | null
    readonly totalDps: number | null
    readonly totalDotDps: number | null
    readonly fullDotDps: number | null
    readonly averageHit: number | null
    readonly speed: number | null
    readonly critChance: number | null
    readonly critMultiplier: number | null
    readonly hitChance: number | null
    readonly skills: readonly Poe2SkillDpsEntry[]
  } & DamageFacts
  /** What this stage has and PoB2 does not know, so no number counts it. */
  readonly unrecognised?: Poe2Unrecognised
}

export type Poe2EquippedSlot = {
  readonly id: number
  readonly name: string
  readonly base: string
  readonly rarity: string
}

export type Poe2LeafNodeCandidate = {
  readonly id: number
  readonly name: string
  readonly type: string
  readonly stats: readonly string[]
}

export type Poe2EngineMemorySnapshot = {
  readonly workingSetMB: number
  readonly peakWorkingSetMB: number | null
  readonly privateMB: number | null
  readonly nodeHeapUsedMB: number | null
  readonly luaMemKB: number | null
}

export type Poe2SecurityCounters = {
  readonly blockedExec: number
  readonly blockedNet: number
  readonly blockedRead: number
  readonly blockedRequire: number
  readonly blockedWrite: number
}

export type Poe2EngineInfo = {
  readonly luaVersion: string
  readonly jitVersion: string
  readonly jitArch: string
  readonly jitOS: string
  readonly pobVersion: string
  readonly devMode: boolean
  readonly luaMemKB: number
  readonly securityCounters: Poe2SecurityCounters
}

export type Poe2EnginePhaseSnapshot = {
  readonly stats: Poe2CalculatedStats
  readonly specs: readonly string[]
  readonly equipped: Readonly<Record<string, Poe2EquippedSlot>>
  readonly undoDepth: number
  readonly luaMemKB: number
}

export type Poe2PhaseSelection = {
  readonly spec?: number
  readonly itemSet?: number
  readonly weaponSet?: 1 | 2
  readonly skillSet?: number
  readonly configSet?: number
  readonly level?: number
  readonly mainSocketGroup?: number
}

export type Poe2NodeSwapParams = {
  readonly nodeId: number
  readonly action: 'alloc' | 'dealloc'
}

export type Poe2EngineErrorCode =
  | 'INVALID_XML'
  | 'TIMEOUT'
  | 'WORKER_CRASHED'
  | 'ENGINE_ERROR'
  | 'ENGINE_CLOSED'

export class Poe2EngineError extends Error {
  readonly code: Poe2EngineErrorCode

  constructor(code: Poe2EngineErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'Poe2EngineError'
    this.code = code
  }
}

export type Poe2EngineRequest =
  | { readonly id: number; readonly op: 'info' }
  | {
      readonly id: number
      readonly op: 'load'
      readonly xml: string
      readonly cleanBefore?: boolean
      readonly cleanAfter?: boolean
    }
  | { readonly id: number; readonly op: 'selectPhase'; readonly params: Poe2PhaseSelection }
  | { readonly id: number; readonly op: 'swapItem'; readonly params: Poe2ItemSwapParams }
  | { readonly id: number; readonly op: 'swapItems'; readonly params: Poe2PiecesToWear }
  | { readonly id: number; readonly op: 'fitAttributes'; readonly params: Poe2AttributeFit }
  | { readonly id: number; readonly op: 'swapNode'; readonly params: Poe2NodeSwapParams }
  | { readonly id: number; readonly op: 'modValues'; readonly params: Poe2ItemModValuesRequest }
  | {
      readonly id: number
      readonly op: 'supportValues'
      /** With `whole`, by what the support changes in the build and not in its own skill. */
      readonly params: { readonly group: number; readonly whole: boolean; readonly cursor: number }
    }
  | { readonly id: number; readonly op: 'swapSupport'; readonly params: Poe2SupportSwapParams }
  | { readonly id: number; readonly op: 'nodeValues'; readonly params: { readonly cursor: number } }
  | {
      readonly id: number
      readonly op: 'measureNodeSwaps'
      readonly params: {
        readonly swaps: readonly {
          readonly add: readonly number[]
          readonly remove: readonly number[]
        }[]
      }
    }
  | {
      readonly id: number
      readonly op: 'readPieces'
      readonly params: Poe2PieceView & { readonly pieces: readonly string[] }
    }
  | {
      readonly id: number
      readonly op: 'pieceFacts'
      readonly params: { readonly raw: string }
    }
  | {
      readonly id: number
      readonly op: 'pieceAffixes'
      readonly params: {
        readonly great: boolean
        readonly breachTree?: 'minion' | 'caster'
        readonly cursor: number
      }
    }
  | {
      readonly id: number
      readonly op: 'pieceWishes'
      readonly params: Poe2PieceWishesParams
    }
  | {
      readonly id: number
      readonly op: 'anointValues'
      readonly params: { readonly cursor: number }
    }
  | {
      readonly id: number
      readonly op: 'craftEffects'
      readonly params: {
        readonly plan: Poe2BuildPlan
        readonly rare: boolean
        readonly anoints: readonly string[]
        /** Only the runes of this slot. */
        readonly only?: string | undefined
        readonly cursor: number
      }
    }
  | {
      readonly id: number
      readonly op: 'measureAscendancies'
      readonly params: {
        readonly sets: readonly { readonly ascendancy: string; readonly nodes: readonly number[] }[]
      }
    }
  | {
      readonly id: number
      readonly op: 'measurePlans'
      /** With a skill's place, only that skill is measured. With `base`, each plan is also compared
       *  with that one. */
      readonly params: Poe2PieceView & {
        readonly plans: readonly Poe2BuildPlan[]
        readonly group?: number
        readonly base?: Poe2BuildPlan
      }
    }
  | {
      readonly id: number
      readonly op: 'planTexts'
      readonly params: { readonly plan: Poe2BuildPlan }
    }
  | {
      readonly id: number
      readonly op: 'nodeEffects'
      readonly params: { readonly plan: Poe2BuildPlan; readonly cursor: number }
    }
  | { readonly id: number; readonly op: 'undo' }
  // `params`: with these weapons, even when the main skill does not work with them.
  | { readonly id: number; readonly op: 'recalc'; readonly params?: { weaponSet: 1 | 2 } }
  | { readonly id: number; readonly op: 'leafNodes' }
  | { readonly id: number; readonly op: 'gemLevels' | 'ascendancies' }
  | { readonly id: number; readonly op: 'notCounted' }
  | { readonly id: number; readonly op: 'checkUp' | 'asks' }
  | {
      readonly id: number
      readonly op: 'assumptionValues'
      readonly params: { readonly cursor: number }
    }
  | {
      readonly id: number
      readonly op: 'flaskValues'
      readonly params: { readonly pieces: readonly string[]; readonly cursor: number }
    }
  | { readonly id: number; readonly op: 'gc' }
  /** The open build waits beside the next one loaded, until it is taken back as it was. */
  | { readonly id: number; readonly op: 'putAside' | 'takeBack' }
  | { readonly id: number; readonly op: 'sandboxCheck' }
  | { readonly id: number; readonly op: 'shutdown' }
  | { readonly id: number; readonly op: 'faultHang' | 'faultCrash' }

export type Poe2EngineInitMessage =
  | {
      readonly id: 0
      readonly ok: true
      readonly pid: number
      readonly initMs: number
      readonly mem: Poe2EngineMemorySnapshot
      readonly info: Poe2EngineInfo
      readonly dll: string
      readonly koffi: string
      readonly node: string
    }
  | { readonly id: 0; readonly ok: false; readonly error: string }

export type Poe2EngineResponseMessage<T = unknown> =
  | {
      readonly id: number
      readonly ok: true
      readonly ms: number
      readonly mem: Poe2EngineMemorySnapshot
      readonly data: T
    }
  | {
      readonly id: number
      readonly ok: false
      readonly error: string
    }

export type Poe2EngineWorkerMessage = Poe2EngineInitMessage | Poe2EngineResponseMessage
