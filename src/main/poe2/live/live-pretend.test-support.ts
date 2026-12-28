import type { registerPoe2Live } from './live-ipc'
import { readPassivePoints } from './passive-points'

/** An invented tree, written as the engine writes its own: a line of points from each of two starts,
 *  `w1`-`w9` and `m1`-`m9` (and `r1`-`r9` from a third), a bridge between them, and two ascendancies. */
const node = (id: number, logId: string, to: readonly number[], more = ''): string =>
  [
    `\t\t[${id}]={`,
    ...(more.startsWith('\t\t\tasc') || more.startsWith('\t\t\tclasses') ? [more] : []),
    '\t\t\tconnections={',
    ...to.map(
      (other, at) => `\t\t\t\t[${at + 1}]={\n\t\t\t\t\tid=${other},\n\t\t\t\t\torbit=0\n\t\t\t\t},`
    ),
    '\t\t\t},',
    '\t\t\tstats={',
    ...(more === 'attribute' ? ['\t\t\t\t[1]="+5 to any Attribute"'] : []),
    '\t\t\t},',
    `\t\t\tstringId="${logId}"`,
    '\t\t},'
  ].join('\r\n')

const line = (letter: string, first: number): string[] =>
  Array.from({ length: 9 }, (_, at) =>
    node(
      first + at,
      `${letter}${at + 1}`,
      at < 8 ? [first + at + 1] : [],
      at === 2 ? 'attribute' : ''
    )
  )
const classes = (...names: string[]): string =>
  `\t\t\tclassesStart={\n${names.map((name, at) => `\t\t\t\t[${at + 1}]="${name}"`).join(',\n')}\n\t\t\t},`

export const PRETEND_TREE = [
  'return {',
  '\tnodes={',
  node(1, 'witch_start', [101, 301], classes('Witch', 'Sorceress')),
  node(2, 'monk_start', [201], classes('Shadow', 'Monk')),
  node(3, 'mercenary_start', [501], classes('Mercenary')),
  ...line('w', 101),
  ...line('m', 201),
  ...line('r', 501),
  node(301, 'v1', [302]),
  node(302, 'v2', []),
  node(601, 'QuestFlagRewardPassiveCroneDropUsed', []),
  node(401, 'AscendancyWitch3Small1', [], '\t\t\tascendancyName="Lich",'),
  node(402, 'AscendancyWitch1Small1', [], '\t\t\tascendancyName="Infernalist",'),
  '\t}',
  '}'
].join('\r\n')

export const PRETEND_POINTS = readPassivePoints(PRETEND_TREE)

/** Writes invented lines the way the game does, one second after another. */
export function pretendLog(from = '2026/12/01 10:00:00') {
  let time = new Date(`${from.replaceAll('/', '-').replace(' ', 'T')}Z`).getTime()
  const lines: string[] = []
  const add = (rest: string): void => {
    time += 1000
    const at = new Date(time).toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' ')
    lines.push(`${at} ${rest}`)
  }
  const said = (rest: string): void => add(`1234567 3ef2336a [INFO Client 4242] ${rest}`)
  const log = {
    said: (rest: string) => (said(rest), log),
    opened: () => (add('***** LOG FILE OPENING *****'), log),
    entered: () => (said('Async connecting to pretend.example:20481'), log),
    level: (name: string, className: string, level: number) => (
      said(`: ${name} (${className}) is now level ${level}`),
      log
    ),
    levelInPortuguese: (name: string, className: string, level: number) => (
      said(`: ${name} (${className}) chegou ao nível ${level}`),
      log
    ),
    /** The points of the campaign, as the game tells them: the common ones and those of the sets. */
    given: (count: number) => (
      said(`: You have received ${count} Passive Skill Points.`),
      said(`: You have received ${count} Weapon Set Passive Skill Points.`),
      log
    ),
    area: (code: string, level: number) => (
      add(
        `1234567 2caa1afc [DEBUG Client 4242] Generating level ${level} area "${code}" with seed 123456789`
      ),
      log
    ),
    /** What the game writes when the campaign gives points, both lines. */
    points: () => (
      said(': You have received 2 Weapon Set Passive Skill Points.'),
      said(': You have received 2 Passive Skill Points.'),
      log
    ),
    stored: (what: string) => (said(`Achivement stored: ${what}`), log),
    died: (name: string) => (said(`: ${name} has been slain.`), log),
    diedInPortuguese: (name: string) => (said(`: ${name} morreu.`), log),
    take: (...ids: string[]) => {
      ids.forEach((id) => said(`Successfully allocated passive skill id: ${id}, name: Pretend`))
      return log
    },
    giveBack: (...ids: string[]) => {
      ids.forEach((id) => said(`Successfully unallocated passive skill id: ${id}, name: Pretend`))
      return log
    },
    text: () => lines.map((one) => `${one}\r\n`).join('')
  }
  return log
}

/** An engine with no room to answer anything. */
export const NO_ENGINE: Parameters<typeof registerPoe2Live>[1] = {
  borrowAside: async () => ({ reason: 'low-memory' }),
  borrowShown: async () => ({ reason: 'low-memory' }),
  hurryAside: () => {},
  prepareAs: async () => {},
  borrowAs: async () => ({ reason: 'low-memory' }),
  readAs: async () => ({ status: 'not-calculated', reason: 'low-memory' }),
  readAside: async () => ({ status: 'not-calculated', reason: 'low-memory' }),
  getTreeData: async () => null
}
