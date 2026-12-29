import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  HOST_TEST_SESSION as SESSION,
  hostTestOperationId
} from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import { QUEUED_RIG_CALLER } from '../../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { claudeChat, likes } from '../chat/testing/claude-chat.test-fixture'
import {
  claudeVersionsKept,
  keepClaudeVersions,
  noteClaudeAnswer,
  noteClaudeOpening
} from './told-by-claude'
import { claudeVersionsBook, type ClaudeVersionsBook } from './versions-book'

const FILE = 'poe2-claude-versions.json'
/** As the real program lists them, which names no version in `value`. */
const LIST = [
  { value: 'default', resolvedModel: 'claude-opus-5-6' },
  { value: 'opus', resolvedModel: 'claude-opus-5-6' },
  { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6' },
  { value: 'haiku', resolvedModel: 'claude-haiku-5-5-20261001' }
]
const PEOPLE: Readonly<Record<string, string>> = {
  '/homes/one': 'mark-one',
  '/homes/two': 'mark-two',
  '/private-fixture/claude': 'mark-chat'
}

let folder: string
let book: ClaudeVersionsBook
const changed = vi.fn()
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'claude-versions-'))
  book = claudeVersionsBook(folder)
  changed.mockReset()
  keepClaudeVersions({ book, whoIn: async (home) => PEOPLE[home] ?? null, changed })
})
afterEach(async () => {
  keepClaudeVersions(null)
  await rm(folder, { recursive: true, force: true })
})

type Asked = { home?: string; model?: string; fast?: boolean; fellBack?: boolean }
const session = ({ home = '/homes/one', model, fast, fellBack }: Asked) => ({
  options: new Map([
    ...(model ? [['model', model] as const] : []),
    ...(fast ? [['fastMode', 'true'] as const] : [])
  ]),
  ...(fellBack ? { modelFallback: { model: 'claude-opus-4-8', replaced: 'opus' } } : {}),
  initialization: { claudeConfigDir: home }
})
async function opens(asked: Asked, models: unknown = LIST, program = '2.1.358'): Promise<void> {
  noteClaudeOpening(session(asked), { models, claude_code_version: program })
  await claudeVersionsKept()
}
async function answers(
  asked: Asked,
  model: string,
  program = '2.1.358',
  id = 'chat'
): Promise<void> {
  noteClaudeAnswer(id, session(asked), model, { claude_code_version: program })
  await claudeVersionsKept()
}

it('knows every version from the opening of a conversation, and after the app closes', async () => {
  await opens({ model: 'opus' })
  const usual = {
    default: 'claude-opus-5-6',
    opus: 'claude-opus-5-6',
    sonnet: 'claude-sonnet-5-6',
    haiku: 'claude-haiku-5-5-20261001'
  }
  expect(await book.of('mark-one')).toEqual({ usual, fast: {}, chats: {} })
  expect((await claudeVersionsBook(folder).of('mark-one')).usual).toEqual(usual)
  expect(changed).toHaveBeenCalledTimes(1)
})

it('corrects a version that changed at the next answer', async () => {
  await opens({ model: 'opus' })
  await answers({ model: 'opus' }, 'claude-opus-5-7')
  const { usual, chats } = await book.of('mark-one')
  expect(usual).toMatchObject({ opus: 'claude-opus-5-7', sonnet: 'claude-sonnet-5-6' })
  expect(chats).toEqual({ chat: { picked: 'opus', isFast: false, model: 'claude-opus-5-7' } })
  changed.mockReset()
  await answers({ model: 'opus' }, 'claude-opus-5-7')
  expect(changed).not.toHaveBeenCalled()
})

it('keeps two accounts apart, and a folder of no account out', async () => {
  await answers({ model: 'opus' }, 'claude-opus-5-6')
  await answers({ home: '/homes/two', model: 'opus' }, 'claude-opus-5-5', undefined, 'other')
  await answers({ home: '/homes/stranger', model: 'opus' }, 'claude-opus-4-8')
  expect((await book.of('mark-one')).usual.opus).toBe('claude-opus-5-6')
  expect((await book.of('mark-two')).usual.opus).toBe('claude-opus-5-5')
  expect(Object.keys((await book.of('mark-one')).chats)).toEqual(['chat'])
})

