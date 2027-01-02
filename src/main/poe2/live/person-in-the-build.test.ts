import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { CAMPAIGN, NO_MARKS, type LevelingMarks } from '../../../shared/poe2/leveling'
import { leftAt, personRewards } from '../../../shared/poe2/leveling/person-rewards'
import { parsePob2Xml } from '../build/pob-parser'
import { plannerGameDataReader, type PlannerGameData } from '../build/planner-game-data'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { dressedAs } from './dress-engine'
import type { OwnForCopied } from './own-copied'
import { isGemToCome } from './own-gems-xml'
import { ownOfPlayed } from './own-of-played'
import { ownOnlyXml } from './own-only-xml'
import { pileOf } from './piece-piles'
import { loadPassivePoints, type PassivePoints } from './passive-points'
import { rewardsKnown } from './rewards-known'

/** What the engine is given for a person who follows an invented guide of level 79. */
const { pobRoot } = getPobEngineResourcePaths()
const WITCH = 54447
/** The rewards of the campaign in the tree: Spirit of the acts 1, 3 and 5, and the two with a choice. */
const SPIRIT = [46213, 14354, 55625]
const STRENGTH_OR_FIRE = 7855
const FIRE = 47471
const STRENGTH = 28411

let points: PassivePoints
let game: PlannerGameData
let taken: number[]
beforeAll(async () => {
  points = await loadPassivePoints(pobRoot)
  game = await plannerGameDataReader(pobRoot)()
  taken = [...points.byId.get(WITCH)!.near].slice(0, 1)
})

const gem = (id: string, level: number): string =>
  `<Gem gemId="Metadata/Items/Gems/SkillGem${id}" level="${level}" enabled="true"/>`
/** `marks`: the rewards the guide itself has in its tree. */
const guide = (marks: readonly number[] = [], chosen = ''): string => `<PathOfBuilding2>
<Build level="79" className="Witch" ascendClassName="None" mainSocketGroup="1"/>
<Tree activeSpec="1"><Spec title="end" treeVersion="1_0" classId="1" ascendClassId="0" nodes="${[WITCH, ...marks].join(',')}">${chosen}</Spec></Tree>
<Skills activeSkillSet="1"><SkillSet id="1">
<Skill enabled="true">${gem('Fireball', 18)}</Skill>
<Skill enabled="true">${gem('Blasphemy', 18)}</Skill>
<Skill enabled="true">${gem('NotOfTheGame', 18)}</Skill>
</SkillSet></Skills>
<Items activeItemSet="1"><ItemSet id="1"/></Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="Default"/></Config>
</PathOfBuilding2>`

const marked = (steps: Record<string, boolean>, options: Record<string, string> = {}) =>
  ({ ...NO_MARKS, steps, options }) as LevelingMarks
const person = (change: Partial<OwnForCopied> = {}): OwnForCopied => ({
  stage: { spec: 1, mainSocketGroup: 1 },
  level: 66,
  points: { taken, all: points },
  pieces: [],
  ...change
})
async function given(own: OwnForCopied, xml: string): Promise<string> {
  let loaded = ''
  const engine = { loadBuild: async (text: string) => void (loaded = text) }
  await dressedAs(own).open(engine as never, xml)
  return loaded
}
const nodesIn = (xml: string): readonly number[] =>
  parsePob2Xml(xml, { kind: 'code', importedAt: '' }).sets.trees[0]!.nodes
const variantsIn = (xml: string): readonly string[] => xml.match(/<VariantOverride[^>]*>/g) ?? []

