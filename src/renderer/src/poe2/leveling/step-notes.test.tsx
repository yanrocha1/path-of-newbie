// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { act } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  campaignNameIn,
  clueOf,
  LEVELING_ACTS,
  NO_EDITS,
  NO_MARKS
} from '../../../../shared/poe2/leveling'
import { campaignSteps } from '../../../../shared/poe2/leveling/plan-steps'
import { readPlaying } from '../../../../shared/poe2/windows/playing'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { StepHead } from './StepHead'
import { showPlaceOf, useShownPlaces } from './shown-places'
import { useLevelingWords } from './step-words'

vi.mock('../game-tip/use-game-words', () => ({
  useGameWords: () => ({ language: 'en', name: (_kind: string, name: string) => name })
}))

const STEPS = LEVELING_ACTS.flatMap((id) => campaignSteps(id, { edits: NO_EDITS, marks: NO_MARKS }))
const PLACED = STEPS.filter(({ kind }) => kind === 'bonus' || kind === 'ascendancy')

/** Each step, and what of it goes to the second screen. */
function All(): React.JSX.Element {
  const words = useLevelingWords()
  return (
    <>
      {STEPS.map((step) => (
        <section key={step.id} data-step={step.id}>
          <StepHead step={step} words={words} above="">
            {null}
          </StepHead>
          <pre>{JSON.stringify({ ...words.step(step), ...words.note(step) })}</pre>
        </section>
      ))}
    </>
  )
}

beforeEach(() => useShownPlaces.setState({ steps: new Set() }))
afterEach(cleanup)

// The whole markup: also what a screen reader says, and every hint.
const markupOf = (step: string): string =>
  document.querySelector(`[data-step="${step}"]`)!.outerHTML

it.each(['pt', 'en'] as const)('names no place with spoilers off, in %s', (language) => {
  usePoe2Preferences.setState({ language, spoilers: false })
  render(<All />)
  expect(PLACED.length).toBeGreaterThan(30)
  for (const { id } of STEPS) {
    expect([id, campaignNameIn(markupOf(id))]).toEqual([id, null])
  }
  expect(PLACED.filter(({ id }) => clueOf(id) === null)).toEqual([])
})

it('shows only the place that was asked for', () => {
  usePoe2Preferences.setState({ language: 'pt', spoilers: false })
  render(<All />)
  act(() => showPlaceOf('bonus/a3-spirit'))
  expect(markupOf('bonus/a3-spirit')).toContain('The Azak Bog · chefe Ignagduk, the Bog Witch')
  for (const { id } of PLACED.filter((one) => one.id !== 'bonus/a3-spirit')) {
    expect([id, campaignNameIn(markupOf(id))]).toEqual([id, null])
  }
})

it('lets nothing but the words of the step into another window', () => {
  const road = {
    id: 'bonus/x',
    eyebrow: 'a',
    name: 'b',
    note: 'c',
    spare: { id: 'points/maybe/1', line: 'e', did: 'f' },
    hides: true,
    did: 'd'
  }
  expect(readPlaying({ road: { ...road, spoiler: { area: 'Clearfell' } } })?.road).toEqual(road)
  const { id: _, ...unnamed } = road.spare
  expect(readPlaying({ road: { ...road, spare: unnamed } })?.road?.spare).toBeNull()
})
