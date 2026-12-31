import { expect, it } from 'vitest'
import { marksIn, NO_MARKS, type LevelingMarks } from '../../../shared/poe2/leveling'
import { marksFileIn, marksOfPerson, withMarksOf, type MarksFile } from './marks-by-person'

const marks = (...steps: string[]): LevelingMarks => ({
  ...NO_MARKS,
  steps: Object.fromEntries(steps.map((step) => [step, true]))
})
const OLD = { level: 67, absent: [] }
/** A new one whose log is all there: the game says they took none. */
const NEW = { level: 12, absent: ['a1-frio', 'a3-spirit', 'a5-spirit'] }
const ANY = { level: null }
const add =
  (step: string) =>
  (one: LevelingMarks): LevelingMarks => ({ ...one, steps: { ...one.steps, [step]: true } })
/** As the disk gives it back. */
const kept = (file: MarksFile): MarksFile => marksFileIn(JSON.parse(JSON.stringify(file)))!

it('keeps what each character marked apart, and nobody has what another one took', () => {
  const first = kept(withMarksOf(null, 'old', OLD, add('bonus/a5-spirit')))
  expect(marksOfPerson(first, 'new', NEW)).toBeNull()
  const both = kept(withMarksOf(first, 'new', NEW, add('bonus/a1-frio')))
  expect(marksOfPerson(both, 'new', NEW)).toEqual(marks('bonus/a1-frio'))
  expect(marksOfPerson(both, 'old', OLD)).toEqual(marks('bonus/a5-spirit'))
  const back = kept(withMarksOf(both, 'old', OLD, add('bonus/a3-spirit')))
  expect(marksOfPerson(back, 'old', OLD)).toEqual(marks('bonus/a5-spirit', 'bonus/a3-spirit'))
  expect(marksOfPerson(back, 'new', NEW)).toEqual(marks('bonus/a1-frio'))
  // With the game telling of nobody, and for an older version of the app: the last one's.
  expect(marksOfPerson(back, null, ANY)).toEqual(marks('bonus/a5-spirit', 'bonus/a3-spirit'))
  expect(marksIn(JSON.parse(JSON.stringify(back)))).toEqual(
    marks('bonus/a5-spirit', 'bonus/a3-spirit')
  )
})

it('gives the marks from before to the one they may be of, and loses none', () => {
  const before = marks('bonus/a5-spirit', 'gem/spark')
  expect(marksOfPerson(before, 'old', OLD)).toEqual(before)
  expect(marksOfPerson(before, 'new', NEW)).toBeNull()
  // Even when the new one marks first.
  const after = kept(withMarksOf(before, 'new', NEW, add('bonus/a1-frio')))
  expect(marksOfPerson(after, 'old', OLD)).toEqual(before)
  // Once they mark, those are theirs alone.
  const theirs = kept(withMarksOf(after, 'old', OLD, add('bonus/a3-spirit')))
  expect(marksOfPerson(theirs, 'old', OLD)).toEqual(
    marks('bonus/a5-spirit', 'gem/spark', 'bonus/a3-spirit')
  )
  expect(marksOfPerson(theirs, 'third', OLD)).toBeNull()
})
