import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import { summaryKey } from '../../../shared/poe2/build/build-summary'
import {
  COMPANION_ATLAS_FILE,
  COMPANION_BUILD_FILE,
  COMPANION_PREFERENCES_FILE
} from '../../../shared/poe2/companion-choices'
import { learningQuestion } from '../../../shared/poe2/notebook/learning'
import { atlasWordsOf } from '../atlas-tools/asked-words'
import { ownWordsOf } from '../notebook/own-words'
import type { LiveTold } from '../../../shared/poe2/live/live-told'
import type { AcceptedSwap, Exchange } from '../../../shared/poe2/chat/carried-over'
import { carryOverReader } from '../chat/carry-over'
import { suggestedMark } from '../../../shared/poe2/notebook/suggested'
import { documentsDesk } from '../documents/documents-desk'
import { runDocumentTool, setDocuments } from '../documents/documents-door'
import type { DocumentsShelf, Shelved } from '../documents/documents-shelf'
import { noteWindow } from '../swap/swap-told'
import { createCompanionSession, MOST_AHEAD_MS } from './companion-session'

let folder: string
const session = (
  isBot = false,
  readPlan: (chat: string) => Promise<string | null> = async () => null,
  said: Record<string, readonly Exchange[]> = {},
  swaps: readonly AcceptedSwap[] = [],
  readLive: () => Promise<LiveTold | null> = async () => null
) => {
  const read = new Set<string>()
  let sends = 0
  let shortenedAt = 0
  const { mentions, instructions } = createCompanionSession(
    async () => null,
    () => isBot,
    () => folder,
    readPlan,
    carryOverReader({
      readSaid: async (chat) => {
        const exchanges = said[chat]
        if (!exchanges) {
          throw new Error('deleted')
        }
        return exchanges
      },
      readSwaps: async () => swaps
    }),
    readLive
  )
  return {
    shorten: () => {
      shortenedAt += 1
    },
    launched: (chat: string, forkedFrom?: AgentSessionRecord['forkedFrom'], getsThem = true) =>
      instructions({ sessionId: chat, providerHandleChain: [], forkedFrom }, folder, getsThem),
    read: async (chat: string, words: string, arrives = true, id = `m${(sends += 1)}`) => {
      const blocks = [{ type: 'text' as const, text: words }]
      const message = { kind: 'message' as const, role: 'user' as const, blocks }
      const ahead = await mentions(chat, message, {
        id,
        shortenedAt: async () => shortenedAt,
        wasRead: async (one) => {
          if (one === 'unknown') {
            throw new Error('the journal did not open')
          }
          return read.has(one)
        }
      })
      if (arrives) {
        read.add(id)
      }
      return ahead
    }
  }
}
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-atlas-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

async function save(point: string, atlasOpen: boolean): Promise<void> {
  const counts = { totalPoints: 1, pointsPlaced: 0, routePointsLeft: 0, pointsFreeAfterRoute: 1 }
  const tree = { tree: 1, name: point, ...counts, routeNext: [], canPropose: [] }
  const atlas = JSON.stringify({ kind: 'path-of-newbie-atlas', trees: [tree] })
  await writeFile(path.join(folder, COMPANION_ATLAS_FILE), atlas)
  await writeFile(
    path.join(folder, COMPANION_PREFERENCES_FILE),
    JSON.stringify({ atlas: summaryKey(atlas), atlasOpen })
  )
}

it('goes only with a message that speaks of the Atlas while its tab is closed', async () => {
  const { read, launched } = session()
  // Nothing saved: the campaign is not over, or there is no file.
  expect(await read('chat', 'my atlas?')).toBeNull()
  await save('first', false)
  await launched('chat')
  expect(await read('chat', 'which gem now?')).toBeNull()
  expect(await read('chat', 'E no Atlas, o que ponho?')).toContain('first')
  // Always the latest, and again when asked again.
  await save('second', false)
  const again = await read('chat', 'and now, in the ATLAS?')
  expect(again).toContain('second')
  expect(again).toContain('make_atlas_route')
  expect(await read('chat', 'atlas')).toContain('second')
  expect(await session(true).read('chat', 'atlas')).toBeNull()
})

it.each(['Incursion', 'Incursão', 'Temple', 'Templo'])(
  'goes with a message about %s',
  async (name) => {
    const { read, launched } = session()
    await save('Temple', false)
    await launched('chat')
    const words = `Monta a rota da árvore ${name}`
    const ahead = await read('chat', words)
    expect(ahead).toContain('only about that tree')
    expect(ahead).toContain('also called Incursion')
    expect(atlasWordsOf('chat')).toBe(words)
    await read('chat', 'x'.repeat(500))
    expect(atlasWordsOf('chat')).toBe('')
  }
)