describe('the bonuses of the campaign', () => {
  // Which act they are in is not known here: what is counted without being told has its own test.
  const read = { campaign: { act: null, actNow: null, area: 65 } as const, character: null }
  const known = { ...read, campaign: { ...read.campaign, rewards: ['a1-spirit', 'a3-spirit'] } }

  it('are in the tree of the person, read or marked, each one once', async () => {
    const rewards = personRewards(
      known,
      marked(
        { 'bonus/a5-spirit': true, 'bonus/a4-tat-fogo': true },
        { 'bonus/a4-tat-fogo': 'fire' }
      )
    )
    // The guide has two of them already, and chose the other one of the tattoo.
    const xml = guide(
      [SPIRIT[0]!, STRENGTH_OR_FIRE],
      `<Overrides><VariantOverride nodeId="${STRENGTH_OR_FIRE}" effectId="${STRENGTH}"/></Overrides>`
    )
    for (const own of [person({ rewards }), person({ rewards, points: null })]) {
      const loaded = await given(own, xml)
      const mine = nodesIn(loaded).filter((id) => id !== WITCH && !taken.includes(id))
      expect(mine.toSorted()).toEqual([...SPIRIT, STRENGTH_OR_FIRE].toSorted())
      expect(variantsIn(loaded)).toEqual([
        `<VariantOverride nodeId="${STRENGTH_OR_FIRE}" effectId="${FIRE}"/>`
      ])
    }
  })

  it('come from the game and from what they marked in the build they play', async () => {
    const state = { ...known, on: true, character: { level: 66 } }
    const asked: string[] = []
    const rewardsOf = rewardsKnown(
      () => state as never,
      async (build) => {
        asked.push(build)
        const mine = marked({ 'bonus/a5-spirit': true })
        const others = { other: marked({ 'bonus/a1-spirit': false }) }
        return { ...mine, whose: pileOf('one'), others }
      }
    )
    const desk = { own: () => null, state: () => state } as never
    const build = parsePob2Xml(guide(), { kind: 'code', importedAt: '' } as never)
    const who = { is: 'build', character: { id: 'one' } }
    const played = { who, kept: { id: 'theirs', current: true }, saved: { build, xml: guide() } }
    const own = await ownOfPlayed(desk, async () => [], undefined, rewardsOf)(played as never)
    expect(asked).toEqual(['theirs'])
    expect(nodesIn(await given(own!, guide())).toSorted()).toEqual([WITCH, ...SPIRIT].toSorted())
    // Another one in the same build has only what the game told of them.
    const another = { ...played, who: { ...who, character: { id: 'two' } } }
    const theirs = await ownOfPlayed(desk, async () => [], undefined, rewardsOf)(another as never)
    expect(nodesIn(await given(theirs!, guide()))).not.toContain(SPIRIT[2])
  })

  it('are not lent by the guide when nobody knows the person took them', async () => {
    const rewards = personRewards(known, marked({ 'bonus/a3-spirit': false }))
    const loaded = await given(person({ rewards, points: null }), guide([...SPIRIT, 7753]))
    expect(nodesIn(loaded)).toEqual([WITCH, SPIRIT[0]])
  })

  it('make another person for the engine', () => {
    const none = personRewards(read as never, null)
    const all = personRewards(known, null)
    const [a, b] = [dressedAs(person({ rewards: none })), dressedAs(person({ rewards: all }))]
    expect([a.key === b.key, a.base === b.base]).toEqual([false, false])
    const own = { level: 80, taken, className: 'witch', points, pieces: [] } as const
    const xmlOf = (rewards: typeof all) =>
      ownOnlyXml(guide(), { spec: 1 }, { ...own, rewards }, game, true).xml
    const rewardsIn = (xml: string) =>
      nodesIn(xml).filter((id) => CAMPAIGN.rewards.some(({ node }) => node === id))
    expect(rewardsIn(xmlOf(none))).toEqual([])
    expect(rewardsIn(xmlOf(all)).toSorted()).toEqual([SPIRIT[1], SPIRIT[0]])
  })

  it('that are the same for everybody count once their act is behind, each one once', async () => {
    const at = (act: 2 | 7, marks: LevelingMarks | null = null) =>
      personRewards(
        { campaign: { act, actNow: act, area: null, rewards: [] }, character: null },
        marks
      )
    const spiritIn = (rewards: ReturnType<typeof at>): readonly number[] =>
      rewards.has.map(({ node }) => node).filter((node) => SPIRIT.includes(node))
    expect(spiritIn(at(2))).toEqual([SPIRIT[0]])
    const end = at(7)
    expect([spiritIn(end), end.assumed]).toEqual([SPIRIT, true])
    // Only what has a choice, or comes after the campaign, is still not known.
    expect(end.left).toMatchObject({ spirit: 10, fire: 10, cold: 10, lightning: 10 })
    // The guide that already marks them gives none twice.
    const loaded = await given(person({ rewards: end, points: null }), guide([...SPIRIT, 7753]))
    const mine = nodesIn(loaded)
    expect(mine.filter((node) => SPIRIT.includes(node)).toSorted()).toEqual(SPIRIT.toSorted())
    expect(mine).not.toContain(7753)
    // The person's own no comes first.
    expect(spiritIn(at(7, marked({ 'bonus/a5-spirit': false })))).toEqual(SPIRIT.slice(0, 2))
  })

  it('count as what may still come while nobody knows of them, or of what was chosen', () => {
    expect(personRewards({ character: null }, null).left).toMatchObject({
      spirit: 110,
      fire: 20,
      cold: 20,
      lightning: 20,
      str: 5
    })
    const { has, left } = personRewards(
      { ...known, campaign: { ...known.campaign, absent: ['a3-fogo', 'fim-spirit'] } },
      marked({ 'bonus/a4-tat-fogo': true })
    )
    expect(has.map(({ node }) => node)).toEqual([SPIRIT[0], SPIRIT[1]])
    expect(left).toMatchObject({ spirit: 40, fire: 10, str: 5 })
  })

  it('count only the ones somebody of that level can have done', () => {
    const none = personRewards({ character: null }, null)
    const spiritAt = [5, 12, 38, 40, 56, 64, 65].map((level) => leftAt(none, level).spirit)
    expect(spiritAt).toEqual([0, 30, 60, 60, 100, 110, 110])
    expect(leftAt(none, null)).toEqual(none.left)
    expect(leftAt(none, 100)).toEqual(none.left)
  })

  it('name each choice as the tree of the game does', async () => {
    const tree = await readFile(path.join(pobRoot, 'src/TreeData/1_0/tree.lua'), 'utf8')
    const all = CAMPAIGN.rewards.flatMap(({ id, node, options }) =>
      options.map((one) => {
        const step = `bonus/${id}`
        const { has } = personRewards(
          { character: null },
          marked({ [step]: true }, { [step]: one.id })
        )
        const effect = has.find((taken) => taken.node === node)?.effectId
        const at = tree.indexOf(`\n\t\t[${node}]={`)
        const place = tree.slice(at, at + 2500)
        const lines = place.slice(place.indexOf(`effectId=${effect},`)).split('effectId=')[1]
        return [`${id}/${one.id}`, lines?.match(/\[1\]="(.*?)"/)?.[1]] as const
      })
    )
    expect(Object.fromEntries(all)).toEqual({
      'a2-charm/charges': '+1 Charm Slot',
      'a2-charm/duration': '30% increased Charm Effect Duration',
      'a3-veneno/stun': '25% increased Stun Threshold',
      'a3-veneno/ailments': '30% increased Elemental Ailment Threshold',
      'a3-veneno/mana': '25% increased Mana Regeneration Rate',
      'a4-frasco/life-flasks': '30% increased Life Recovery from Flasks',
      'a4-frasco/mana-flasks': '30% increased Mana Recovery from Flasks',
      'a4-licao/one-defence': '30% increased Armour, Evasion and Energy Shield',
      'a4-licao/mixed-defence': '+15% of Armour also applies to Elemental Damage',
      'a4-tat-raio/dexterity': '+5 to Dexterity',
      'a4-tat-raio/lightning': '+5% to Lightning Resistance',
      'a4-tat-frio/intelligence': '+5 to Intelligence',
      'a4-tat-frio/cold': '+5% to Cold Resistance',
      'a4-tat-fogo/strength': '+5 to Strength',
      'a4-tat-fogo/fire': '+5% to Fire Resistance'
    })
  })
})

