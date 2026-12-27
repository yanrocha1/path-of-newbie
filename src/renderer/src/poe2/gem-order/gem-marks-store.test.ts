// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { useLive as useLog } from '../live/live-store'
import { useLive } from '../playing/live-character'
import {
  EXAMPLE_OWNER,
  forgetGemMarks,
  placedIn,
  toggleGemMark,
  useGemMarks,
  whoPlays
} from './gem-marks-store'

const plays = (id: string, elsewhere = false): void => {
  useLive.setState({
    game: {
      level: 20,
      taken: null,
      source: 'game-log',
      at: null,
      ...(elsewhere && { elsewhere: true as const })
    }
  })
  useLog.setState({ state: { characters: [{ id }] } } as never)
}
const placed = (build: string): readonly string[] => [
  ...placedIn(useGemMarks.getState().marks, build, whoPlays())
]
beforeEach(forgetGemMarks)

it('gives the marks to who plays the build, not to a character that plays another', () => {
  plays('other', true)
  toggleGemMark('one', 'a')
  plays('mine')
  expect(placed('one')).toEqual(['a'])
})

it('keeps the marks of the example whoever plays', () => {
  plays('x')
  toggleGemMark(EXAMPLE_OWNER, 'a')
  plays('y')
  toggleGemMark(EXAMPLE_OWNER, 'b')
  expect([...placedIn(useGemMarks.getState().marks, EXAMPLE_OWNER, null)]).toEqual(['a', 'b'])
})
