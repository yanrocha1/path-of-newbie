// Invented builds in the game's real tree, and how they are read back from the game's file.
import { readFile } from 'node:fs/promises'
import type { Poe2Build } from '../../../shared/poe2/build'
import { phasesOf } from '../../../shared/poe2/build/phases'
import { savedSelection, type BuildSelection } from '../../../shared/poe2/build/build-view'
import { plannerBuild } from '../build/planner-build'
import { plannerGameDataReader, type PlannerGameData } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { getCompactTreeJsonPath, getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import type { AcceptedGains } from './accepted-gains'
import { plannedFile, type PlannedFile } from './planner-text'

export const NO_GAINS: AcceptedGains = { gem: () => undefined, points: {}, slots: new Set() }
export const WHEN = '2026-01-01T00:00:00.000Z'

export type Stage = {
  title: string
  points: readonly number[]
  first?: readonly number[]
  second?: readonly number[]
  str?: readonly number[]
  dex?: readonly number[]
  int?: readonly number[]
  /** Each skill and then its supports, by name. */
  skills?: readonly (readonly string[])[]
  helmet?: string
}

export const tree: Poe2CompactTree = JSON.parse(
  await readFile(getCompactTreeJsonPath('1_0'), 'utf8')
)
export const game: PlannerGameData = await plannerGameDataReader(
  getPobEngineResourcePaths().pobRoot
)()

export const fileOf = (build: Poe2Build, gains: AcceptedGains = NO_GAINS): PlannedFile | null =>
  plannedFile(build, game, gains, tree)

/** Points one beside the other in the game's real tree, from where the class or ascendancy begins. */
export function wayFrom(begins: string, count: number): number[] {
  const byId = new Map([...game.nodes.values()].map((node) => [node.id, node]))
  const start = [...game.starts].find(([, names]) => names.includes(begins))![0]
  const taken = new Set([start])
  const { ascendancy } = byId.get(start)!
  for (const from of taken) {
    for (const id of byId.get(from)!.links) {
      const node = byId.get(id)
      if (node?.ascendancy === ascendancy && !game.starts.has(id) && taken.size <= count) {
        taken.add(id)
      }
    }
  }
  return [...taken].slice(1)
}

export const gemNamed = (name: string) => {
  const gem = [...game.gems.values()].find((one) => one.name === name)
  if (!gem) {
    throw new Error(`the game has no ${name}`)
  }
  return gem
}

function gemXml(name: string): string {
  const { gameId, variantId, skillId } = gemNamed(name)
  return `<Gem nameSpec="${name}" gemId="${gameId}" variantId="${variantId}" skillId="${skillId}" level="12" quality="10" enabled="true"/>`
}

/** An invented build as Path of Building saves one. */
export function buildOf(
  who: { className: string; ascendancy: string; internal: string; classId: number },
  stages: readonly Stage[]
): Poe2Build {
  const list = (nodes: readonly number[] = []): string => nodes.join(',')
  const trees = stages.map(
    ({ title, points, first, second, str, dex, int }) =>
      `<Spec title="${title}" treeVersion="1_0" classInternalId="${who.classId}" ascendancyInternalId="${who.internal}" nodes="${list(points)}"><WeaponSet1 nodes="${list(first)}"/><WeaponSet2 nodes="${list(second)}"/><Overrides><AttributeOverride strNodes="${list(str)}" dexNodes="${list(dex)}" intNodes="${list(int)}"/></Overrides></Spec>`
  )
  const skills = stages.map(
    ({ title, skills: groups = [] }, at) =>
      `<SkillSet id="${at + 1}" title="${title}">${groups.map((names) => `<Skill enabled="true" mainActiveSkill="1">${names.map(gemXml).join('')}</Skill>`).join('')}</SkillSet>`
  )
  const sets = stages.map(
    ({ title, helmet }, at) =>
      `<ItemSet id="${at + 1}" title="${title}">${helmet ? '<Slot name="Helmet" itemId="1"/>' : ''}<Slot name="Ring 1" itemId="2"/></ItemSet>`
  )
  const last = stages.length
  return parsePob2Xml(
    `<PathOfBuilding2><Build level="90" targetVersion="0_1" className="${who.className}" ascendClassName="${who.ascendancy}" mainSocketGroup="1"/><Tree activeSpec="${last}">${trees.join('')}</Tree><Skills activeSkillSet="${last}">${skills.join('')}</Skills><Items activeItemSet="${last}"><Item id="1">
Rarity: UNIQUE
Abyssus
Goliath Greathelm
Implicits: 0
+25 to maximum Life
</Item><Item id="2">
Rarity: RARE
Invented Loop
Ruby Ring
Implicits: 0
+30 to maximum Life
</Item>${sets.join('')}</Items></PathOfBuilding2>`,
    { kind: 'file', importedAt: WHEN, fileName: 'Invented build.xml' }
  )
}

export const write = (build: Poe2Build, notes: Record<string, string> = {}): string =>
  fileOf(build)!.write(notes)

export function readBack(text: string): Poe2Build {
  const { xml, plan } = plannerBuild(text, game)
  return parsePob2Xml(xml, { kind: 'planner', importedAt: WHEN, fileName: 'back.build', plan })
}

const sorted = (nodes: readonly number[]): number[] => [...new Set(nodes)].toSorted((a, b) => a - b)

/** What a stage has, whatever file it is read from. */
function heldIn(build: Poe2Build, { treeIndex, skillSetId, itemSetId }: BuildSelection) {
  const tree = build.sets.trees.find(({ index }) => index === treeIndex)!
  const { str, dex, int } = tree.attributeOverrides
  return {
    points: sorted([...tree.nodes, ...tree.weaponSet1Nodes, ...tree.weaponSet2Nodes]),
    first: sorted(tree.weaponSet1Nodes),
    second: sorted(tree.weaponSet2Nodes),
    attributes: [str, dex, int].map(sorted),
    skills: build.sets.skills
      .find(({ id }) => id === skillSetId)!
      .groups.map(({ gems }) => gems.map(({ name }) => name)),
    helmet: build.sets.items.find(({ id }) => id === itemSetId)!.slots.Helmet?.name ?? null
  }
}

/** What the build has at the end of each stage: points and gems come little by little inside one. */
export const stagesIn = (build: Poe2Build, ends: readonly number[] = [100]) => {
  const phases = phasesOf(build)
  return ends.map((end) =>
    heldIn(
      build,
      phases.findLast(({ level }) => (level ?? 1) <= end)?.selection ?? savedSelection(build)
    )
  )
}

/** What each stage was made of here, told without the app's own readers of the build. */
export const made = ({
  points,
  first = [],
  second = [],
  str = [],
  dex = [],
  int = [],
  ...stage
}: Stage) => ({
  points: sorted([...points, ...first, ...second]),
  first: sorted(first),
  second: sorted(second),
  attributes: [str, dex, int].map(sorted),
  skills: stage.skills ?? [],
  helmet: stage.helmet ?? null
})

export const attributesOf = (nodes: readonly number[]): number[] => {
  const giving = new Set(
    [...game.nodes.values()].flatMap(({ id, isAttribute }) => (isAttribute ? [id] : []))
  )
  return nodes.filter((node) => giving.has(node))
}
