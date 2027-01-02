import { expect, it } from 'vitest'
import { marksIn, NO_MARKS, type LevelingMarks } from '../../../shared/poe2/leveling'
import { pileOf } from '../live/piece-piles'
import {
  marksFileIn,
  marksOfPerson,
  rivalOf,
  toldBy,
  withMarksOf,
  withOwner,
  type MarksFile
} from './marks-by-person'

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

it('gives no marks from before to a new one whose log never writes a bonus by its name', () => {
  const before = marks('bonus/a5-spirit', 'gem/spark')
  const campaign = { act: 1, actNow: 1, area: 12, rewards: [] } as const
  const told = (level: number, absent?: readonly string[]) =>
    toldBy({ character: { level }, campaign: { ...campaign, ...(absent && { absent }) } })
  // Nothing is known to lack, and still a bonus of so far ahead is of another.
  expect(marksOfPerson(before, 'new', told(12, []))).toBeNull()
  const after = kept(withMarksOf(before, 'new', told(12, []), add('bonus/a1-frio')))
  expect(marksOfPerson(after, 'old', told(67, []))).toEqual(before)
  // With some of the log missing, nobody can say.
  expect(marksOfPerson(before, 'new', told(12))).toEqual(before)
})

it('names the marks from before by who got further in the build, and that one keeps them for good', () => {
  const before = marks('bonus/a1-frio', 'gem/spark')
  const young = { level: 40, absent: [], rival: { whose: 'old', level: 67 } }
  // The one in play is behind: nothing is theirs, and the other one loses nothing.
  expect(marksOfPerson(before, 'young', young)).toBeNull()
  const named = kept(withOwner(before, 'young', young)!)
  expect(marksOfPerson(named, 'old', OLD)).toEqual(before)
  expect(marksOfPerson(named, 'young', { level: 80, rival: young.rival })).toBeNull()
  expect(withOwner(named, 'young', { level: 80 })).toBeNull()
  // Alone or ahead, they are of who plays.
  expect(withOwner(before, 'old', OLD)?.whose).toBe('old')
  // Nobody known may have marked these: they wait.
  expect(withOwner(marks('bonus/a5-spirit'), 'new', NEW)).toBeNull()
  expect(withOwner(before, 'old', ANY)).toBeNull()
})

it('names them also after another one marked first', () => {
  const before = marks('bonus/a5-spirit')
  const after = kept(withMarksOf(before, 'new', NEW, add('bonus/a1-frio')))
  const named = kept(withOwner(after, 'old', OLD)!)
  expect(marksOfPerson(named, 'old', OLD)).toEqual(before)
  expect(marksOfPerson(named, 'new', NEW)).toEqual(marks('bonus/a1-frio'))
  expect(marksOfPerson(named, 'third', { level: 90 })).toBeNull()
})

it('finds who got further among the characters of that build alone', () => {
  const build = (id: string, characters: readonly string[]) =>
    ({ id, className: 'Witch', ascendancy: null, characters, refused: [] }) as never
  const one = (id: string, level: number) =>
    ({ id, level, className: 'witch', points: null }) as const
  const all = [build('lich', ['young', 'old', 'older']), build('other', ['far'])]
  const characters = [one('young', 12), one('old', 67), one('far', 95), one('older', 41)]
  expect(rivalOf('young', 'lich', all, characters)).toEqual({ whose: pileOf('old'), level: 67 })
  expect(rivalOf('far', 'other', all, characters)).toBeNull()
})
