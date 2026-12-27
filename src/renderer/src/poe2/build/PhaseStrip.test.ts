import { expect, it } from 'vitest'
import { textsIn } from '../i18n/texts'
import { phaseName, phaseSaid } from './PhaseStrip'
import { phasesOf, type BuildPhase } from '../../../../shared/poe2/build/phases'
import type { Poe2Build } from '../../../../shared/poe2/build'

const phase = (change: Partial<BuildPhase>): BuildPhase => ({
  key: 'a',
  level: null,
  lastLevel: null,
  until: null,
  final: false,
  title: 'Mapping',
  selection: {} as BuildPhase['selection'],
  configSetId: '1',
  ...change
})

it('says of what the level beside the character’s own is', () => {
  const [pt, en] = [textsIn('pt'), textsIn('en')]
  expect(phaseSaid(pt, phase({ level: 66 }))).toBe('Fase da build: nível 66')
  expect(phaseSaid(en, phase({ level: 66 }))).toBe('Build stage: level 66')
  expect(phaseSaid(pt, phase({ level: 90, final: true }))).toBe('Fase da build: Final')
  expect(phaseSaid(pt, phase({}))).toBe('Fase da build: Mapping')
  expect(phaseSaid(pt, phase({ level: 24, until: 30 }))).toBe('Fase da build: nível 24 a 30')
})

it('tells two last stages apart, and calls one alone the last', () => {
  const names = (...titles: readonly string[]): readonly string[] => {
    const sets = {
      trees: titles.map((title, index) => ({ index: index + 1, title })),
      skills: [],
      items: [],
      configs: [],
      activeTreeIndex: 1
    }
    const build = { source: { kind: 'file' }, character: {}, sets } as unknown as Poe2Build
    return phasesOf(build).map((one) => phaseName(textsIn('pt'), one))
  }
  expect(names('lvl 1', 'Endgame lvl 65')).toEqual(['Nv 1', 'Final'])
  expect(names('lvl 1', 'Endgame lvl 65', 'Endgame lvl 90')).toEqual(['Nv 1', 'Nv 65', 'Nv 90'])
  expect(names('lvl 1', 'Endgame', 'Endgame boss')).toEqual(['Nv 1', 'Endgame', 'Endgame boss'])
})