it('goes once to each conversation while the tab is open and nothing changed', async () => {
  const { read, launched } = session()
  await save('first', true)
  await launched('chat')
  expect(await read('chat', 'what now?')).toContain('first')
  expect(await read('chat', 'thanks')).toBeNull()
  expect(await read('other', 'hello')).toContain('first')
  await save('second', true)
  expect(await read('chat', 'placed it', true, 'one')).toContain('second')
  // The same message is handed over again; another with the same words is not the same one.
  expect(await read('chat', 'placed it', true, 'one')).toContain('second')
  expect(await read('chat', 'placed it')).toBeNull()
  await launched('chat')
  expect(await read('chat', 'and now?')).toContain('second')
})

it('goes again with the next message when the one that had it never arrived', async () => {
  const { read, launched } = session()
  await save('first', true)
  await launched('chat')
  expect(await read('chat', 'what now?', false)).toContain('first')
  expect(await read('chat', 'are you there?', false)).toContain('first')
  expect(await read('chat', 'hello?')).toContain('first')
  expect(await read('chat', 'thanks')).toBeNull()
  expect(await read('chat', 'atlas', true, 'unknown')).toContain('first')
  expect(await read('chat', 'and now?')).toContain('first')
  // In doubt about which one it has, they go again.
  await save('second', true)
  expect(await read('chat', 'placed it', false)).toContain('second')
  await save('first', true)
  expect(await read('chat', 'took it out')).toContain('first')
})

it('never goes on with a conversation from before a "forget me"', async () => {
  const { launched } = session()
  await writeFile(
    path.join(folder, COMPANION_PREFERENCES_FILE),
    JSON.stringify({ forgets: 1, chats: { old: 'pt|safe|none', fresh: 'pt|safe|none|forgot-1' } })
  )
  const past = { forkedFrom: { sessionId: 'before' } } as AgentSessionRecord
  await expect(launched('old', past.forkedFrom)).rejects.toThrow('asked to be forgotten')
  expect(await launched('fresh', past.forkedFrom)).toContain('Path of Exile 2')
  expect(await launched('old')).toContain('Path of Exile 2')
})

it('tells of the plan of small steps once, and again whenever it changes', async () => {
  let plan: string | null = null
  const { read, launched } = session(false, async (chat) => (chat === 'chat' ? plan : null))
  expect(await read('chat', 'what do I improve?')).toBeNull()
  plan = 'three steps'
  expect(await read('chat', 'explain it', false)).toContain('three steps')
  expect(await read('chat', 'explain it')).toContain('three steps')
  expect(await read('chat', 'thanks')).toBeNull()
  expect(await read('other', 'hello')).toBeNull()
  plan = 'one accepted'
  expect(await read('chat', 'and the next?')).toContain('one accepted')
  await launched('chat')
  expect(await read('chat', 'and now?')).toContain('one accepted')
  expect(await session(true, async () => plan).read('chat', 'hi')).toBeNull()
})

it('tells of the character only what the AI does not know yet', async () => {
  const told = (level: number, points: number): LiveTold => ({
    character: `{"level":${level}}`,
    points: `{"spent":${points}}`,
    items: '"none"',
    numbers: '{}',
    target: '{}',
    assumed: '{}',
    others: '[]',
    maps: '[]'
  })
  let now: LiveTold | null = null
  const readLive = async (): Promise<LiveTold | null> => now
  const { read, launched } = session(false, undefined, undefined, undefined, readLive)
  expect(await read('chat', 'hi')).toBeNull()
  now = told(5, 4)
  expect(await read('chat', 'what now?')).toContain('"character":{"level":5}')
  expect(await read('chat', 'thanks')).toBeNull()
  now = told(6, 4)
  const update = await read('chat', 'and now?', false)
  expect(update).toContain('<character-now>{"now":{"character":{"level":6}}}</character-now>')
  // That one never arrived: what was in it goes again, with what is new.
  now = told(6, 5)
  const both = '{"now":{"character":{"level":6},"points":{"spent":5}}}'
  expect(await read('chat', 'hello?', false)).toContain(both)
  // Back to what it was, but nobody knows whether the AI heard the other.
  now = told(5, 4)
  const back = '{"now":{"character":{"level":5},"points":{"spent":4}}}'
  expect(await read('chat', 'still there?')).toContain(back)
  expect(await read('chat', 'ok')).toBeNull()
  // Another conversation, or the same one begun again, knows nothing.
  expect(await read('other', 'hi')).toContain('"assumed"')
  await launched('chat')
  expect(await read('chat', 'and now?')).toContain('"items":"none"')
  expect(
    await session(true, undefined, undefined, undefined, readLive).read('chat', 'hi')
  ).toBeNull()
})

