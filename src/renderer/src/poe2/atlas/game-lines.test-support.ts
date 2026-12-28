import type { Poe2Build, Poe2KeptBuild } from '../../../../shared/poe2/build'
import { LIVE_OFF, type AtlasHeard, type LiveOption } from '../../../../shared/poe2/live'
import { useBuild } from '../build/current-build'
import { tellKept } from '../build/kept-builds'
import { useLive } from '../live/live-store'
import { atlasOwner } from './atlas-owner'
import { settleAtlas } from './atlas-store'

export const build = (fileName: string, className: string): Poe2Build => ({
  schemaVersion: 1,
  character: {
    className,
    ascendancy: 'None',
    level: 80,
    mainSocketGroup: 1,
    targetVersion: ''
  },
  source: { kind: 'file', importedAt: `2026-12-01 ${fileName}`, fileName },
  sets: {
    items: [],
    activeItemSetId: '1',
    skills: [],
    activeSkillSetId: '1',
    trees: [],
    activeTreeIndex: 1,
    configs: [],
    activeConfigSetId: '1'
  },
  savedFileStats: { kind: 'saved-in-file', calculatedNow: false, stats: {} },
  notes: { trust: 'untrusted-third-party', text: '' }
})
export const WITCH = build('A.xml', 'Witch')
export const MONK = build('B.xml', 'Monk')
const keptOf = (one: Poe2Build, current: boolean, characters: string[] = []): Poe2KeptBuild => ({
  id: one.character.className,
  current,
  name: '',
  label: '',
  origin: { kind: 'file', from: '' },
  className: one.character.className,
  ascendancy: null,
  level: 80,
  characters,
  refused: [],
  marked: null,
  usedAt: 0,
  broughtAt: '',
  owner: atlasOwner(one),
  stage: null,
  isPlanner: false,
  guide: '',
  parts: [],
  reach: null
})

export function show(
  current: Poe2Build,
  all: readonly Poe2Build[] = [current],
  said: Record<string, string[]> = {}
): void {
  tellKept(all.map((one) => keptOf(one, one === current, said[one.character.className])))
  useBuild.setState({ build: current, loaded: true })
  settleAtlas()
}

export const person = (id: string, className: LiveOption['className'] = 'witch'): LiveOption => ({
  id,
  className,
  level: 80,
  points: null
})
export const line = (
  point: number,
  at: number,
  who: string | null = 'ana',
  taken = true
): AtlasHeard => ({
  who,
  tree: 'main',
  point,
  taken,
  at: `2026/12/01 10:00:${String(at).padStart(2, '0')}`
})
export const say = (atlas: readonly AtlasHeard[], characters = [person('ana')]): void =>
  useLive.setState({ state: { ...LIVE_OFF, on: true, characters, atlas } })
