import { expect, it } from 'vitest'
import { isTip, looseNotes, notesOf } from './planner-notes'
import type { Poe2PlannerNote } from './planner-plan'

const note = (text: string, parts: Partial<Poe2PlannerNote> = {}): Poe2PlannerNote => ({
  kind: 'gem',
  about: 'Contagion',
  from: 1,
  to: 100,
  trust: 'untrusted-third-party',
  text,
  ...parts
})

const levels = (from: number, to: number): string => `${from}-${to}`

it.each([
  ['', false],
  ['20', false],
  ['Lv. 14 / 20%', false],
  ['contagion', false],
  ['Contagion 20\nEssence Drain', false],
  ['Rapid Casting II', false],
  ['Use Contagion first', true],
  ['Fogo', true]
])('knows whether "%s" is a tip', (text, is) => {
  expect(isTip(note(text))).toBe(is)
})

it('does not take the attribute of a point for a tip', () => {
  expect(isTip(note('+5 Strength', { kind: 'point', about: '7' }))).toBe(false)
})

it('gives only the open stage, each text once', () => {
  const notes = [
    note('Early', { to: 34 }),
    note('Keep  it close', { from: 35 }),
    note('keep it close', { from: 40 }),
    note('Of a support', { skill: 'Spark' })
  ]
  const contagion = { kind: 'gem', about: 'Contagion' } as const
  expect(notesOf(notes, contagion, { level: 1, until: 34 }, levels)).toEqual(['Early'])
  expect(notesOf(notes, contagion, { level: 68, until: 100 }, levels)).toHaveLength(1)
  expect(
    notesOf(notes, { ...contagion, skill: 'Spark' }, { level: 68, until: 100 }, levels)
  ).toContain('Of a support')
})

it('keeps a tip that stops before its stage does, with the levels it is for', () => {
  const notes = [note('At first', { to: 6 }), note('Later', { from: 7, to: 34 })]
  const contagion = { kind: 'gem', about: 'Contagion' } as const
  expect(notesOf(notes, contagion, { level: 1, until: 34 }, levels)).toEqual([
    'Later',
    '1-6: At first'
  ])
})

it('leaves over only what has no place on the screen', () => {
  const at = (about: string, text: string) => note(text, { kind: 'item', about })
  const notes = [at('Ring 1', 'Here'), at('Ring 3', 'Nowhere'), note('Of a gem not worn')]
  expect(
    looseNotes(
      notes,
      ({ about }) => about === 'Ring 1',
      { level: 1, until: 100 },
      levels,
      (name) => `the ${name}`
    )
  ).toEqual(['Nowhere', 'the Contagion: Of a gem not worn'])
})
