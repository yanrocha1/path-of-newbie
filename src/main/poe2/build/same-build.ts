import type { Poe2Build, Poe2BuildItem, Poe2TreeSpec } from '../../../shared/poe2/build'
import type { MissingSwap } from '../../../shared/poe2/followed-build'
import { fingerprintXml } from '../engine/pob-engine-xml'
import type { KeptSwap } from '../swap/swap-history'

/** Names what a build file says, but for where Path of Building was being looked at. */
export function contentKey(xml: string): string {
  return fingerprintXml(xml.replace(/<TreeView\b[^>]*>/g, '').replace(/\sviewMode="[^"]*"/, ''))
}

const itemSaid = ({ name, base, rarity, quality, corrupted, lines }: Poe2BuildItem): string => {
  // A rare's name is only decoration, and a swap may keep another.
  const known = rarity === 'UNIQUE' || rarity === 'RELIC' ? name : ''
  return [known, base, rarity, quality ?? 0, corrupted, ...lines.toSorted()]
    .join('\n')
    .toLowerCase()
}

/** How each skill is used, which the engine counts and the build here does not keep. A support that
 *  a swap put in is written with less than Path of Building writes, so it is left out. */
export function skillUses(xml: string): string {
  const skills = (xml.match(/<Gem\b[^>]*>/g) ?? []).filter((gem) => !gem.includes('/SupportGem'))
  return JSON.stringify(
    skills.map((gem) =>
      (
        gem.match(
          /\s(?:variantId|statSetIndex|skillPart|skillStageCount|skillMineCount|skillMinion\w*)="[^"]*"/g
        ) ?? []
      ).toSorted()
    )
  )
}

function* pointsOf(spec: Poe2TreeSpec): Generator<[string, string]> {
  const lists = { all: spec.nodes, set1: spec.weaponSet1Nodes, set2: spec.weaponSet2Nodes }
  for (const [list, nodes] of Object.entries(lists)) {
    for (const node of nodes) {
      yield [`point ${spec.index} ${list} ${node}`, 'taken']
    }
  }
  for (const [attribute, nodes] of Object.entries(spec.attributeOverrides)) {
    for (const node of nodes) {
      yield [`attribute ${spec.index} ${node}`, attribute]
    }
  }
}

/** What a swap can change, piece by piece, by names that both a swap and Path of Building keep. */
function factsOf({ sets }: Poe2Build): ReadonlyMap<string, string> {
  const facts = new Map<string, string>()
  for (const { id, slots, jewelSockets } of sets.items) {
    for (const [place, item] of [...Object.entries(slots), ...Object.entries(jewelSockets)]) {
      facts.set(`item ${id} ${place}`, itemSaid(item))
    }
  }
  for (const { id, groups } of sets.skills) {
    const seen = new Map<string, number>()
    for (const { activeGems, supportGems } of groups) {
      const skill = activeGems[0]?.name ?? ''
      const count = (seen.get(skill) ?? 0) + 1
      seen.set(skill, count)
      for (const { name } of supportGems) {
        facts.set(`support ${id} ${skill}#${count} ${name}`, 'there')
      }
    }
  }
  for (const spec of sets.trees) {
    for (const [name, said] of pointsOf(spec)) {
      facts.set(name, said)
    }
  }
  return facts
}

/** Everything of the build but the pieces above and the numbers saved with it. */
function restOf({ character, sets, notes }: Poe2Build): string {
  return JSON.stringify([
    [character, notes.text],
    sets.items.map(({ id, title, weaponSet, runes }) => [
      [id, title, weaponSet],
      Object.entries(runes).toSorted()
    ]),
    sets.activeItemSetId,
    sets.skills.map(({ id, title, groups }) => [
      id,
      title,
      groups.map(({ gems, enabled, includeInFullDps, mainActiveSkill, slot }) => [
        gems.map((gem) => [gem.name, gem.level, gem.quality, gem.enabled, gem.count]),
        [enabled, includeInFullDps, mainActiveSkill, slot]
      ])
    ]),
    sets.activeSkillSetId,
    sets.trees.map(({ index, title, treeVersion, classId, ascendClassId }) => [
      [index, title],
      [treeVersion, classId, ascendClassId]
    ]),
    sets.activeTreeIndex,
    [sets.configs, sets.activeConfigSetId]
  ])
}

/** Whether both say the same, whoever wrote each file. */
export function isSameBuild(one: Poe2Build, other: Poe2Build): boolean {
  const [facts, others] = [factsOf(one), factsOf(other)]
  return (
    restOf(one) === restOf(other) &&
    facts.size === others.size &&
    [...facts].every(([name, said]) => others.get(name) === said)
  )
}

/** The accepted swaps, newest first as in `behind`, that are in `current` and not in `next`. One
 *  too old to be compared counts as missing: the person says. */
export function missingSwaps(
  behind: readonly KeptSwap[],
  current: Poe2Build,
  next: Poe2Build
): readonly MissingSwap[] {
  const [now, later] = [factsOf(current), factsOf(next)]
  return behind.flatMap(({ id, card, earlier }, at) => {
    const made = at === 0 ? current : behind[at - 1]?.earlier?.build
    const missing: MissingSwap = {
      id,
      out: card.out.map(({ name }) => name),
      in: card.in.map(({ name }) => name)
    }
    if (!earlier || !made) {
      return [missing]
    }
    const [before, after] = [factsOf(earlier.build), factsOf(made)]
    const isLost = [...new Set([...before.keys(), ...after.keys()])].some(
      (name) =>
        before.get(name) !== after.get(name) &&
        // A newer swap may have changed the same piece again.
        after.get(name) === now.get(name) &&
        later.get(name) !== now.get(name)
    )
    return isLost ? [missing] : []
  })
}

/** What a swap undone here had made of the build, by the names above. */
export type UndoneSwap = {
  readonly id: string
  readonly made: readonly (readonly [name: string, said: string | null])[]
}

export function isUndoneSwap(raw: unknown): raw is UndoneSwap {
  const { id, made }: Partial<Record<keyof UndoneSwap, unknown>> =
    raw && typeof raw === 'object' ? raw : {}
  return (
    typeof id === 'string' &&
    Array.isArray(made) &&
    made.every(
      (one) =>
        Array.isArray(one) &&
        typeof one[0] === 'string' &&
        (one[1] === null || typeof one[1] === 'string')
    )
  )
}

export function undoneSwap(id: string, before: Poe2Build, withIt: Poe2Build): UndoneSwap {
  const [old, made] = [factsOf(before), factsOf(withIt)]
  const names = [...new Set([...old.keys(), ...made.keys()])]
  return {
    id,
    made: names.flatMap((name) =>
      old.get(name) === made.get(name) ? [] : [[name, made.get(name) ?? null] as const]
    )
  }
}

/** Whether `next` has one of them again, and the build here does not. */
export function bringsBack(
  undone: readonly UndoneSwap[],
  current: Poe2Build,
  next: Poe2Build
): boolean {
  const [now, later] = [factsOf(current), factsOf(next)]
  const isIn = (facts: ReadonlyMap<string, string>, { made }: UndoneSwap): boolean =>
    made.length > 0 && made.every(([name, said]) => (facts.get(name) ?? null) === said)
  return undone.some((swap) => isIn(later, swap) && !isIn(now, swap))
}