it('begins again with another version of the program, and still has what the first one said', async () => {
  await opens({}, LIST, '2.1.358')
  await answers({ model: 'opus' }, 'claude-opus-5-7', '2.2.0')
  expect((await book.of('mark-one')).usual).toEqual({ opus: 'claude-opus-5-7' })
  await opens({}, LIST, '2.1.358')
  expect((await book.of('mark-one')).usual.opus).toBe('claude-opus-5-6')
})

it('learns nothing of a family from a pinned version, another family or a refusal', async () => {
  await answers({ model: 'claude-opus-4-6' }, 'claude-opus-4-6')
  await answers({ model: 'sonnet' }, 'claude-opus-5-6')
  await answers({ model: 'opus', fellBack: true }, 'claude-opus-4-8')
  await answers({ model: 'opus' }, 'my-gateway-model')
  await opens({}, [{ value: 'opus' }, { value: 'opus', resolvedModel: 'gateway' }, null])
  expect(await book.of('mark-one')).toEqual({ usual: {}, fast: {}, chats: {} })
})

it('keeps the version of Opus with Fast apart from the one without it', async () => {
  await opens({})
  await opens({ model: 'opus', fast: true }, [{ value: 'opus', resolvedModel: 'claude-opus-5-5' }])
  await answers({ model: 'opus', fast: true }, 'claude-opus-5-5')
  await answers({ model: 'sonnet', fast: true }, 'claude-sonnet-5-7')
  const { usual, fast } = await book.of('mark-one')
  expect(usual).toMatchObject({ opus: 'claude-opus-5-6', sonnet: 'claude-sonnet-5-7' })
  expect(fast).toEqual({ opus: 'claude-opus-5-5' })
})

it('writes nothing of the person, forgets on request and lives with a damaged file', async () => {
  await answers({ model: 'opus' }, 'claude-opus-5-6')
  expect(JSON.parse(await readFile(path.join(folder, FILE), 'utf8'))).toEqual({
    version: 1,
    kept: [{ whose: 'mark-one', program: '2.1.358', usual: { opus: 'claude-opus-5-6' }, fast: {} }]
  })
  expect(await book.forget()).toBe(true)
  expect(await book.of('mark-one')).toEqual({ usual: {}, fast: {}, chats: {} })
  await expect(readFile(path.join(folder, FILE))).rejects.toThrow('ENOENT')
  await writeFile(path.join(folder, FILE), '{"version":1,"kept":[{"whose":"mark-one"')
  const other = claudeVersionsBook(folder)
  expect((await other.of('mark-one')).usual).toEqual({})
  await other.keep('mark-one', '2.1.358', { usual: { opus: 'claude-opus-5-6' }, fast: {} })
  expect((await claudeVersionsBook(folder).of('mark-one')).usual.opus).toBe('claude-opus-5-6')
})

type Chat = Awaited<ReturnType<typeof claudeChat>>
/** As the picker does it, by the app's own host. */
async function change(chat: Chat, key: string, value: string): Promise<void> {
  const changed = await chat.at.host.setOption(QUEUED_RIG_CALLER, {
    envelope: {
      ...chat.at.envelope({ key, value }, 'agentSession.setOption', hostTestOperationId()),
      expectedRuntimeFence: chat.at.store.getRecord(SESSION)!.lease.runtimeFence
    },
    key,
    value
  })
  expect(changed).toMatchObject({ ok: true })
}
/** What is kept once the message has its answer. */
async function answered(chat: Chat, text: string) {
  await chat.at.send(text).result
  expect(await chat.ends(20_000)).toEqual([])
  await claudeVersionsKept()
  const { usual, fast, chats } = await book.of('mark-chat')
  return { usual, fast, chat: chats[SESSION] }
}

it('a whole conversation tells the version, and goes on asking for the family', async () => {
  const told = { program: '2.1.358', models: LIST, running: 'claude-opus-5-6' }
  const chat = await claudeChat(likes(1), async () => null, told)
  try {
    await change(chat, 'model', 'opus')
    await chat.at.send('one').result
    expect(await chat.ends(20_000)).toEqual([])
    await claudeVersionsKept()
    expect((await book.of('mark-chat')).usual).toMatchObject({
      opus: 'claude-opus-5-6',
      sonnet: 'claude-sonnet-5-6'
    })
    told.running = 'claude-opus-5-7'
    await chat.at.send('two').result
    expect(await chat.ends(20_000)).toEqual([])
    await claudeVersionsKept()
    const after = await book.of('mark-chat')
    expect(after.usual.opus).toBe('claude-opus-5-7')
    expect(after.chats[SESSION]?.model).toBe('claude-opus-5-7')
    expect(chat.at.store.getRecord(SESSION)?.options?.model).toBe('opus')
  } finally {
    await chat.at.dispose()
  }
})

