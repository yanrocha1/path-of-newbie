import { parsePob2Xml } from '../build/pob-parser'

type PretendStage = {
  readonly title: string
  readonly nodes: readonly number[]
  /** Skill first, then its supports. */
  readonly gems: readonly (readonly string[])[]
  readonly pieces?: Readonly<Record<string, string>>
}

/** An invented guide, one tree, one set of gems and one of pieces for each stage. */
export function pretendGuide(stages: readonly PretendStage[], level = 92) {
  const gem = (name: string, isSupport: boolean): string =>
    `<Gem nameSpec="${name}" skillId="${isSupport ? 'Support' : ''}${name.replaceAll(' ', '')}Player" gemId="Metadata/Items/Gems/${isSupport ? 'Support' : 'Skill'}Gem${name.replaceAll(' ', '')}" level="1" quality="0" enabled="true" count="1"/>`
  const all = stages.map((stage, at) => ({ ...stage, id: at + 1 }))
  const items: string[] = []
  const itemSets = all.map(({ id, title, pieces = {} }) => {
    const slots = Object.entries(pieces).map(([slot, text]) => {
      items.push(`<Item id="${items.length + 1}">\n${text}\n</Item>`)
      return `<Slot name="${slot}" itemId="${items.length}"/>`
    })
    return `<ItemSet id="${id}" title="${title}">${slots.join('')}</ItemSet>`
  })
  const last = all.length
  const xml = [
    `<PathOfBuilding2><Build level="${level}" className="Witch" ascendClassName="None" mainSocketGroup="1" targetVersion="0_1"/>`,
    `<Tree activeSpec="${last}">`,
    ...all.map(
      ({ title, nodes }) =>
        `<Spec title="${title}" treeVersion="1_0" classId="1" ascendClassId="0" nodes="${nodes.join(',')}"/>`
    ),
    `</Tree><Skills activeSkillSet="${last}">`,
    ...all.map(
      ({ id, title, gems }) =>
        `<SkillSet id="${id}" title="${title}">${gems
          .map(
            ([skill = '', ...supports]) =>
              `<Skill enabled="true" mainActiveSkill="1">${gem(skill, false)}${supports.map((one) => gem(one, true)).join('')}</Skill>`
          )
          .join('')}</SkillSet>`
    ),
    `</Skills><Items activeItemSet="${last}">`,
    ...items,
    ...itemSets,
    '</Items><Notes></Notes></PathOfBuilding2>'
  ].join('\n')
  return { xml, build: parsePob2Xml(xml, { kind: 'code', importedAt: '2026-12-25T00:00:00.000Z' }) }
}
