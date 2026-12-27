import type { Poe2KeptBuild } from '../../../../shared/poe2/build'

/** An invented build of the list; its moment is `at`. */
export const keptBuild = (id: string, more: Partial<Poe2KeptBuild> = {}): Poe2KeptBuild => ({
  id,
  current: false,
  name: id,
  label: '',
  origin: { kind: 'guide', from: 'guia.com' },
  characters: [],
  refused: [],
  marked: null,
  className: 'Witch',
  ascendancy: 'Lich',
  level: 90,
  usedAt: 0,
  broughtAt: '2026-01-05T12:00:00Z',
  owner: {
    key: 'witch|lich',
    before: null,
    exact: [`witch|lich|at ${id}`],
    label: id,
    level: 90,
    isNamed: true
  },
  stage: null,
  isPlanner: true,
  guide: '',
  parts: [],
  reach: null,
  ...more
})
