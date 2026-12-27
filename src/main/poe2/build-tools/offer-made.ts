import { phaseAtLevel, phasesOf } from '../../../shared/poe2/build/phases'
import type { NewPath, NewPathRefusal } from '../paths/new-path'
import type { PathDesk } from '../paths/path-desk'
import type { ChosenBuild } from './choose-build'
import { measuredBeside } from './main-skill-said'
import type { MeasuredBuild } from './measure-build'
import { comparison } from './told-numbers'
import { ToolRefused } from './tool-refused'
import { alike, playedAt } from './try-option'

export type Offering = Pick<PathDesk, 'offer' | 'originalInUse'>
type Made = { readonly chosen: ChosenBuild; readonly xml: string; readonly name: string }
type Measure = (chosen: ChosenBuild, mainGroup?: number) => Promise<MeasuredBuild>
type Offered = { readonly id: string; readonly isApart: boolean }

const WHY_NOT: Readonly<Record<Exclude<NewPathRefusal, 'changes-earlier'>, string>> = {
  'no-build': 'The build in use changed meanwhile. Call offer_build again.',
  'no-name': 'Say in "name" a short name for it, in the language of the player.',
  unreadable: 'The app could not read this draft. Make it again.',
  'no-change': 'Its skills, items and points are those of the guide: there is nothing to offer.',
  'other-class': 'The build in use changed meanwhile. Call offer_build again.',
  'not-saved': 'The app could not write it on the disk now. Nothing was changed.'
}

const plain = (build: Pick<ChosenBuild, 'name' | 'build' | 'xml'>): ChosenBuild => ({
  ...build,
  of: 'build',
  made: [],
  notes: []
})

/** The two sides of a card, measured alike. */
async function sides(
  before: ChosenBuild | null,
  { chosen, name }: Made,
  measure: Measure
): Promise<Pick<NewPath, 'before' | 'after'>> {
  if (!before) {
    const measured = await measure(chosen)
    const option = { name, draft: '', chosen, measured }
    return { before: null, after: comparison(chosen, measured, [option]).now }
  }
  const was = await measure(before)
  const measured = await measuredBeside({ from: before, before: was }, chosen, (group) =>
    measure(chosen, group)
  )
  const { now, options } = comparison(before, was, [{ name, draft: '', chosen, measured }])
  return { before: now, after: options[0]! }
}

/** Offers a draft as a path of the build in use, against the original of the guide. Null for what is no
 *  path of it: another class, the person as they are, or no build in use. */
export async function pathOffer(
  offers: Offering,
  made: Made,
  measure: Measure
): Promise<Offered | null> {
  const { chosen, name, xml } = made
  const original = await offers.originalInUse()
  const isCopy = chosen.of === 'build' && chosen.made.length === 0
  if (
    !original ||
    isCopy ||
    chosen.of === 'person' ||
    original.build.character.className !== chosen.build.character.className
  ) {
    return null
  }
  // Where the draft began, before any change of the level.
  const { level } = (chosen.origin ?? chosen).build.character
  const isPlayedAt = chosen.saved !== undefined || original.build.character.level !== level
  const base = isPlayedAt ? playedAt(plain(original), level) : plain(original)
  const saysPenalty = chosen.made.some(({ kind }) => kind === 'penalty')
  const before = saysPenalty ? base : await alike(base, await measure(chosen), measure)
  const phases = phasesOf(original.build)
  const phase = chosen.saved ? phaseAtLevel(phases, level) : null
  const path = { name, xml, over: original, ...(await sides(before, made, measure)) }
  const since = phase && phase !== phases[0] ? phase.key : null
  let answer = await offers.offer({ ...path, since })
  if (!answer.ok && answer.reason === 'changes-earlier') {
    answer = await offers.offer({ ...path, since: null })
  }
  if (!answer.ok) {
    const { reason } = answer
    throw new ToolRefused(WHY_NOT[reason === 'changes-earlier' ? 'no-build' : reason])
  }
  return { id: answer.id, isApart: false }
}

/** Offers a build of its own, beside the others in My builds. */
export async function apartOffer(offers: Offering, made: Made, measure: Measure): Promise<Offered> {
  const { chosen, xml } = made
  const { origin } = chosen
  const name = made.name || chosen.name || chosen.build.character.className
  const answer = await offers.offer({
    name,
    xml,
    over: null,
    from: origin?.build ?? null,
    since: null,
    ...(await sides(origin ? { ...origin, made: [], notes: [] } : null, made, measure))
  })
  if (!answer.ok) {
    throw new ToolRefused(WHY_NOT[answer.reason === 'changes-earlier' ? 'no-build' : answer.reason])
  }
  return { id: answer.id, isApart: true }
}
