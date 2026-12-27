// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PlayingView } from '../../../../shared/poe2/windows/playing'
import { textsIn } from '../i18n/texts'
import { PlayingPanel } from './PlayingPanel'

const view = {
  who: 'lich',
  example: false,
  stage: null,
  following: true,
  tree: null,
  numbersAre: 'mine',
  pieces: [],
  numbers: []
} as unknown as PlayingView
const levelNews = {
  of: 'x',
  level: 22,
  title: 'LEVEL',
  lines: [],
  more: 0
} as never as PlayingView['levelNews']
const ahead = { what: 'int', line: 'AHEAD', why: null, where: null } as const
const DEATH = { line: <p>DEATH</p>, answer: null }

beforeEach(() =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    }
  )
)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('tells one thing at a time: a death, then a new level, then what comes next', () => {
  const told = (more: Partial<PlayingView>, fallen: typeof DEATH | null): string[] => {
    const { container, unmount } = render(
      <PlayingPanel
        view={{ ...view, ...more }}
        texts={textsIn('pt')}
        act={() => {}}
        tree={undefined}
        art={null}
        copied={null}
        fallen={fallen}
      />
    )
    const found = ['DEATH', 'LEVEL', 'AHEAD'].filter((one) => container.textContent?.includes(one))
    act(unmount)
    return found
  }
  expect(told({ levelNews, ahead }, DEATH)).toEqual(['DEATH'])
  expect(told({ levelNews, ahead }, null)).toEqual(['LEVEL'])
  expect(told({ ahead }, null)).toEqual(['AHEAD'])
})
