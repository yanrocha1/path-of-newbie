import type { Poe2SkillGroup } from '../../../../shared/poe2/build'

export const approvedSkill = (
  index: number,
  name: string,
  supports: readonly string[]
): Poe2SkillGroup => {
  const gem = (of: string, isSupport: boolean) => ({
    name: of,
    level: isSupport ? 1 : 11,
    quality: 0,
    enabled: true,
    isSupport,
    count: 1,
    gemId: of,
    skillId: of,
    variantId: of
  })
  const activeGems = [gem(name, false)]
  const supportGems = supports.map((support) => gem(support, true))
  return {
    index,
    label: '',
    slot: null,
    enabled: true,
    includeInFullDps: index === 1,
    mainActiveSkill: 1,
    gems: [...activeGems, ...supportGems],
    activeGems,
    supportGems
  }
}
