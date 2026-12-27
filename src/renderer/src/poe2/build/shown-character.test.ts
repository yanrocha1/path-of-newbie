// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { savedSelection } from '../../../../shared/poe2/build/build-view'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live'
import { PRETEND_BUILD } from '../playing/pretend-build.fixture-data'
import { useLive } from '../playing/live-character'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useBuild } from './current-build'
import { keptBuild } from './kept-build.test-support'
import { useKeptBuilds } from './kept-builds'
import { useShownCharacter } from './shown-character'

it('takes the level of the game, but never that of a character of another class', () => {
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  useBuild.setState({
    build: { ...PRETEND_BUILD, character: { ...PRETEND_BUILD.character, level: 14 } },
    selection: savedSelection(PRETEND_BUILD)
  })
  const levelWith = (elsewhere: boolean): number | null => {
    const game: Poe2LiveCharacter = {
      level: 62,
      taken: [],
      source: 'game-log',
      at: null,
      ...(elsewhere && { elsewhere })
    }
    useLive.setState({ game })
    return renderHook(useShownCharacter).result.current!.level
  }
  expect(levelWith(false)).toBe(62)
  expect(levelWith(true)).toBe(14)
})

it('has the name the person gave, else what the build is when it came by a code', () => {
  const importedAt = '2026-02-01T00:00:00.000Z'
  const build = { ...PRETEND_BUILD, source: { kind: 'code', importedAt } as const }
  usePoe2Preferences.setState({ character: 'build', language: 'pt' })
  useBuild.setState({ build, selection: savedSelection(build) })
  const name = (): string => renderHook(useShownCharacter).result.current!.name
  expect(name()).toBe('Lich · Essence Drain')
  const kept = keptBuild('a', { label: 'Minha bruxa' })
  const owner = { ...kept.owner, exact: [`witch|lich|at ${importedAt}`] }
  useKeptBuilds.setState({ kept: [{ ...kept, owner }] })
  expect(name()).toBe('Minha bruxa')
})
