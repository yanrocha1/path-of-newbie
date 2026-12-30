import { plainName, type NumbersTable } from '../../../shared/poe2/build-tools'
import { winsAndLosses, type PathNumbers, type TableValues } from '../../../shared/poe2/paths'
import {
  gemsIn,
  saidLevel,
  savedSelection,
  treeIn,
  type Poe2Build,
  type Poe2BuildItem
} from '../../../shared/poe2/build'
import type { Poe2CalculatedStats } from '../../../shared/poe2/engine'
import {
  bothDamages,
  playedSkill,
  unknownDamageOf
} from '../../../shared/poe2/engine/shown-numbers'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { asData } from '../game-files/file-tools'
import { ascendancySaid } from '../../../shared/poe2/live/ascendancy-order'
import { onlyKnown } from '../live/own-numbers'
import { progressAt } from '../live/own-only-xml'
import { costsPoint } from '../swap/tree-way'
import type { ChosenBuild } from './choose-build'
import { isSameSkillSaid } from './main-skill-said'
import type { MeasuredBuild } from './measure-build'

const MOST_LETTERS = 14_000
const MOST_LINES_OF_AN_ITEM = 14

const whole = (value: number | null): number | null =>
  value === null || !Number.isFinite(value) ? null : Math.round(value)

/** Without what nobody told the app of the person. */
export const knownStats = (
  { of, build, isPenaltyUnknown }: Pick<ChosenBuild, 'of' | 'build' | 'isPenaltyUnknown'>,
  { stats, worn }: Pick<MeasuredBuild, 'stats' | 'worn'>
): Poe2CalculatedStats =>
  of === 'person'
    ? onlyKnown(
        stats,
        isPenaltyUnknown
          ? 'unknown'
          : // Until the end the rewards are not counted, and the Spirit is mostly of them.
            progressAt(build.character.level) === 'end'
            ? 'end'
            : 'start',
        worn.has('Weapon 1')
      )
    : stats

export function tableValues(stats: Poe2CalculatedStats): TableValues {
  const { resources, attributes, resistances, defences, offence } = stats
  const both = bothDamages(stats)
  const main = whole(
    both ? both.attack : offence.combinedDps || (offence.totalDps ?? offence.combinedDps)
  )
  // Path of Building writes zero when no skill counts, or when it cannot tell what one does: that is
  // not the damage, and beside a number it would look like a loss.
  return {
    total_dps: (offence.fullDps && both ? main : whole(offence.fullDps)) || null,
    main_skill_dps: main || null,
    explosion_dps: both && whole(both.explosion),
    life: whole(resources.life),
    energy_shield: whole(resources.energyShield),
    effective_life: whole(defences.totalEhp),
    mana: whole(resources.mana),
    spirit_left: whole(resources.spiritUnreserved),
    max_physical_hit: whole(defences.physMaxHit),
    max_fire_hit: whole(defences.fireMaxHit),
    max_cold_hit: whole(defences.coldMaxHit),
    max_lightning_hit: whole(defences.lightningMaxHit),
    max_chaos_hit: stats.chaosImmune ? null : whole(defences.chaosMaxHit),
    fire_resistance: whole(resistances.fire.value),
    cold_resistance: whole(resistances.cold.value),
    lightning_resistance: whole(resistances.lightning.value),
    chaos_resistance: stats.chaosImmune ? null : whole(resistances.chaos.value),
    strength: whole(attributes.str),
    dexterity: whole(attributes.dex),
    intelligence: whole(attributes.int)
  }
}

type Told = Pick<ChosenBuild, 'of' | 'name' | 'xml' | 'build' | 'isPenaltyUnknown'>

export type MeasuredOption = {
  readonly name: string
  readonly draft: string
  readonly chosen: ChosenBuild
  readonly measured: MeasuredBuild
}

const notCountedOf = ({ stats: { unrecognised } }: MeasuredBuild): readonly string[] => [
  ...(unrecognised?.pieces ?? []).map(({ place }) => place),
  ...(unrecognised?.gems ?? []).map(plainName)
]

/** One build with all that says how to read its numbers. */
export function pathNumbers(
  chosen: Omit<Told, 'name' | 'xml'>,
  measured: MeasuredBuild,
  { name, draft }: Pick<MeasuredOption, 'name' | 'draft'>
): PathNumbers {
  const stats = knownStats(chosen, measured)
  const values = tableValues(stats)
  const { damageSource = 'player', fullDpsSource } = stats.offence
  const totalFrom = values.total_dps === null ? null : (fullDpsSource ?? damageSource)
  return {
    of: chosen.of,
    name,
    draft,
    level: saidLevel(chosen.build),
    penalty: chosen.isPenaltyUnknown ? null : measured.penalty,
    skill: playedSkill(stats),
    damageFrom: damageSource,
    totalFrom,
    chaosImmune: measured.chaosImmune,
    ...(unknownDamageOf(stats) && { unknownDamage: unknownDamageOf(stats)! }),
    notCounted: notCountedOf(measured),
    values
  }
}

export const comparison = (
  from: Told,
  before: MeasuredBuild,
  options: readonly MeasuredOption[]
): NumbersTable => {
  const now = pathNumbers(from, before, { name: from.name, draft: '' })
  return {
    now,
    options: options.map((one) => {
      const then = pathNumbers(one.chosen, one.measured, one)
      // A skill that came along took the place of theirs: its damage says nothing of the one they use.
      return then.skill !== now.skill && isSameSkillSaid(from, one.chosen)
        ? { ...then, values: { ...then.values, main_skill_dps: null } }
        : then
    })
  }
}