describe('the gems of the guide', () => {
  const gemsIn = (xml: string) =>
    [...xml.matchAll(/SkillGem(\w+)" level="(\d+)" enabled="(\w+)"/g)].map(([, ...one]) =>
      one.join(' ')
    )

  it('are at the highest level the person can use today', async () => {
    // At 66 the sixteenth level of a gem is the last one; one the app does not know stays.
    expect(gemsIn(await given(person(), guide()))).toEqual([
      'Fireball 16 true',
      'Blasphemy 16 true',
      'NotOfTheGame 18 true'
    ])
    expect(gemsIn(await given(person({ level: 80 }), guide()))[1]).toBe('Blasphemy 18 true')
    expect(gemsIn(await given(person({ level: null }), guide()))[1]).toBe('Blasphemy 18 true')
  })

  it('ask for nothing before the person can use them, but for the main one', async () => {
    const young = await given(person({ level: 20 }), guide())
    expect(gemsIn(young)[1]).toBe('Blasphemy 8 false')
    const main = person({ level: 20, stage: { spec: 1, mainSocketGroup: 2 } })
    expect(gemsIn(await given(main, guide()))[1]).toBe('Blasphemy 8 true')
  })

  it('tell which one is still to come, so that what it asks is not of today', () => {
    expect(isGemToCome('Blasphemy', 20, game)).toBe(true)
    expect(isGemToCome('Blasphemy', 66, game)).toBe(false)
    expect(isGemToCome('An Unknown Gem', 1, game)).toBe(false)
  })

  it('open the build again only when the level lets one more level of a gem in', () => {
    const base = (level: number): string => dressedAs(person({ level })).base
    expect(base(94)).toBe(base(95))
    expect(base(65)).not.toBe(base(66))
  })
})
