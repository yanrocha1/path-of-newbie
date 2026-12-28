import {
  gemsIn,
  savedSelection,
  wornItem,
  fileSlot,
  type Poe2Build,
  type Poe2BuildItem,
  type Poe2SkillGroup
} from '../../../shared/poe2/build'
import { officialBase } from '../../../shared/poe2/build/game-names'
import type { SwapPiece, SwapRequest, SwapSuggestion } from '../../../shared/poe2/swap'
import { parsePobItemText, sanitizePlainText } from '../build/pob-item-parser'
import { refused, same, type Refused, type SwapPlan, type SwapSources } from './swap-plan-parts'
import { planPoint } from './swap-plan-point'
import { engineGroup, type SwapEdit } from './swap-xml'

const MOST_SUPPORTS = 5

type Support = SwapSuggestion & { kind: 'support' }
/** It is written without asking the engine what else left. */
type SupportPlan = Omit<SwapPlan, 'edit'> & { readonly edit: () => SwapEdit }

function skillOf(
  build: Poe2Build,
  { skill, remove }: Support
): { group: Poe2SkillGroup; name: string; gem: string } | Refused {
  const { skillSetId } = savedSelection(build)
  const groups = build.sets.skills.find((set) => set.id === skillSetId)?.groups ?? []
  const found = gemsIn(build, skillSetId).flatMap((gem) => {
    const group = groups.find(({ index }) => index === gem.group)
    return group && (same(gem.name, skill) || same(gem.id, skill))
      ? [{ group, name: gem.name, gem: gem.id, enabled: gem.enabled }]
      : []
  })
  if (found.length === 0) {
    return refused('unknown-skill')
  }
  const on = found.filter(({ enabled }) => enabled)
  const holding = on.filter(
    ({ group }) => !remove || group.supportGems.some(({ name }) => same(name, remove))
  )
  const [first, second] = holding.length > 0 ? holding : on
  if (!first) {
    return refused('skill-off', skill)
  }
  return second && second.group !== first.group ? refused('which-skill', skill) : first
}

export function planSupport(
  { xml, build, supports }: Omit<SwapSources, 'tree'>,
  swap: Support
): SupportPlan | Refused {
  const added = swap.add ? supports.get(swap.add.toLowerCase()) : undefined
  if (swap.add && !added) {
    return refused('unknown-support')
  }
  const skill = skillOf(build, swap)
  if ('reason' in skill) {
    return skill
  }
  const { group } = skill
  const place = engineGroup(xml, group.index)
  if (place === null) {
    return refused('unknown-skill')
  }
  const { remove } = swap
  const at = remove ? group.gems.findIndex((gem) => gem.isSupport && same(gem.name, remove)) : -1
  const old = group.gems[at]
  if (remove && !old) {
    return refused('support-not-there', supports.get(remove.toLowerCase())?.name)
  }
  if (added && group.supportGems.some(({ name }) => same(name, added.name))) {
    return refused('already-there', added.name)
  }
  if (!old && group.supportGems.length >= MOST_SUPPORTS) {
    return refused('no-free-socket', skill.name)
  }
  const index = old ? at + 1 : group.gems.length + 1
  return {
    steps: [
      {
        op: 'support',
        params: { group: place, index, ...(added ? { gemId: added.gemId } : {}) }
      }
    ],
    edit: () => ({ kind: 'support', group: group.index, index, gem: added ?? null }),
    card: {
      kind: 'support',
      slot: null,
      skill: { name: skill.name, gem: skill.gem },
      out: old ? [{ name: old.name }] : [],
      in: added ? [{ name: added.name }] : [],
      // Path of Building's list has level 0 for every support, so none is known; a warning on every
      // card would only be noise.
      level: null,
      points: null
    },
    supports: [{ group: place, out: old?.name ?? null, in: added?.name ?? '' }],
    counts: { total: group.includeInFullDps, group: place }
  }
}

export const itemPiece = (item: Poe2BuildItem): SwapPiece => ({
  name: item.name,
  base: item.base,
  rarity: item.rarity
})

/** Letters the engine's own reader would change when a file is opened are changed here first, so the
 *  item measured and the item saved are the same. */
export function plainItemText(text: string): string {
  return sanitizePlainText(text)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\n\t -~]/g, '?')
    .trim()
}

function planItem(
  { build }: SwapSources,
  { slot }: SwapSuggestion & { kind: 'item' },
  itemText: string | null
): SwapPlan | Refused {
  const raw = plainItemText(itemText ?? '')
  if (!raw) {
    return refused('no-item-text')
  }
  const item = parsePobItemText('new', raw)
  if (item.rarity === 'UNKNOWN' || !officialBase(item.base)) {
    return refused('unreadable-item')
  }
  const selection = savedSelection(build)
  const worn = wornItem(build, selection, slot)
  const place = fileSlot(selection, slot)
  const slots = build.sets.items.find(({ id }) => id === selection.itemSetId)?.slots ?? {}
  return {
    steps: [{ op: 'item', params: { slot: place, raw } }],
    edit: (before, after) => {
      const now = after.equipped[place]
      return now && now.id !== before.equipped[place]?.id
        ? {
            kind: 'item',
            slot: place,
            raw,
            emptied: Object.keys(slots).filter(
              (name) => name !== place && before.equipped[name] && !after.equipped[name]
            )
          }
        : null
    },
    card: {
      kind: 'item',
      slot,
      skill: null,
      out: worn ? [itemPiece(worn)] : [],
      in: [{ ...itemPiece(item), lines: item.lines }],
      level: { asks: item.levelReq, has: build.character.level },
      points: null
    },
    counts: null
  }
}

/** Finds each name of a suggestion in the build and in the game, or says which one is wrong. */
export function planSwap(sources: SwapSources, request: SwapRequest): SwapPlan | Refused {
  const { suggestion } = request
  switch (suggestion.kind) {
    case 'support':
      return planSupport(sources, suggestion)
    case 'point':
      return planPoint(sources, suggestion, request.attribute)
    case 'item':
      return planItem(sources, suggestion, request.itemText)
  }
}

/** The pieces that left without being asked, as the shield beside a two-handed weapon. */
export function alsoLeaving(build: Poe2Build, edit: SwapEdit): readonly SwapPiece[] {
  if (edit.kind !== 'item') {
    return []
  }
  const slots = build.sets.items.find(({ id }) => id === savedSelection(build).itemSetId)?.slots
  return edit.emptied.flatMap((name) => {
    const item = slots?.[name]
    return item ? [itemPiece(item)] : []
  })
}
