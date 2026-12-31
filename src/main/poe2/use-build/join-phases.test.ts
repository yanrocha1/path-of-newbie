import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { toUseIn } from '../../../shared/poe2/use-build'
import { AgentSessionAttachmentStore } from '../../native-chat/agent-session-attachments/agent-session-attachment-store'
import { AttachmentDesk } from '../attachments/attachment-desk'
import { setAttachments } from '../attachments/attachments-door'
import { BuildReader } from '../build/build-reader'
import { Poe2BuildStore } from '../build/build-store'
import { CONTAGION, GAME } from '../build/pretend-game.test-support'
import { FileRefused } from '../game-files/folder-jail'
import { UseBuildDesk } from './use-build-desk'
import { runUseBuild } from './use-build-tool'

const [ONE, TWO] = ['um', 'dois'].map((name) => `https://maxroll.gg/poe2/build-guides/${name}`)
const phase = (name: string, passives: string[], link = ONE): [string, string] => [
  `${name}.build`,
  JSON.stringify({ name, link, passives, skills: [CONTAGION] })
]
const ACTS = phase('Act 1-3', ['p1'])
const ACT_4 = phase('Act 4', ['p1', 'p2'])
const MAPS = phase('Early Maps', ['p1', 'p2', 'p3'])
const END = phase('Endgame', ['p1', 'p2', 'p3', 'p4'])

let root: string
let store: Poe2BuildStore
let desk: UseBuildDesk
let attachments: AttachmentDesk
const reader = new BuildReader({
  now: () => new Date().toISOString(),
  plannerData: async () => GAME
})

const ask = (build: string, more: object = {}): Promise<string> =>
  runUseBuild(
    'use_build',
    {
      desk,
      store,
      reader,
      choose: async () => {
        throw new Error('no draft here')
      },
      readFile: async () => {
        throw new FileRefused('There is no such file.')
      },
      takeTurn: () => null
    },
    { build, ...more },
    'chat',
    new AbortController().signal
  )
/** The names the AI gets for the files of one message. */
async function send(...files: readonly [string, string | Buffer][]): Promise<readonly string[]> {
  const paths: string[] = []
  for (const [name, text] of files) {
    const kept = await attachments.keep(name, typeof text === 'string' ? Buffer.from(text) : text)
    if (!kept.ok) {
      throw new Error(kept.why)
    }
    paths.push(kept.path)
  }
  const told = await attachments.told('chat', paths.map((one) => `@"${one}"`).join(' '), 'claude')
  return [...(told ?? '').matchAll(/^- (attached-[0-9a-f]{8})/gm)].map(([, key]) => key!)
}
async function partsAfter(answer: string) {
  expect(await desk.use(toUseIn(answer)!)).toEqual({ ok: true })
  const current = (await store.listKept()).find((one) => one.current)
  return current?.parts?.map(({ name, level, used }) => [name, level, used])
}

beforeEach(async () => {
  root = await realpath(await mkdtemp(path.join(tmpdir(), 'poe2-phases-')))
  const userDataDir = path.join(root, 'data')
  await mkdir(userDataDir)
  store = new Poe2BuildStore({ userDataDir, plannerData: async () => GAME })
  desk = new UseBuildDesk({
    store,
    changed: () => {},
    along: { plays: async () => null, pieces: async () => {}, marks: async () => {} }
  })
  const kept = new AgentSessionAttachmentStore(path.join(root, 'agent-session-attachments'), {
    hasSession: () => true
  })
  attachments = new AttachmentDesk({ store: async () => kept, reader })
  setAttachments(attachments)
})
afterEach(async () => {
  setAttachments(null)
  await rm(root, { recursive: true, force: true })
})

it('makes one build of the four phases of a message, whichever the AI names', async () => {
  const keys = await send(END, ACT_4, ACTS, MAPS)
  const answer = await ask(keys[1]!)
  expect(answer).toContain('joined from 4 files')
  const parts = await partsAfter(answer)
  expect(parts?.slice(0, 3)).toEqual([
    ['Act 1-3', 1, true],
    ['Act 4', 45, true],
    ['Early Maps', 65, true]
  ])
  expect(parts?.[3]?.[0]).toBe('Endgame')
  expect(await store.listKept()).toHaveLength(1)
  // Another of them is that same build.
  await expect(ask(keys[0]!)).rejects.toThrow(/in use already/)
})

