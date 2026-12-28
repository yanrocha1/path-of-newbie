// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import type { Poe2Build, Poe2PlannerNote } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { headOfItem } from '../../../../shared/poe2/copied-item'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { NO_PIECES, type OwnPieces, type OwnSlot } from '../../../../shared/poe2/live'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import bigBuild from './big-planner-build.fixture-data.json'
import { chooseSets, useBuild } from './current-build'
import { useGoalItems } from './goal-items'
import { useOwnItems } from './own-items'
import type { ShownItem } from './shown-item'

const BUILD = bigBuild as unknown as Poe2Build
const BOW = 'Item Class: Bows\r\nRarity: '
const REST = '\r\n--------\r\nItem Level: 12'

const note = (about: string, text: string, from = 1, to = 100): Poe2PlannerNote => ({
  kind: 'item',
  about,
  from,
  to,
  text,
  trust: 'untrusted-third-party'
})

/** As main reads them from the texts the person's file keeps (own-pieces-file.test.ts). */
const kept = (texts: Partial<Record<OwnSlot, string>>): OwnPieces['worn'] =>
  Object.entries(texts).map(([slot, text]) => ({ slot: slot as OwnSlot, ...headOfItem(text) }))

function shownWith(
  worn: OwnPieces['worn'],
  notes: readonly Poe2PlannerNote[] = [],
  itemSetId = BUILD.sets.activeItemSetId
): { own: (slot: ItemSlot) => ShownItem; goal: (slot: ItemSlot) => ShownItem } {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  usePoe2Preferences.setState({ character: 'build', build: 'mine' })
  const { source } = BUILD
  const build = {
    ...BUILD,
    source: source.kind === 'planner' ? { ...source, plan: { ...source.plan, notes } } : source
  }
  useBuild.setState({ build, told: { key: 'mine' }, selection: savedSelection(build) } as never)
  chooseSets({
    ...savedSelection(build),
    itemSetId,
    skillSetId: itemSetId,
    treeIndex: Number(itemSetId)
  })
  useOwnPieces.setState({ pieces: { ...NO_PIECES, worn } })
  let read: ReturnType<typeof shownWith> | null = null
  const Reader = (): null => {
    read = { own: useOwnItems(1), goal: useGoalItems() }
    return null
  }
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<Reader />))
  act(() => root.unmount())
  return read!
}

afterEach(() => {
  vi.unstubAllGlobals()
  usePoe2Preferences.setState({ character: 'none', build: '' })
  useBuild.setState({ build: null, told: null, selection: null })
  useOwnPieces.setState({ pieces: NO_PIECES })
})

const COPIED = [
  ['magic', 'Magic\r\nHeavy Crude Bow of the Fox', 'base:Crude Bow'],
  ['rare', 'Rare\r\nInvented Song\r\nCrude Bow', 'base:Crude Bow'],
  ['rare not identified', 'Rare\r\nCrude Bow', 'base:Crude Bow'],
  ['unique', 'Unique\r\nWidowhail\r\nCrude Bow', 'unique:Widowhail'],
  ['unique not identified', 'Unique\r\nCrude Bow', 'base:Crude Bow'],
  ['normal', 'Normal\r\nCrude Bow', 'base:Crude Bow'],
  ['normal of quality', 'Normal\r\nSuperior Crude Bow', 'base:Crude Bow']
] as const

it.each(COPIED)('brings the picture of the %s piece the person kept', (_what, head, picture) => {
  const weapon = shownWith(kept({ 'Weapon 1': `${BOW}${head}${REST}` })).own('weapon')
  expect(weapon).toMatchObject({ image: null, picture })
})

it('finds the picture under the sentence the game puts before the name', () => {
  const text = `${BOW}Magic\r\nYou cannot use this item. Its stats will be ignored\r\n--------\r\nCrude Bow of the Fox${REST}`
  expect(shownWith(kept({ 'Weapon 1': text })).own('weapon').picture).toBe('base:Crude Bow')
})

it('uses the drawing the app has, and none for a base it does not know', () => {
  const [ring, helmet] = [
    'Item Class: Rings\nRarity: Magic\nSapphire Ring of the Fox\n--------\nx',
    'Item Class: Helmets\nRarity: Rare\nInvented Veil\nElmo Inventado\n--------\nx'
  ]
  const itemIn = shownWith(kept({ 'Ring 1': ring, Helmet: helmet })).own
  expect(itemIn('ring1').image).toBe('Sapphire_Ring')
  expect(itemIn('helmet')).toMatchObject({ name: 'Invented Veil', kind: 'helmet', image: null })
})

it('shows the flask the level of the stage allows where the author only wrote of one', () => {
  const notes = [note('Flask 1', 'Life recovery first'), note('Flask 2', 'Keep it fast')]
  const at = (stage: string) => {
    const itemIn = shownWith([], notes, stage).goal
    return [itemIn('lifeFlask').picture, itemIn('manaFlask').picture]
  }
  expect(at('1')).toEqual(['base:Lesser Life Flask', 'base:Lesser Mana Flask'])
  expect(at('2')).toEqual(['base:Colossal Life Flask', 'base:Colossal Mana Flask'])
  expect(at('3')).toEqual(['base:Ultimate Life Flask', 'base:Ultimate Mana Flask'])
  const flask = shownWith([], notes).goal('lifeFlask')
  // It is still a place the build leaves empty.
  expect(flask).toMatchObject({ name: null, noted: true, rarity: null })
  expect(shownWith([]).goal('lifeFlask').picture ?? null).toBeNull()
})

it('shows the base the author names, and never in the place of the piece of the person', () => {
  const notes = [
    note('Weapon 1', 'Shortbow with physical damage'),
    note('Amulet', 'Jade Amulet'),
    note('Helmet', 'Life and energy shield'),
    note('Belt', 'Rawhide Belt or Linen Belt')
  ]
  const itemIn = shownWith([], notes).goal
  expect(itemIn('weapon')).toMatchObject({ name: null, noted: true, picture: 'base:Shortbow' })
  expect(itemIn('amulet').picture).toBe('base:Jade Amulet')
  expect(itemIn('helmet').picture).toBeNull()
  expect(itemIn('belt').picture).toBeNull()
  const own = kept({ 'Weapon 1': `${BOW}Magic\r\nCrude Bow of the Fox${REST}` })
  const both = shownWith(own, notes)
  expect(both.own('weapon')).toMatchObject({ rarity: 'magic', picture: 'base:Crude Bow' })
  expect(both.goal('weapon')).toMatchObject({ name: null, picture: 'base:Shortbow' })
})

it('does not take a base of the beginning of a stage for the one of the stage', () => {
  const notes = [note('Weapon 1', 'Shortbow', 1, 10), note('Weapon 1', 'Attack speed', 11, 100)]
  expect(shownWith([], notes, '1').goal('weapon').picture).toBeNull()
})
