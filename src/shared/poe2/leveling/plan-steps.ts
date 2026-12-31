import { leadOf } from '../build/main-gem'
import { FAMILY } from '../live/level-news'
import { CAMPAIGN } from './campaign-table'
import type { ActGem, ActSkill } from './guide-acts'
import { bonusStep, type LevelingEdits, type LevelingMarks } from './leveling-saved'
import type { LevelingActId, LevelingFrom, LevelingSkill, LevelingStep } from './leveling-types'

export const slug = (text: string): string =>
  text
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')

/** The same id for the same thing, and another when it comes a second time. */
export function idMaker(): (wanted: string, act: LevelingActId) => string {
  const used = new Set<string>()
  return (wanted, act) => {
    let id = used.has(wanted) ? `${wanted}@${act}` : wanted
    while (used.has(id)) {
      id = `${id}+`
    }
    used.add(id)
    return id
  }
}

const KIND_ORDER = ['points', 'ascendancy', 'bonus', 'gem', 'support', 'flask', 'piece'] as const

export function campaignSteps(
  act: LevelingActId,
  {
    edits,
    marks
  }: { readonly edits: Pick<LevelingEdits, 'choices'>; readonly marks: LevelingMarks }
): readonly LevelingStep[] {
  const common = { act, state: 'later', from: 'campaign', why: null } as const
  const bonuses = CAMPAIGN.rewards
    .filter((one) => one.act === act)
    .map((one): LevelingStep => {
      const id = bonusStep(one.id)
      const advice = edits.choices[id]
      return {
        ...common,
        id,
        kind: 'bonus',
        level: one.level,
        title: one.title,
        gains: one.gains,
        choice:
          one.options.length === 0
            ? null
            : {
                options: one.options.map(({ id: option, gives }) => ({ id: option, gives })),
                advised: advice?.option ?? null,
                why: advice?.why ?? null,
                taken: marks.options[id] ?? null
              },
        spoiler: one.spoiler
      }
    })
  const ascensions = CAMPAIGN.ascensions
    .filter((one) => one.act === act)
    .map(({ upTo, level, title, spoiler }): LevelingStep => ({
      ...common,
      id: `ascendancy/${upTo}`,
      kind: 'ascendancy',
      level,
      title,
      upTo,
      spoiler
    }))
  const { from, to } = CAMPAIGN.acts[act - 1]!
  const flasks = CAMPAIGN.flasks
    // The first ones are there from the beginning.
    .filter(({ level }) => level > 1 && level >= from && (to === null || level < to))
    .map(({ level, name, life, mana }): LevelingStep => ({
      ...common,
      id: `flask/${slug(name)}`,
      kind: 'flask',
      level,
      name,
      life,
      mana
    }))
  return [...bonuses, ...ascensions, ...flasks]
}

type Written = {
  readonly steps: readonly LevelingStep[]
  readonly skills: readonly LevelingSkill[]
}

const firstLevel = (a: number | null, b: number | null): number | null =>
  a === null || b === null ? (a ?? b) : Math.min(a, b)

/** Each gem once, with what was said of it anywhere: the AI may write the same one twice. */
function onceEach<Gem extends ActGem>(
  gems: readonly Gem[],
  joined: (one: Gem, other: Gem) => Gem
): readonly Gem[] {
  const byName = new Map<string, Gem>()
  for (const gem of gems) {
    const had = byName.get(gem.gem)
    byName.set(gem.gem, had ? joined(had, gem) : gem)
  }
  return [...byName.values()]
}
const sameGem = <Gem extends ActGem>(one: Gem, other: Gem): Gem => ({
  ...other,
  ...one,
  level: firstLevel(one.level, other.level),
  instead: one.instead ?? other.instead,
  why: one.why ?? other.why
})
const skillsOnce = (skills: readonly ActSkill[]): readonly ActSkill[] =>
  onceEach(skills, (one, other) => ({
    ...sameGem(one, other),
    supports: [...one.supports, ...other.supports]
  })).map((skill) => ({ ...skill, supports: onceEach(skill.supports, sameGem) }))

/** The steps the skills of an act ask of who comes from the one before. */
export function gemSteps(
  act: LevelingActId,
  written: readonly ActSkill[],
  before: readonly ActSkill[],
  from: LevelingFrom,
  idFor: ReturnType<typeof idMaker>
): Written {
  const skills = skillsOnce(written)
  const steps: LevelingStep[] = []
  const begins = CAMPAIGN.acts[act - 1]!.from
  const common = ({ level, why, given, needs, spirit }: ActGem, waits = given) =>
    ({
      act,
      // The table does not say the level of the last trials.
      level: waits && isWithoutLevel(waits.upTo) ? null : (level ?? begins),
      state: 'later',
      from,
      why,
      ...(waits && { given: waits }),
      ...(needs && { needs }),
      ...(spirit && { spirit })
    }) as const
  const shown = skills.map((skill, at): LevelingSkill => {
    const had = before.find(({ gem }) => gem === skill.gem)
    let step: string | null = null
    if (!had) {
      step = idFor(`gem/${slug(skill.gem)}`, act)
      const { gem, instead } = skill
      steps.push({ ...common(skill), id: step, kind: 'gem', gem, instead })
    }
    const supports = skill.supports.map((support) => {
      if (had?.supports.some(({ gem }) => gem === support.gem)) {
        return { gem: support.gem, step: null }
      }
      const left = had?.supports.find(
        ({ gem }) =>
          FAMILY.get(support.gem)?.includes(gem) &&
          !skill.supports.some((other) => other.gem === gem)
      )
      const id = idFor(`support/${slug(skill.gem)}/${slug(support.gem)}`, act)
      steps.push({
        ...common(support, had ? undefined : skill.given),
        id,
        kind: 'support',
        gem: support.gem,
        skill: skill.gem,
        instead: support.instead ?? left?.gem ?? null,
        ...(support.damage !== undefined && { damage: support.damage })
      })
      return { gem: support.gem, step: id }
    })
    return { gem: skill.gem, step, main: at === 0 && leadOf(skill.gem) > 0, supports }
  })
  return { steps, skills: shown }
}

const isWithoutLevel = (upTo: number): boolean =>
  CAMPAIGN.ascensions.some((one) => one.upTo === upTo && one.level === null)

/** With no level to go by, what a trial gives comes right after it. */
const placeOf = (step: LevelingStep): number => {
  const kind = KIND_ORDER.indexOf(step.kind)
  const upTo = step.kind === 'ascendancy' ? step.upTo : 'given' in step ? step.given?.upTo : null
  return step.level === null && upTo
    ? KIND_ORDER.indexOf('ascendancy') + (upTo + kind / 10) / 10
    : kind
}

export const inOrder = (steps: readonly LevelingStep[]): readonly LevelingStep[] =>
  steps
    .map((step) => ({ step, kind: placeOf(step) }))
    .toSorted(
      (a, b) => (a.step.level ?? Infinity) - (b.step.level ?? Infinity) || a.kind - b.kind || 0
    )
    .map(({ step }) => step)
