// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { PartReach, Poe2Build, Poe2BuildPart } from '../../../../shared/poe2/build'
import bigBuild from '../build/big-planner-build.fixture-data.json'
import { useBuild } from '../build/current-build'
import { textsIn } from '../i18n/texts'
import { useLive } from '../playing/live-character'
import { updatePreferences } from '../preferences/preferences-store'
import { EndOfParts, PhaseComing } from './PhaseNotices'

const moreParts = vi.hoisted(() => vi.fn())
vi.mock('../bring/bring-parts', () => ({ moreParts }))
vi.mock('./ahead-store', () => ({ useAhead: () => ({ ahead: null, where: null }) }))
vi.mock('../game-tip/use-game-words', () => ({
  useGameWords: () => ({
    name: (_kind: string, name: string) => name,
    lines: (all: string[]) => all
  })
}))

const BIG = bigBuild as unknown as Poe2Build
const { t } = textsIn('pt')
const part = (id: string, level: number): Poe2BuildPart => ({
  id,
  name: id,
  level,
  by: 'name',
  points: 40,
  used: true
})
function show(parts: readonly Poe2BuildPart[], reach: PartReach | null, moment = 'one'): void {
  const source = { ...BIG.source, importedAt: moment, parts, reach } as Poe2Build['source']
  act(() => useBuild.setState({ build: { ...BIG, source } }))
}
const level = (now: number): void =>
  act(() =>
    useLive.setState({ game: { level: now, taken: null, source: 'game-log', at: '2026-01-01' } })
  )
const mount = () =>
  render(
    <>
      <EndOfParts />
      <PhaseComing />
    </>
  )

beforeEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  updatePreferences({ language: 'pt', character: 'build' })
  useLive.setState({ game: null, byHand: {} })
})

it('warns once near the end of what the person has, also after the app closes', () => {
  show([part('a', 1)], { level: 20, isSure: true })
  const { unmount } = mount()
  level(17)
  expect(screen.queryByRole('heading')).toBeNull()
  level(18)
  expect(screen.getByRole('heading', { name: t('partsEndNear', { n: 20 }) })).toBeTruthy()
  act(() => screen.getByRole('button', { name: t('partsNotNow') }).click())
  level(19)
  expect(screen.queryByRole('heading')).toBeNull()
  unmount()
  mount()
  expect(screen.queryByRole('heading')).toBeNull()
  // Another build has its own end, and going back to the first does not say it again.
  show([part('b', 1)], { level: 21, isSure: false }, 'two')
  act(() => screen.getByRole('button', { name: t('partsRest') }).click())
  expect(moreParts).toHaveBeenCalledOnce()
  show([part('a', 1)], { level: 20, isSure: true })
  expect(screen.queryByRole('heading')).toBeNull()
})

it('tells what a phase changes before it begins and when it does, each once', () => {
  const at = Number(/\d+/.exec(BIG.sets.trees[1]!.title)?.[0])
  show([part('a', 1), part('Invented phase', at)], null)
  mount()
  level(at - 3)
  expect(screen.queryByRole('heading')).toBeNull()
  level(at - 2)
  expect(screen.getByRole('heading', { name: t('partsComing', { n: at }) })).toBeTruthy()
  expect(screen.getByText('Invented phase')).toBeTruthy()
  // The tree marks them only once they are due.
  expect(screen.queryByText(t('partsBackWhere'))).toBeNull()
  act(() => screen.getByRole('button', { name: t('partsGotIt') }).click())
  level(at - 1)
  expect(screen.queryByRole('heading')).toBeNull()
  // Now is when the points are given back.
  level(at)
  expect(screen.getByRole('heading', { name: t('partsBegan') })).toBeTruthy()
  expect(screen.queryByText(/para devolver/) !== null).toBe(
    screen.queryByText(t('partsBackWhere')) !== null
  )
  expect(screen.getByText('Invented phase')).toBeTruthy()
  act(() => screen.getByRole('button', { name: t('partsGotIt') }).click())
  level(at + 1)
  expect(screen.queryByRole('heading')).toBeNull()
})

it('says nothing of a build that goes to the end, nor while nobody told a level', () => {
  show([part('a', 1)], { level: 20, isSure: true })
  mount()
  expect(screen.queryByRole('heading')).toBeNull()
  show([part('a', 1)], null)
  level(99)
  expect(screen.queryByRole('heading')).toBeNull()
})
