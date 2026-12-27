// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import { NO_PIECES, type OwnPieces } from '../../../../shared/poe2/live'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import bigBuild from './big-planner-build.fixture-data.json'
import { useLive } from '../playing/live-character'
import { useBuild } from './current-build'
import { useUnsaid } from './unsaid'

const BUILD = bigBuild as unknown as Poe2Build
const PLACES = [
  'Weapon 1',
  'Helmet',
  'Body Armour',
  'Gloves',
  'Boots',
  'Belt',
  'Ring 1',
  'Ring 2'
] as const
const worn = (count: number): OwnPieces => ({
  ...NO_PIECES,
  worn: PLACES.slice(0, count).map((slot) => ({
    slot,
    name: 'Invented Piece',
    base: null,
    kind: 'ring',
    rarity: 'rare'
  }))
})

function unsaidWith(pieces: OwnPieces): ReturnType<typeof useUnsaid> {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  usePoe2Preferences.setState({ character: 'build', build: 'mine' })
  const selection = savedSelection(BUILD)
  useBuild.setState({ build: BUILD, told: { key: 'mine' }, selection } as never)
  useOwnPieces.setState({ pieces })
  let read: ReturnType<typeof useUnsaid> = null
  const Reader = (): null => {
    read = useUnsaid()
    return null
  }
  const root = createRoot(document.createElement('div'))
  act(() => root.render(<Reader />))
  act(() => root.unmount())
  return read
}

afterEach(() => {
  vi.unstubAllGlobals()
  usePoe2Preferences.setState({ character: 'none', build: '' })
  useBuild.setState({ build: null, told: null, selection: null })
  useOwnPieces.setState({ pieces: NO_PIECES })
  useLive.setState({ game: null })
})

it('stops asking for the pieces once most of them came, not only when all did', () => {
  expect(unsaidWith(NO_PIECES)?.pieces).toBe(true)
  expect(unsaidWith(worn(1))?.pieces).toBe(true)
  expect(unsaidWith(worn(7))?.pieces ?? false).toBe(false)
})

it('says nothing more once the level came too', () => {
  expect(unsaidWith(worn(7))).toEqual({ level: true, pieces: false })
  useLive.setState({
    game: { level: 41, taken: null, source: 'game-log', at: '2026-01-01T00:00:00Z' }
  })
  expect(unsaidWith(NO_PIECES)).toEqual({ level: false, pieces: true })
  expect(unsaidWith(worn(7))).toBeNull()
})