const GOING_ON = { sessionId: 'before' } as AgentSessionRecord['forkedFrom']
const choose = (choices: object): Promise<void> =>
  writeFile(path.join(folder, COMPANION_PREFERENCES_FILE), JSON.stringify(choices))

it('tells a conversation that goes on of another language, spoilers or build, once', async () => {
  const { read, launched } = session()
  await choose({ language: 'pt', spoilers: false, character: 'none' })
  await launched('chat')
  expect(await read('chat', 'oi')).toBeNull()

  await choose({ language: 'en', spoilers: false, character: 'none' })
  expect(await read('chat', 'hi', false)).toContain('Always answer in English')
  expect(await read('chat', 'hi')).toContain('No spoilers')
  expect(await read('chat', 'thanks')).toBeNull()

  const summary = JSON.stringify({ kind: 'path-of-newbie-build', level: 41 })
  const build = { language: 'en', character: 'build', build: summaryKey(summary) }
  // The choices are saved before the build's own file: nothing wrong is said in between.
  await choose(build)
  expect(await read('chat', 'and my build?')).toBeNull()
  await writeFile(path.join(folder, COMPANION_BUILD_FILE), summary)
  expect(await read('chat', 'and now?')).toContain('"level":41')
  expect(await read('chat', 'thanks')).toBeNull()

  // An AI that keeps its first instructions is told again after it starts again.
  await launched('chat', GOING_ON, false)
  expect(await read('chat', 'back')).toContain('"level":41')
  await launched('chat', GOING_ON, true)
  expect(await read('chat', 'back')).toBeNull()
})

it('tells the plan, the swaps and what to remember again after a summary, once', async () => {
  const said = { chat: [{ preview: 'Lembra que eu jogo sem minions.', reply: 'Certo.' }] }
  const swaps = [{ out: ['Iron Ring'], in: ['Gold Ring'] }]
  const { read, launched, shorten } = session(false, async () => 'three steps', said, swaps)
  await choose({ language: 'pt' })
  await launched('chat')
  expect(await read('chat', 'o que melhoro?')).toBe('three steps')
  expect(await read('chat', 'e agora?')).toBeNull()

  shorten()
  const ahead = await read('chat', 'e o passo 2?', false)
  for (const kept of ['Always answer in Brazilian', 'three steps', 'sem minions', 'Gold Ring']) {
    expect(ahead).toContain(kept)
  }
  expect(await read('chat', 'e o passo 2?')).toContain('sem minions')
  expect(await read('chat', 'valeu')).toBeNull()
})

it('tells of each card that failed, once, whatever the reason and the summary', async () => {
  const { read, launched, shorten } = session()
  await launched('failing')
  noteWindow('local:failing/answer-1', 'many')
  expect(await read('failing', 'oi')).toContain('more than one swap')
  expect(await read('failing', 'e agora?')).toBeNull()
  noteWindow('local:failing/answer-2', 'many')
  expect(await read('failing', 'de novo')).toContain('more than one swap')

  shorten()
  expect(await read('failing', 'e agora?')).toBeNull()
  await launched('failing', GOING_ON)
  expect(await read('failing', 'voltei')).toBeNull()
  noteWindow('local:failing/answer-3', 'no-item-text')
  expect(await read('failing', 'e esse?')).toContain('press Ctrl+C')
})

it('starts a conversation from the one before it, except what cannot be repeated', async () => {
  const said = {
    first: [{ preview: 'Não esquece: tenho pouco dinheiro.', reply: 'Combinado.' }],
    second: [{ preview: 'Qual anel?', reply: 'O de vida.' }],
    heard: [{ preview: 'Quem é o chefe?', reply: 'Um nome secreto.' }]
  }
  const chats = { first: 'pt|safe|none', second: 'pt|safe|none', heard: 'pt|spoilers|none' }
  await choose({ chats, chatFollows: { new: 'second', second: 'first', other: 'heard' } })
  const { read, launched } = session(false, async () => null, said)
  await launched('new')
  const ahead = await read('new', 'e a bota?')
  expect(ahead).toContain('O de vida.')
  expect(ahead).toContain('asked-to-remember')
  expect(ahead?.indexOf('Combinado')).toBeLessThan(ahead?.indexOf('Qual anel') ?? 0)
  expect(await read('new', 'valeu')).toBeNull()

  await launched('other')
  expect(await read('other', 'oi')).toBeNull()
})

