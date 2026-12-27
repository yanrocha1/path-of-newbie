import { expect, it } from 'vitest'
import { LIVE_OFF, type LiveOption, type LiveState } from './live-state'
import { playedBuild } from './played-build'

const build = (id: string, className: string, ascendancy: string | null, more = {}) => ({
  id,
  current: false,
  className,
  ascendancy,
  characters: [] as string[],
  refused: [] as string[],
  ...more
})
const lich = build('lich', 'Witch', 'Lich')
const other = build('other', 'Witch', 'Lich')
const hunter = build('hunter', 'Mercenary', 'Witchhunter')
const option = (id: string, className: LiveOption['className']): LiveOption => ({
  id,
  className,
  level: 9,
  points: null
})
const playing = (...characters: LiveOption[]): LiveState => ({
  ...LIVE_OFF,
  on: true,
  character: { level: 9, taken: null, source: 'game-log', at: null },
  characters
})
const said = (state: LiveState | null, kept: (typeof lich)[]): string => {
  const who = playedBuild(state, kept)
  return 'build' in who
    ? `${who.is} ${who.build.id}`
    : who.is === 'which-build'
      ? who.among.map(({ id }) => id).join('?')
      : who.is
}

it.each<[string, LiveState | null, (typeof lich)[], string]>([
  ['nobody followed', LIVE_OFF, [lich], 'open'],
  ['nobody told yet', { ...LIVE_OFF, on: true }, [lich], 'open'],
  ['the only one of the class', playing(option('a', 'lich')), [hunter, lich], 'build lich'],
  ['before the ascendancy', playing(option('a', 'witch')), [hunter, lich], 'build lich'],
  ['none of the class', playing(option('a', 'monk')), [hunter, lich], 'no-build'],
  ['another ascendancy', playing(option('a', 'infernalist')), [lich], 'lich'],
  ['two of the class', playing(option('a', 'lich')), [lich, other], 'lich?other'],
  ['a class not known', playing(option('a', null)), [lich, hunter], 'lich?hunter'],
  [
    'said by the person',
    playing(option('a', 'lich')),
    [lich, { ...other, characters: ['a'] }],
    'build other'
  ],
  [
    'none of those there are',
    playing(option('a', 'lich')),
    [{ ...lich, refused: ['a'] }],
    'no-build'
  ],
  [
    'the one nobody has',
    playing(option('a', 'lich'), option('b', 'lich')),
    [{ ...lich, characters: ['b'] }, other],
    'build other'
  ],
  [
    'one of another character',
    playing(option('a', 'lich'), option('b', 'lich')),
    [{ ...lich, characters: ['b'] }],
    'lich'
  ],
  [
    'said while nobody was seen',
    { ...playing(option('a', 'monk')), character: null, saidBuild: 'lich' },
    [lich],
    'said lich'
  ],
  [
    'said of the character shown, before the one linked to it',
    { ...playing(option('a', 'lich')), saidBuild: 'other' },
    [{ ...lich, characters: ['a'] }, other],
    'build other'
  ]
])('%s', (_name, state, kept, expected) => {
  expect(said(state, kept)).toBe(expected)
})

it('asks who it is only when that would change the build', () => {
  const both = [option('a', 'lich'), option('b', 'mercenary')]
  const asked = (kept: (typeof lich)[]) =>
    said({ ...playing(...both), question: { id: 'q', isSwitch: false, options: both } }, kept)
  expect(asked([lich, hunter])).toBe('which-character')
  expect(asked([{ ...lich, characters: ['a', 'b'] }])).toBe('build lich')
})
