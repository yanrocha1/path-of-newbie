import type { Poe2JudgedPlace, Poe2PieceFacts, Poe2PieceJudgement } from '../engine'
import { HERALD_OF_CHAYULA } from '../engine/herald-estimate'
import { attackIn, type DamageSkill } from '../engine/shown-numbers'
import { isShownChange, type SwapWorseId } from '../swap'
import type { PieceTriage } from '../upgrades'
import type { CopiedNeed, CopiedReason, CopiedResult } from './copied-item'

/** The numbers of the build as it is and with the item, by the engine's names. */
export type CopiedNumbers = {
  readonly before: Readonly<Record<string, number>>
  readonly after: Readonly<Record<string, number>>
  readonly minion: boolean
  readonly damageSkill?: DamageSkill
  /** Chaos damage does nothing to this build, so its resistance is not spoken of. */
  readonly chaosImmune: boolean
  /** The elemental resistances count what the game takes from them after the campaign. */
  readonly endPenalty: boolean
  /** Places with a piece the engine does not know: for the numbers they are empty. */
  readonly unknownPlaces?: readonly string[]
}

type NumberReason = Extract<CopiedReason, { is: 'number' }>

export const MOST_REASONS = 3

/** By PoB2's name, the ones people feel most first. */
const NUMBERS: readonly (readonly [name: string, what: SwapWorseId])[] = [
  ['FireResist', 'fire'],
  ['ColdResist', 'cold'],
  ['LightningResist', 'lightning'],
  ['EffectiveMovementSpeedMod', 'moveSpeed'],
  ['Spirit', 'spirit'],
  ['ChaosResist', 'chaos'],
  ['Life', 'life'],
  ['EnergyShield', 'shield'],
  ['Mana', 'mana'],
  ['MovementSpeedWhileUsingSkill', 'skillMoveSpeed'],
  ['AreaOfEffectMod', 'area'],
  ['DurationMod', 'duration'],
  ['ProjectileCount', 'projectiles'],
  ['PierceCount', 'pierce'],
  ['Cooldown', 'cooldown'],
  ['BlockChance', 'block'],
  ['SpellBlockChance', 'spellBlock'],
  ['LifeRegenRecovery', 'lifeRegen'],
  ['EnergyShieldRegenRecovery', 'shieldRegen'],
  ['ManaRegenRecovery', 'manaRegen'],
  ['EnergyShieldRecharge', 'shieldRecharge'],
  ['EnergyShieldRechargeDelay', 'shieldDelay'],
  ['MinionRevivalSpeed', 'revival'],
  ['PresenceRadius', 'presence'],
  ['StunThreshold', 'stun'],
  ['AilmentThreshold', 'ailment'],
  ['CharmLimit', 'charms']
]

/** Less of these is better, so the engine writes them below zero. */
const LESS_IS_BETTER: readonly SwapWorseId[] = ['cooldown', 'shieldDelay', 'revival']

/** What the engine calls no change: 1%, and nothing at all for Spirit. */
const slack = (what: SwapWorseId, was: number): number =>
  what === 'spirit' ? 1e-6 : Math.max(0.01 * Math.abs(was), 0.001)

const ATTACK = '=TotalDPS'
const EXPLOSION = '=HeraldExplosion'

/** The attack and the explosion that comes of it, each with its own name and number. */
function bothIn({ before, after, damageSkill }: CopiedNumbers) {
  const isIn = (numbers: CopiedNumbers['before']): boolean => numbers[EXPLOSION] !== undefined
  return isIn(before) || isIn(after)
    ? [
        {
          name: ATTACK,
          skill: attackIn(damageSkill),
          // Without a Herald the engine watches the hits alone there.
          was: isIn(before) ? null : (before.damage ?? null)
        },
        { name: EXPLOSION, skill: HERALD_OF_CHAYULA, was: before[EXPLOSION] ?? 0 }
      ]
    : null
}

function changed(numbers: CopiedNumbers): NumberReason[] {
  const { before, after, minion, damageSkill, chaosImmune } = numbers
  const damages = bothIn(numbers) ?? [
    { name: minion ? 'hits' : 'damage', skill: damageSkill, was: null }
  ]
  const main = [
    ...damages.map(({ name }) => [name, 'damage', minion] as const),
    ['toughness', 'effectiveLife', false] as const
  ]
  const own = NUMBERS.map(([name, what]) => [`=${name}`, what, false] as const)
  const ofMinion = NUMBERS.map(([name, what]) => [`=Minion.${name}`, what, true] as const)
  const found = [...main, ...own, ...(minion ? ofMinion : [])].flatMap(
    ([name, what, ofIt]): NumberReason[] => {
      const damage = damages.find((one) => one.name === name)
      const was = damage?.was ?? before[name]
      const is = after[name] ?? 0
      const written = LESS_IS_BETTER.includes(what) ? -1 : 1
      return was === undefined ||
        Math.abs(is - was) <= slack(what, was) ||
        (what === 'chaos' && chaosImmune)
        ? []
        : [
            {
              is: 'number',
              what,
              minion: ofIt,
              before: was * written,
              after: is * written,
              better: is > was,
              ...(damage?.skill !== undefined && { skill: damage.skill })
            }
          ]
    }
  )
  // Slower everywhere is said once.
  return found.some(({ what }) => what === 'moveSpeed')
    ? found.filter(({ what }) => what !== 'skillMoveSpeed')
    : found
}