it('tells every conversation of the notebook, once, and of what was erased from it', async () => {
  const keep = (notes?: readonly string[]) =>
    writeFile(path.join(folder, COMPANION_PREFERENCES_FILE), JSON.stringify({ notes }))
  const said = {
    old: [{ preview: 'Lembre que eu jogo sem minions.' }, { preview: 'Lembre que odeio gelo.' }]
  }
  const { read, launched, shorten } = session(false, async () => null, said)
  await keep(['jogo sem minions', 'odeio gelo'])
  expect(await launched('new')).toContain('odeio gelo')
  expect((await read('new', 'oi')) ?? '').not.toContain('odeio gelo')
  // One that was already going on hears of it too.
  expect(await read('old', 'oi')).toContain('odeio gelo')
  expect((await read('old', 'e agora?')) ?? '').not.toContain('odeio gelo')
  await keep(['jogo sem minions'])
  const corrected = await read('old', 'e agora?')
  // Only what changed: the AI has the others.
  expect(corrected).toContain('"gone":[')
  expect(corrected).not.toContain('jogo sem minions')
  expect(corrected).not.toContain('odeio gelo')
  // A summary brings the notebook back, never what was erased from it.
  shorten()
  const again = await read('old', 'e agora?')
  expect(again).toContain('jogo sem minions')
  expect(again).not.toContain('odeio gelo')
  await keep([])
  expect(await read('old', 'e agora?')).toContain('is empty')
  expect(await launched('begins')).not.toContain('The notebook of the player')
})

it('hands old conversations over alone, and hears nothing in them', async () => {
  await writeFile(
    path.join(folder, COMPANION_PREFERENCES_FILE),
    JSON.stringify({ notes: ['odeio gelo'] })
  )
  const { read } = session()
  expect(await read('learns', learningQuestion(['gosto de arco']))).toBeNull()
  expect(ownWordsOf('learns')).toBeNull()
  await read('heard', 'gosto de arco')
  expect(ownWordsOf('heard')?.said).toEqual(['gosto de arco'])
})

it('takes nothing as the words of the person from a suggestion sent as it came', async () => {
  const taken = 'prefiro botas com velocidade'
  await writeFile(
    path.join(folder, COMPANION_PREFERENCES_FILE),
    JSON.stringify({ notes: ['odeio gelo'], suggested: [suggestedMark(taken)] })
  )
  const { read } = session()
  // Everything else about the message goes on as with any other.
  expect(await read('took', taken)).toContain('odeio gelo')
  expect(ownWordsOf('took')).toMatchObject({ said: [''], isAsked: false, isChange: false })
  await read('took', `${taken} e vida`)
  expect(ownWordsOf('took')?.said).toEqual(['', `${taken} e vida`])
})

it('lets the message go when something it would take never comes, and takes it with the next one', async () => {
  await save('a point', true)
  let plan = new Promise<string>(() => {})
  const { read, launched } = session(false, () => plan)
  await launched('chat')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    const first = read('chat', 'my atlas?')
    let isGone = false
    void first.then(() => (isGone = true))
    // The files are read outside these timers.
    await delay(100)
    await vi.advanceTimersByTimeAsync(MOST_AHEAD_MS - 1)
    expect(isGone).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await first).toContain('a point')
  } finally {
    vi.useRealTimers()
  }
  plan = Promise.resolve('the plan')
  expect(await read('chat', 'and now?')).toContain('the plan')
}, 3_000)

it('lets the message go when the pages never open, and still knows what it asked of them', async () => {
  const id = 'doc-0000000a'
  const page = { id, text: '[pagina] Guia\n[passos]\n- A', state: 'ready', chat: 'chat' } as const
  let open = (_pages: readonly Shelved[]): void => {}
  const shelf: DocumentsShelf = {
    all: () => new Promise((resolve) => (open = resolve)),
    put: async () => {},
    eraseCopies: async () => {},
    drop: async () => {},
    forget: async () => {}
  }
  setDocuments(documentsDesk({ shelf, spoilers: async () => false, tell: () => {} }))
  const { read, launched } = session()
  await launched('chat')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    const first = read('chat', 'Exclui o documento “Guia”')
    await delay(100)
    await vi.advanceTimersByTimeAsync(MOST_AHEAD_MS)
    expect(await first).toBeNull()
    const removing = runDocumentTool({ action: 'remove', id }, 'chat')
    open([{ ...page, madeAt: '2026-01-05T12:00:00.000Z' }])
    expect((await removing).text).toContain('DELETED.')
  } finally {
    vi.useRealTimers()
    setDocuments(null)
  }
}, 3_000)