/** Said by the rule, so that no AI calls better what only wins in one number. */
export function verdicts({ now, options }: NumbersTable): readonly string[] {
  const all = (ids: readonly string[]): string => ids.join(', ') || 'nothing'
  return options.map((one) => {
    const { better, worse, unknown } = winsAndLosses(now, one)
    const inWords =
      better.length === 0
        ? worse.length > 0
          ? 'Not better: it only loses'
          : 'Not better: nothing that matters changes'
        : worse.length === 0
          ? 'Better in what the engine measures'
          : 'It wins in some and loses in others, so it is not simply better'
    const isOther = one.skill !== now.skill
    return `${one.draft} against ${plainName(now.name) ? `"${plainName(now.name)}"` : 'now'}: wins in ${all(better)}; loses in ${all(worse)}. ${inWords}.${
      unknown.length > 0
        ? ` Not compared, as it is not informed for one of the two: ${unknown.join(', ')}.`
        : ''
    }${isOther ? ' The damage is of another main skill.' : ''}`
  })
}

/** What the character lacks to use what it has on, and what the engine does not know of it. */
export function shortOf(measured: MeasuredBuild): readonly string[] {
  const { attributes, resources } = measured.stats
  const lacks = (
    [
      ['Strength', attributes.reqStr, attributes.str],
      ['Dexterity', attributes.reqDex, attributes.dex],
      ['Intelligence', attributes.reqInt, attributes.int],
      ['Spirit', 0, resources.spiritUnreserved]
    ] as const
  ).flatMap(([name, needs, has]) =>
    has !== null && (needs ?? 0) > has ? [`${Math.ceil((needs ?? 0) - has)} ${name}`] : []
  )
  const unknown = notCountedOf(measured)
  return [
    ...(lacks.length > 0 ? [`It is short of ${lacks.join(', ')} for what it uses.`] : []),
    ...(attributes.most &&
    (['str', 'dex', 'int'] as const).some(
      (one) => (attributes.most?.[one] ?? 0) > (attributes[one] ?? 0)
    )
      ? [
          'The attributes are an estimate: nobody told what each "+5 to any attribute" passive was set to.'
        ]
      : []),
    ...(unknown.length > 0
      ? [`The engine does not know these, so no number counts them: ${unknown.join(', ')}.`]
      : [])
  ]
}

const itemLine = (place: string, { name, base, lines }: Poe2BuildItem): string => {
  const shown = lines.slice(0, MOST_LINES_OF_AN_ITEM).join('; ')
  return `${place}: ${[name, base].filter(Boolean).join(', ')}${shown ? ` (${shown})` : ''}`
}

function ascendancyLines(build: Poe2Build, tree: Poe2CompactTree): readonly string[] {
  const said = ascendancySaid({ build, tree, taken: null })
  return Object.entries(said).map(([label, all]) => `${label}: ${JSON.stringify(all)}`)
}

/** What is in the build, for the AI to know what it may change. Its words come from who wrote it. */
export function contentsOf(
  { build, of }: Pick<ChosenBuild, 'build' | 'of'>,
  tree: Poe2CompactTree | null
): string {
  const { character, sets } = build
  const selection = savedSelection(build)
  const spec = treeIn(build, selection.treeIndex)
  const items = sets.items.find(({ id }) => id === selection.itemSetId)
  const taken = (spec?.nodes ?? []).flatMap((id) => tree?.nodes[String(id)] ?? [])
  const named = (kinds: readonly string[]): string =>
    [...new Set(taken.filter(({ kind }) => kinds.includes(kind)).map(({ name }) => name))].join(
      ', '
    )
  const sockets = taken.filter(({ kind }) => kind === 'jewel').map(({ id }) => String(id))
  const lines = [
    `Class: ${character.className}${character.ascendancy === 'None' ? '' : `, ${character.ascendancy}`}`,
    // Before the items, whose many lines may be cut.
    `Keystones: ${named(['keystone']) || 'none'}`,
    `Notables: ${named(['notable']) || 'none'}`,
    `Passive points: ${taken.filter(costsPoint).length}`,
    // Their own points are taken already: what is left to take is in what is told of them.
    ...(tree && of !== 'person' ? ascendancyLines(build, tree) : []),
    ...gemsIn(build, selection.skillSetId).map(
      ({ name, level, quality, enabled, supports }) =>
        `Skill: ${name}, level ${level}, quality ${quality}${enabled ? '' : ', turned off'}; supports: ${supports.join(', ') || 'none'}`
    ),
    ...Object.entries(items?.slots ?? {}).map(([place, item]) => itemLine(place, item)),
    ...sockets.map((id) => {
      const jewel = items?.jewelSockets[id]
      return jewel ? itemLine(`Jewel ${id}`, jewel) : `Jewel ${id}: empty`
    })
  ]
  const shown: string[] = []
  let letters = 0
  for (const line of lines) {
    letters += line.length
    if (letters > MOST_LETTERS) {
      shown.push('[...]')
      break
    }
    shown.push(line)
  }
  return asData(shown)
}