/** Fast has a version of Opus of its own; a full name runs as it is. */
const runsWithFast = (asked: string | undefined, isFast: boolean): string =>
  asked?.startsWith('claude-')
    ? asked
    : asked === 'sonnet'
      ? 'claude-sonnet-5-6'
      : isFast
        ? 'claude-opus-5-5'
        : 'claude-opus-5-6'
const USUAL = Object.fromEntries(LIST.map((row) => [row.value, row.resolvedModel]))
const FAST_OPUS = { picked: 'opus', isFast: true, model: 'claude-opus-5-5' }
const SONNET = { picked: 'sonnet', isFast: true, model: 'claude-sonnet-5-6' }

async function withFast(talk: (chat: Chat) => Promise<void>): Promise<void> {
  const told = { program: '2.1.358', models: LIST, running: runsWithFast }
  const chat = await claudeChat(likes(1), async () => null, told)
  try {
    await talk(chat)
  } finally {
    await chat.at.dispose()
  }
}

it('knows the Opus of Fast turned on after it, through effort, another model and Fast off', () =>
  withFast(async (chat) => {
    await change(chat, 'model', 'opus')
    await answered(chat, 'one')
    await change(chat, 'fastMode', 'true')
    const kept = { usual: USUAL, fast: { opus: 'claude-opus-5-5' } }
    expect(await answered(chat, 'two')).toEqual({ ...kept, chat: FAST_OPUS })
    expect(await answered(chat, 'three')).toEqual({ ...kept, chat: FAST_OPUS })
    await change(chat, 'effort', 'low')
    expect(await answered(chat, 'four')).toEqual({ ...kept, chat: FAST_OPUS })
    await change(chat, 'model', 'sonnet')
    expect(await answered(chat, 'five')).toEqual({ ...kept, chat: SONNET })
    await change(chat, 'model', 'claude-opus-4-6')
    expect(await answered(chat, 'six')).toEqual({ ...kept, chat: undefined })
    await change(chat, 'model', 'opus')
    await change(chat, 'fastMode', 'false')
    const off = { picked: 'opus', isFast: false, model: 'claude-opus-5-6' }
    expect(await answered(chat, 'seven')).toEqual({ ...kept, chat: off })
  }))

it('knows the Opus of Fast turned on before it, and of a conversation that begins with both', () =>
  withFast(async (chat) => {
    await change(chat, 'fastMode', 'true')
    await change(chat, 'model', 'opus')
    const kept = { usual: USUAL, fast: { opus: 'claude-opus-5-5' }, chat: FAST_OPUS }
    expect(await answered(chat, 'one')).toEqual(kept)
    await book.forget()
    chat.crash()
    // Opened with Fast, the list proves nothing of Opus without it.
    const { sonnet, haiku } = USUAL
    expect(await answered(chat, 'two')).toEqual({ ...kept, usual: { sonnet, haiku } })
  }))

it('knows it when Fast and the model change together, with an answer on its way', () =>
  withFast(async (chat) => {
    await change(chat, 'model', 'sonnet')
    const first = chat.at.send('one').result
    await Promise.all([change(chat, 'fastMode', 'true'), change(chat, 'model', 'opus')])
    await first
    expect(await answered(chat, 'two')).toEqual({
      usual: USUAL,
      fast: { opus: 'claude-opus-5-5' },
      chat: FAST_OPUS
    })
  }))

it('learns nothing from an answer that starts while a change is not confirmed', async () => {
  const waiting = { ...session({ model: 'opus' }), settingsObservation: { pending: true } }
  noteClaudeAnswer('chat', waiting, 'claude-opus-4-6', { claude_code_version: '2.1.358' })
  await claudeVersionsKept()
  expect(await book.of('mark-one')).toEqual({ usual: {}, fast: {}, chats: {} })
})
