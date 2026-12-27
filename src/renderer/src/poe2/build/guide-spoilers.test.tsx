// @vitest-environment happy-dom
import { cleanup, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Poe2Build, Poe2PlannerNote } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { campaignNameIn, withoutCampaignNames } from '../../../../shared/poe2/leveling'
import bigBuild from './big-planner-build.fixture-data.json'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useAuthorNotes, useLooseNotes, usePlannerPlan } from './author-notes'
import { useBuild } from './current-build'
import { PhaseStrip } from './PhaseStrip'
import { SetPicker } from './SetPicker'

vi.mock('../tree/use-tree-data', () => ({ useTreeData: () => null }))
vi.mock('../game-tip/use-game-words', () => ({
  useGameWords: () => ({ language: 'en', name: (_kind: string, name: string) => name })
}))

const noted = (kind: Poe2PlannerNote['kind'], about: string, text: string): Poe2PlannerNote => ({
  kind,
  about,
  text,
  from: 1,
  to: 100,
  trust: 'untrusted-third-party'
})

beforeEach(() => {
  const base = bigBuild as unknown as Poe2Build
  const plan = {
    notes: [
      noted('item', 'Helmet', 'Swap it after Count Geonor in ogham manor'),
      noted('gem', 'Spark', 'Kill the Queen of Filth first')
    ]
  }
  const build = {
    ...base,
    source: { ...base.source, kind: 'planner', plan },
    sets: {
      ...base.sets,
      trees: base.sets.trees.map((tree, at) => ({ ...tree, title: `Geonor ${at}` }))
    }
  } as unknown as Poe2Build
  useBuild.setState({ build, selection: savedSelection(build) })
  usePoe2Preferences.setState({ character: 'build', language: 'pt', spoilers: false })
})
afterEach(cleanup)

const SETS = [
  { id: '1', title: 'After Doryani' },
  { id: '2', title: 'Final' }
]

const told = (): string => {
  const { result } = renderHook(() => [
    useAuthorNotes()('item', 'Helmet'),
    useLooseNotes([]),
    usePlannerPlan()
  ])
  return `${JSON.stringify(result.current)}${
    render(
      <>
        <PhaseStrip detailed />
        <SetPicker label="Gems" value="1" sets={SETS} onChange={() => {}} />
      </>
    ).container.outerHTML
  }`
}

it('hides the names of the campaign in what the author wrote, until spoilers are on', () => {
  const hidden = told()
  expect(hidden).toContain('Swap it after [spoiler] in [spoiler]')
  expect(campaignNameIn(hidden)).toBeNull()
  cleanup()
  usePoe2Preferences.setState({ spoilers: true })
  const all = told()
  expect(all).toContain('Swap it after Count Geonor in ogham manor')
  expect(all).toContain('title="Geonor 0"')
})

it('leaves the names of pieces and gems, and common words, as they are', () => {
  const plain = "Keth Raiment, Doryani's Prototype and Zarokh's Refrain; pega una bota"
  expect(withoutCampaignNames(plain)).toBe(plain)
  expect(withoutCampaignNames('Doryani’s Prototype, de Doryani; O GEONOR')).toBe(
    "Doryani's Prototype, de [spoiler]; O [spoiler]"
  )
})