/** What the whole build asks for, not the piece alone: the new one may be worn at once, and another
 *  piece or skill stops because the old one gave the attribute. */
const ATTRIBUTES = ['str', 'dex', 'int'] as const

function lacking(
  { lacks }: Poe2JudgedPlace['change'],
  needs: readonly CopiedNeed[]
): CopiedReason[] {
  return needs.flatMap((what) => {
    const missing = lacks?.[what] ?? 0
    return missing > 0 ? [{ is: 'lack' as const, what, missing: Math.ceil(missing) }] : []
  })
}

/** What the build is short of today and the item solves, or makes smaller, the most mended first: only
 *  one of them may fit. */
const mending = ({ mends }: Poe2JudgedPlace['change']): Extract<CopiedReason, { is: 'mend' }>[] =>
  (['spirit', ...ATTRIBUTES] as const)
    .flatMap((what) => {
      const found = mends?.[what]
      return found ? [{ is: 'mend' as const, what, missing: found.was, left: found.left }] : []
    })
    .toSorted((a, b) => a.left / a.missing - b.left / b.missing)

/** Skills that are not the main one lose things the numbers above do not show. */
const inOtherSkills = ({ worse }: Poe2JudgedPlace['change']): number =>
  worse.filter((name) => /^\d+\./.test(name)).length

const wantedLines = ({ wanted }: PieceTriage): CopiedReason[] =>
  wanted.map(({ mod }) => ({ is: 'mod', line: mod.line, tier: mod.tier }))

/** What is missing for the swap, and at most three things in all: what decides the answer comes first,
 *  and there is always room for one gain and one loss. */
export function reasonsFor(
  { answer, places: [best], withRunes }: Poe2PieceJudgement,
  facts: Pick<Poe2PieceFacts, 'level' | 'characterLevel'> | null,
  numbers: CopiedNumbers | null,
  sale: PieceTriage | null
): Pick<CopiedResult, 'needs' | 'reasons' | 'moreWorse'> {
  const measured = numbers ? changed(numbers) : []
  const all = measured.filter(isShownChange)
  const change = withRunes?.change ?? best?.change
  const mended = change ? mending(change) : []
  const gains: readonly CopiedReason[] = [
    ...mended,
    // The same Spirit is not said twice.
    ...all.filter(
      ({ better, what, minion }) =>
        better && (minion || what !== 'spirit' || !mended.some((one) => one.what === 'spirit'))
    )
  ]
  const needs: readonly CopiedReason[] = [
    ...(facts && facts.level > facts.characterLevel
      ? [{ is: 'level' as const, asks: facts.level, has: facts.characterLevel }]
      : []),
    ...(change ? lacking(change, ATTRIBUTES) : [])
  ]
  const room = Math.max(2, MOST_REASONS - needs.length)
  const losses: readonly CopiedReason[] = [
    ...(change ? lacking(change, ['spirit']) : []),
    ...all.filter(({ better }) => !better)
  ]
  const only = (reasons: readonly CopiedReason[]): ReturnType<typeof reasonsFor> => {
    const shown = reasons.slice(0, room)
    const untold = losses.filter((one) => !shown.includes(one)).length
    return { needs, reasons: shown, moreWorse: untold + (change ? inOtherSkills(change) : 0) }
  }
  switch (answer) {
    case 'better':
    case 'with-runes':
    case 'better-later':
      return only(gains)
    case 'trade-off': {
      const [gain, ...otherGains] = gains
      const [loss, ...otherLosses] = losses
      const told = only([
        ...(gain ? [gain] : []),
        ...(loss ? [loss] : []),
        ...otherLosses,
        ...otherGains
      ])
      // The answer says that something is lost, so a loss too small for its numbers still counts.
      const unseen = loss ? 0 : measured.filter((one) => !one.better).length
      return { ...told, moreWorse: told.moreWorse + unseen }
    }
    case 'not-better':
    case 'other-build':
      return sale &&
        (sale.answer === 'check-price' || sale.answer === 'maybe') &&
        sale.wanted.length
        ? { ...only(wantedLines(sale)), moreWorse: 0 }
        : only(losses)
    case 'cannot-tell':
      return only([...gains.slice(0, 1), ...losses])
    case 'same':
      return { needs, reasons: [], moreWorse: 0 }
  }
}