it('leaves another guide out, and says so', async () => {
  const [first] = await send(ACTS, MAPS, phase('Act 4', ['p1', 'p5'], TWO))
  const answer = await ask(first!)
  expect(answer).toMatch(/Act 4\.build"\): left out, it is of another guide/)
  expect((await partsAfter(answer))?.map(([name]) => name)).toEqual(['Act 1-3', 'Early Maps'])
})

it('asks of files with no link whose names say two guides, and joins them when they are named', async () => {
  const keys = await send(
    phase('Raio - Act 1-3', ['p1'], ''),
    phase('Raio - Act 4', ['p1', 'p2'], ''),
    phase('Cometa - Early Maps', ['p1', 'p2', 'p3'], '')
  )
  const answer = await ask(keys[0]!)
  expect(answer).toContain('joined from 2 files')
  expect(answer).toMatch(/Cometa - Early Maps\.build"\): left out, it may be of another guide/)
  expect(await ask(keys[0]!, { others: keys.slice(1) })).toContain('joined from 3 files')
})

it('joins a later message only when it is of the same guide', async () => {
  await send(ACTS)
  await send(phase('Other', ['p1', 'p5'], ''))
  const [last] = await send(MAPS)
  expect((await partsAfter(await ask(last!)))?.map(([name]) => name)).toEqual([
    'Act 1-3',
    'Early Maps'
  ])
})

it('names the files it could not read, with why', async () => {
  const large: [string, string] = ['Endgame.build', END[1] + ' '.repeat(1_500_000)]
  const odd: [string, Buffer] = ['Mapas.build', Buffer.from([0x89, 0x50, 0, 1, 2, 3])]
  const [first] = await send(ACTS, ACT_4, large, odd)
  const answer = await ask(first!)
  expect(answer).toContain('joined from 2 files')
  expect(answer).toMatch(/Endgame\.build"\): left out, it is too large/)
  expect(answer).toMatch(/Mapas\.build"\): left out, it is not a text file/)
  // Also when only one of the message opens.
  const alone = phase('Early Maps', ['p1', 'p2', 'p3'], TWO)
  const [maps] = await send(alone, ['Final.build', large[1]])
  expect(await ask(maps!)).toMatch(/Final\.build"\): left out, it is too large/)
})

it('names the phases with no link of other messages, and joins them once the player says so', async () => {
  const [acts] = await send(phase('Act 1-3', ['p1'], ''))
  const [act4] = await send(phase('Act 4', ['p1', 'p2'], ''))
  const [maps] = await send(phase('Early Maps', ['p1', 'p2', 'p3'], ''))
  const answer = await ask(maps!)
  expect(answer).toContain('NOT in this build')
  expect(answer).toMatch(/Act 1-3\.build[^]*Act 4\.build[^]*ask if they are phases/)
  const whole = await ask(maps!, { others: [acts, act4] })
  expect(whole).toContain('joined from 3 files')
  expect(whole).not.toContain('NOT in this build')
  // The player already said it is that one alone.
  expect(await ask(maps!, { others: [] })).not.toContain('NOT in this build')
})

it('uses one file alone, or the ending the player said', async () => {
  const other = phase('Endgame Z', ['p1', 'p2', 'p3', 'p6'])
  const [acts, end, second] = await send(ACTS, END, other)
  expect(await ask(acts!, { others: [] })).not.toContain('joined from')
  expect((await partsAfter(await ask(acts!)))?.slice(1)).toMatchObject([
    ['Endgame', expect.any(Number), true],
    ['Endgame Z', expect.any(Number), false]
  ])
  const answer = await ask(end!, { others: [acts], pick: second })
  expect((await partsAfter(answer))?.slice(1)).toMatchObject([
    ['Endgame Z', expect.any(Number), true],
    ['Endgame', expect.any(Number), false]
  ])
})
