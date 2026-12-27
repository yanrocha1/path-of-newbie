import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

// An invented project in the form of NeverSink's: its names, its first lines and its marks, with seven
// filters of invented rules, and the three addresses the app asks. No rule is copied from the real one.

export const LEVEL_NAMES = [
  '0-SOFT',
  '1-REGULAR',
  '2-SEMI-STRICT',
  '3-STRICT',
  '4-VERY-STRICT',
  '5-UBER-STRICT',
  '6-UBER-PLUS-STRICT'
]
export const LICENCE =
  'MIT License\n\nCopyright (c) Somebody\n\nPermission is hereby granted, free of charge, to any\nperson obtaining a copy.\n'

type Rule = {
  /** The level that begins to hide it. */
  readonly from: number
  readonly type: string
  readonly tier: string
  readonly says: readonly string[]
  readonly size?: number
}
const rule = (
  from: number,
  type: string,
  tier: string,
  says: readonly string[],
  size = 32
): Rule => ({
  from,
  type,
  tier,
  says,
  size
})
const OLD_RULES: readonly Rule[] = [
  rule(9, 'currency', 't1', ['BaseType == "Divine Orb"'], 45),
  rule(9, 'currency', 't2', ['BaseType == "Regal Orb" "Vaal Orb"'], 40),
  rule(5, 'currency', 't3', ['BaseType == "Transmutation Shard" "Regal Shard"']),
  rule(9, 'runes', 'top', ['BaseType == "Iron Rune"'], 42),
  rule(4, 'runes', 'low', ['BaseType == "Stone Rune" "Desert Rune"']),
  rule(9, 'gems', 'high', ['BaseType "Uncut Skill Gem"', 'ItemLevel >= 19'], 45),
  rule(4, 'gems', 'any', ['BaseType "Uncut Skill Gem"']),
  rule(9, 'uniques', 't1', ['Rarity Unique', 'BaseType == "Heavy Belt"'], 45),
  rule(9, 'uniques', 't3', ['Rarity Unique'], 36),
  rule(9, 'exoticbases', 'odd', ['Rarity Normal', 'BaseType == "Crude Bow"'], 40),
  rule(3, 'gear', 'body', ['Rarity <= Rare', 'Class == "Body Armours" "Boots"', 'AreaLevel >= 65']),
  rule(1, 'gear', 'plain', ['Rarity Normal', 'Class == "Bows" "Wands"', 'AreaLevel >= 40'])
]
/** The next version: some go up, some down, and one rule has another form. */
const NEW_RULES: readonly Rule[] = OLD_RULES.map((one) =>
  one.type === 'currency' && one.tier === 't2'
    ? { ...one, says: ['BaseType == "Vaal Orb"'] }
    : one.type === 'currency' && one.tier === 't1'
      ? { ...one, says: ['BaseType == "Divine Orb" "Regal Orb"'] }
      : one.type === 'runes' && one.tier === 'top'
        ? { ...one, says: ['BaseType == "Iron Rune" "Desert Rune"'] }
        : one.type === 'runes' && one.tier === 'low'
          ? { ...one, says: ['BaseType == "Stone Rune" "Tide Rune"'] }
          : one
)

export function pretendFilter(version: string, place: number): string {
  const rules = version === '1.2.0' ? OLD_RULES : NEW_RULES
  const filler = Array.from({ length: 24 }, (_, at) =>
    rule(9, 'leveling', `f${at}`, [`AreaLevel <= ${at + 1}`, 'Rarity Rare', 'Class == "Rings"'])
  )
  return [
    '#==========================================',
    "# NeverSink's filter - an invented one, for the tests",
    '#==========================================',
    `# VERSION:  ${version}`,
    `# TYPE:     ${LEVEL_NAMES[place]}`,
    '# STYLE:    DEFAULT',
    '# AUTHOR:   NeverSink',
    '',
    '# [[0100]] First of all',
    '',
    ...[...rules, ...filler].flatMap(({ from, type, tier, says, size }) => [
      `${place >= from ? 'Hide' : 'Show'} # %D${10 - from} $type->${type} $tier->${tier} !${type}_${tier}`,
      ...says.map((line) => `\t${line}`),
      `\tSetFontSize ${size}`,
      ''
    ])
  ].join('\r\n')
}

export type PretendProject = {
  readonly env: NodeJS.ProcessEnv
  readonly asked: { readonly path: string; readonly headers: Record<string, unknown> }[]
  latest: string
  /** What each file says, when it is not what the list says of it. */
  sends: (name: string, text: string) => string
  /** What is in the project; null when it is not there. */
  has: (name: string, text: string) => string | null
  licence: string | null
  /** Where the page of the last release leads. */
  leadsTo: string | null
  close: () => Promise<void>
}

const sumOf = (text: string): string => {
  const bytes = Buffer.from(text)
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
}

export async function pretendProject(): Promise<PretendProject> {
  const PROJECT = 'NeverSinkDev/NeverSink-Filter-for-PoE2'
  const filesOf = (version: string): [string, string][] => [
    ...LEVEL_NAMES.flatMap((name, place): [string, string][] => {
      const file = `NeverSink's filter 2 - ${name}.filter`
      const text = project.has(file, pretendFilter(version, place))
      return text === null ? [] : [[file, text]]
    }),
    ...(project.licence === null ? [] : [['LICENSE', project.licence] as [string, string]]),
    ['README.md', 'read me']
  ]
  const server: Server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', 'http://x')
    project.asked.push({ path: request.url ?? '', headers: request.headers })
    if (pathname === `/github.com/${PROJECT}/releases/latest`) {
      const to = project.leadsTo ?? `https://github.com/${PROJECT}/releases/tag/${project.latest}`
      response.writeHead(302, { location: to }).end()
      return
    }
    if (pathname === `/api.github.com/repos/${PROJECT}/contents`) {
      const files = filesOf(searchParams.get('ref') ?? '')
      const list = files.map(([name, text]) => ({ name, type: 'file', sha: sumOf(text) }))
      response.end(JSON.stringify([...list, { name: 'STYLE', type: 'dir', sha: sumOf('') }]))
      return
    }
    const raw = `/raw.githubusercontent.com/${PROJECT}/`
    const [version = '', name = ''] = pathname.startsWith(raw)
      ? pathname.slice(raw.length).split('/').map(decodeURIComponent)
      : []
    const text = filesOf(version).find(([one]) => one === name)?.[1]
    response.writeHead(text === undefined ? 404 : 200)
    response.end(text === undefined ? '' : project.sends(name, text))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const project: PretendProject = {
    env: { POE2_PRETEND_NEVERSINK: `http://127.0.0.1:${port}/` },
    asked: [],
    latest: '1.3.0',
    sends: (_name, text) => text,
    has: (_name, text) => text,
    licence: LICENCE,
    leadsTo: null,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      })
  }
  return project
}
