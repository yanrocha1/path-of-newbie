import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import { HERALD_OF_CHAYULA } from '../../../shared/poe2/engine/herald-estimate'
import {
  isShownChange,
  SWAP_WORSE_IDS,
  type SwapWorse,
  type SwapWorseId
} from '../../../shared/poe2/swap'
import type { SendToEngine } from '../engine/pob-engine-readings'
import { normalizeTreeModel } from '../engine/pob-engine-plan-values'
import { asRec } from '../engine/pob-engine-upgrade-values'

/** Every number the engine watches for the build as it is now. */
export type SwapWatched = {
  readonly now: Readonly<Record<string, number>>
  /** The least each one may fall to before the engine calls it worse. */
  readonly floors: Readonly<Record<string, number>>
  /** Chaos damage does nothing to this build. */
  readonly chaosImmune: boolean
}

type Watch = {
  readonly what: SwapWorseId
  /** Belongs to the skill being measured, not to the whole character. */
  readonly own?: true
  /** The card already has a row for it, when it is the character's. */
  readonly shown?: true
  /** Less is better, so the engine writes it below zero. */
  readonly turned?: true
}

/** By PoB2's name. */
const WATCHED: Readonly<Record<string, Watch>> = {
  TotalDPS: { what: 'damage', own: true, shown: true },
  HeraldExplosion: { what: 'damage', own: true, shown: true },
  TotalEHP: { what: 'effectiveLife', shown: true },
  Life: { what: 'life', shown: true },
  EnergyShield: { what: 'shield', shown: true },
  FireResist: { what: 'fire', shown: true },
  ColdResist: { what: 'cold', shown: true },
  LightningResist: { what: 'lightning', shown: true },
  ChaosResist: { what: 'chaos', shown: true },
  EffectiveMovementSpeedMod: { what: 'moveSpeed' },
  MovementSpeedWhileUsingSkill: { what: 'skillMoveSpeed', own: true },
  AreaOfEffectMod: { what: 'area', own: true },
  DurationMod: { what: 'duration', own: true },
  Spirit: { what: 'spirit' },
  Mana: { what: 'mana' },
  LifeRegenRecovery: { what: 'lifeRegen' },
  EnergyShieldRegenRecovery: { what: 'shieldRegen' },
  ManaRegenRecovery: { what: 'manaRegen' },
  EnergyShieldRecharge: { what: 'shieldRecharge' },
  EnergyShieldRechargeDelay: { what: 'shieldDelay', turned: true },
  BlockChance: { what: 'block' },
  SpellBlockChance: { what: 'spellBlock' },
  ProjectileCount: { what: 'projectiles', own: true },
  PierceCount: { what: 'pierce', own: true },
  Cooldown: { what: 'cooldown', own: true, turned: true },
  MinionRevivalSpeed: { what: 'revival', turned: true },
  PresenceRadius: { what: 'presence' },
  StunThreshold: { what: 'stun' },
  AilmentThreshold: { what: 'ailment' },
  CharmLimit: { what: 'charms' }
}

/** Past the last passive, so the engine answers with the numbers alone. */
const NO_PASSIVES = Number.MAX_SAFE_INTEGER

export async function watchBuild(send: SendToEngine): Promise<SwapWatched> {
  const { values } = normalizeTreeModel(
    await send({ op: 'nodeEffects', params: { plan: UNCHANGED_PLAN, cursor: NO_PASSIVES } })
  )
  const { chaosImmune } = asRec(await send({ op: 'checkUp' }))
  return {
    now: values?.before ?? {},
    floors: values?.floors ?? {},
    chaosImmune: chaosImmune === true
  }
}

/** How much worse it got, beside what it was: it may be below zero, or better when smaller. */
const drop = ({ before, after }: SwapWorse): number =>
  Math.abs(before - after) / Math.max(Math.abs(before), 1e-9)

/** What fell below what the engine tolerates, each thing once. With `onlyOwn`, only what belongs to
 *  the skill: the rest of the character was already compared. */
export function worseNumbers(
  before: SwapWatched,
  after: SwapWatched,
  skill: string,
  onlyOwn = false
): readonly SwapWorse[] {
  const found = new Map<string, SwapWorse>()
  for (const [name, was] of Object.entries(before.now)) {
    // "=3.Minion.Life" is of the minion of the third skill.
    const [, group, minion, stat = ''] = /^=(?:(\d+)\.)?(Minion\.)?(\w+)$/.exec(name) ?? []
    const watch = Object.hasOwn(WATCHED, stat) ? WATCHED[stat] : undefined
    const is = after.now[name] ?? 0
    const isExplosion = stat === 'HeraldExplosion'
    if (
      !watch ||
      is >= (before.floors[name] ?? was) ||
      (onlyOwn ? group !== undefined || !(watch.own || minion) : watch.shown && !minion) ||
      (!onlyOwn && watch.what === 'damage' && group === undefined)
    ) {
      continue
    }
    const one: SwapWorse = {
      what: watch.what,
      minion: minion !== undefined,
      skill: isExplosion ? HERALD_OF_CHAYULA : onlyOwn || (watch.own && !minion) ? skill : null,
      // A resistance or a recovery below zero keeps its sign.
      before: watch.turned ? 0 - was : was,
      after: watch.turned ? 0 - is : is
    }
    const key = `${isExplosion ? stat : one.what}|${one.minion}`
    const other = found.get(key)
    // Several minions share a name here: the one that loses most speaks for them.
    if (isShownChange(one) && (!other || drop(one) > drop(other))) {
      found.set(key, one)
    }
  }
  const [wasFree = 0, isFree = 0] = [before.now['+spirit'], after.now['+spirit']]
  if (!onlyOwn && !found.has('spirit|false') && Math.round(isFree) < Math.round(wasFree)) {
    found.set('freeSpirit|false', {
      what: 'freeSpirit',
      minion: false,
      skill: null,
      before: wasFree,
      after: isFree
    })
  }
  // Slower everywhere is said once; with the skill, only when the skill itself slows more.
  const [speed, withSkill] = [found.get('moveSpeed|false'), found.get('skillMoveSpeed|false')]
  if (speed && withSkill && drop(withSkill) <= drop(speed) + 0.01) {
    found.delete('skillMoveSpeed|false')
  }
  return inOrder([...found.values()])
}

export const inOrder = (list: readonly SwapWorse[]): readonly SwapWorse[] =>
  list.toSorted((a, b) => SWAP_WORSE_IDS.indexOf(a.what) - SWAP_WORSE_IDS.indexOf(b.what))
