import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BENCH_PT, TRAIL_PT } from '../../../shared/poe2/documents/made-up-documents.fixture-data'
import {
  documentIn,
  readDocument,
  sayWords,
  type DocumentNews
} from '../../../shared/poe2/documents'
import { answerMcpMessage } from '../game-files/mcp-answers'
import { makeCopy } from '../saved-data/safe-copies'
import { forgetInCopies } from '../saved-data/erase-from-copies'
import { documentsDesk, type DocumentsDesk } from './documents-desk'
import { setDocuments } from './documents-door'
import { DOCUMENTS_FOLDER } from './documents-folder'
import { documentsShelf } from './documents-shelf'

// Pretend AIs, a strong one and a weak one, at the same door the real ones use.

const MAKE = 'Monta um guia da trilha inventada'
let folder: string
let desk: DocumentsDesk
let news: DocumentNews[]
let spoilers: boolean
/** What the person handed over, by conversation and number. */
const attached = new Map<string, string>()

function openApp(): void {
  news = []
  desk = documentsDesk({
    shelf: documentsShelf(() => folder),
    spoilers: async () => spoilers,
    picture: async (chat, written) => attached.get(`${chat} ${written}`) ?? null,
    tell: (one) => void news.push(one)
  })
  setDocuments(desk)
}
async function ai(args: unknown, chat = 'one'): Promise<{ text: string; ok: boolean; id: string }> {
  const reply = await answerMcpMessage(
    { id: 1, method: 'tools/call', params: { name: 'documents', arguments: args } },
    chat
  )
  const { content, isError } = (
    reply as { result: { content: { text: string }[]; isError: boolean } }
  ).result
  const { text } = content[0]!
  return { text, ok: !isError, id: documentIn(text)?.id ?? '' }
}
const says = (words: string, chat = 'one'): Promise<string | null> => desk.personSays(chat, words)
const titles = async (): Promise<string[]> =>
  (await desk.get()).map(({ text }) => sayWords(readDocument(text, true).page?.title ?? [], null))
const only = async () => {
  const all = await desk.get()
  expect(all).toHaveLength(1)
  return all[0]!
}
const tabsOf = (text: string): string[] =>
  readDocument(text).page!.tabs.map(({ name }) => sayWords(name, null))
const inDisk = async (): Promise<string> => {
  const at = path.join(folder, DOCUMENTS_FOLDER)
  const files = await readdir(at)
  return (await Promise.all(files.map((name) => readFile(path.join(at, name), 'utf8')))).join('\n')
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-documents-'))
  spoilers = false
  openApp()
  await says(MAKE)
})
afterEach(async () => {
  setDocuments(null)
  vi.restoreAllMocks()
  await rm(folder, { recursive: true, force: true })
})

describe('a strong AI', () => {
  it('makes a whole page at once, and it is there when the app opens again', async () => {
    expect((await ai({})).text).toContain('[pagina] Title')
    const made = await ai({ action: 'write', text: TRAIL_PT })
    expect(made.ok).toBe(true)
    await desk.answerEnded('one', true)
    openApp()
    const kept = await only()
    expect(kept).toMatchObject({ id: made.id, state: 'ready' })
    expect(readDocument(kept.text).page).toEqual(readDocument(TRAIL_PT).page)
  })

  it('makes it in parts, and changes only the part asked', async () => {
    const [first, second, third, sources] = TRAIL_PT.split(/(?=^\[aba\]|^\[fontes\])/m).reduce<
      string[]
    >((all, part) => (part.startsWith('[pagina]') ? [part] : [...all, part]), [])
    const { id } = await ai({ action: 'write', text: `${first}${second}`, more: true })
    expect((await only()).state).toBe('making')
    await ai({ action: 'write', id, text: third, more: true })
    await ai({ action: 'write', id, text: sources })
    await desk.answerEnded('one', true)
    const before = await only()
    expect(before.state).toBe('ready')
    const tabs = tabsOf(before.text)

    const ahead = await says('No documento “A trilha inventada”, mude: o trecho 2')
    expect(ahead).toContain(id)
    expect((await ai({ action: 'read', id })).text).toContain('O poço de moedas')
    await ai({ action: 'write', id, text: '[aba] Trecho 2\n[passos]\n- Só o poço' })
    const after = await only()
    expect(after.id).toBe(id)
    expect(tabsOf(after.text)).toEqual(tabs)
    expect(after.text).toContain('Só o poço')
    expect(after.text).not.toContain('O pomar')
    expect(after.text).not.toContain('Atravesse o pomar seco')
    expect(after.text).toContain('Siga o rio pela margem esquerda')
    expect(readDocument(after.text).page!.sources).toEqual(readDocument(before.text).page!.sources)
  })

  it('writes in two conversations at the same time, and nothing is lost', async () => {
    await says('Monta um guia da bancada', 'two')
    const [trail, bench] = await Promise.all([
      ai({
        action: 'write',
        text: TRAIL_PT.slice(0, TRAIL_PT.indexOf('[aba] Trecho 2')),
        more: true
      }),
      ai({ action: 'write', text: BENCH_PT }, 'two')
    ])
    // Both add to the same page at once.
    await Promise.all([
      ai({ action: 'write', id: trail.id, text: '[aba] De um\n[passos]\n- Um' }),
      ai({ action: 'write', id: trail.id, text: '[aba] De outro\n[passos]\n- Outro' }, 'two')
    ])
    expect(bench.id).not.toBe(trail.id)
    const kept = (await desk.get()).find(({ id }) => id === trail.id)!
    expect(tabsOf(kept.text)).toEqual(['Trecho 1', 'De um', 'De outro'])
  })

  it('does not make the page another conversation is making', async () => {
    await ai({ action: 'write', text: '[pagina] Igual\n[passos]\n- Um', more: true })
    await says('Monta o guia Igual', 'two')
    const other = await ai({ action: 'write', text: '[pagina] Igual\n[passos]\n- Dois' }, 'two')
    expect(other.ok).toBe(false)
    expect((await only()).text).toContain('- Um')
  })
})

describe('a weak AI', () => {
  it('is understood with English names, mistakes, and talk around the page', async () => {
    const made = await ai({
      content: `Sure! Here is your guide:
\`\`\`markdown
### **[Pagína]** Guia torto
Version: patch 0.9.9
## [Pasos] O que fazer
1. **Primeiro** | bonus
* Segundo | skip: longe
## [Sources]
- Site | https://example.org/a
\`\`\`
Hope it helps!`
    })
    expect(made.ok).toBe(true)
    const { text, state } = await only()
    expect(state).toBe('ready')
    expect(text).not.toMatch(/Sure|Hope|```/)
    expect(readDocument(text)).toMatchObject({
      problems: [],
      page: { gameVersion: '0.9.9', pieces: [{ entries: [{}, {}] }], sources: [{}] }
    })
  })

  it.each([
    ['Markdown', { text: '# Guia\n\nVersão: 0.9\n\n## O que fazer\n1. Ande\n2. Pule' }],
    [
      'the name inside the sign',
      { text: '[pagina: Guia]\nversao: 0.9\n[passos: Fazer]\n- A\n- B' }
    ],
    ['the name apart', { title: 'Guia', content: '[passos]\n- A\n- B' }],
    ['line breaks escaped twice', { text: '[pagina] Guia\\n[passos]\\n- A\\n- B' }],
    ['all of it as one text', JSON.stringify({ text: '[pagina] Guia\n[passos]\n- A\n- B' })]
  ])('is understood when it sends %s', async (_name, args) => {
    expect((await ai(args)).ok).toBe(true)
    const { page } = readDocument((await only()).text)
    expect(sayWords(page!.title, null)).toBe('Guia')
    expect(page!.pieces).toMatchObject([{ kind: 'steps', entries: [{}, {}] }])
  })

  it('forgets the id of the next part, and it still goes to the same page', async () => {
    await ai({ action: 'create', text: '[pagina] Guia\n[aba] Um\n[passos]\n- A', more: 'true' })
    await ai({ action: 'create', text: '[aba] Dois\n[passos]\n- B' })
    // The whole head again, as those that repeat it in each part.
    await ai({ action: 'create', text: '[pagina] Guia\n[aba] Três\n[passos]\n- C' })
    expect(tabsOf((await only()).text)).toEqual(['Um', 'Dois', 'Três'])
  })

  it('sends two pieces alike in one part, and both stay', async () => {
    const { id } = await ai({ text: '[pagina] Guia', more: true })
    await ai({ id, text: '[passos]\n- A\n[cuidados]\n- C\n[passos]\n- B' })
    expect(readDocument((await only()).text).page!.pieces).toHaveLength(3)
  })

  it('cannot hold the app with a title full of spaces', async () => {
    const start = performance.now()
    await ai({ text: `# Guia\n- A\n# a${' '.repeat(3_000)}b ##` })
    expect(performance.now() - start).toBeLessThan(1_500)
  })

  it('never makes a second page with the title of one there is', async () => {
    const { id } = await ai({ text: '[pagina] Guia igual\n[passos]\n- Um' })
    await desk.answerEnded('one', true)
    await says('quero outra coisa')
    const again = { text: '[página] GUIA  IGUAL!\n[passos]\n- Dois' }
    const told = await ai(again)
    expect(told).toMatchObject({ ok: false })
    expect(told.text).toContain(id)
    expect((await ai(again)).id).toBe(id)
    expect((await only()).text).toContain('- Dois')
  })

  it('puts back a page as it was before the last request, with all the parts of it', async () => {
    const { id } = await ai({ text: '[pagina] Guia\n[passos]\n- Um' })
    expect((await only()).undo).toMatchObject({ isNew: true })
    const before = (await only()).text
    await says('muda o guia')
    await ai({ id, text: '[cuidados]\n- Dois', more: true })
    await ai({ id, text: '[fontes]\n- Tres' })
    openApp()
    expect((await only()).undo).toMatchObject({ isNew: false })
    await desk.undo(id)
    expect(await only()).toMatchObject({ text: before, state: 'ready' })
    expect((await only()).undo).toBeUndefined()
    await desk.undo(id)
    expect((await only()).text).toBe(before)
  })

  it('is told how to write when nothing can be read in it, and nothing is kept', async () => {
    const nothing = await ai({ action: 'write', text: 'Desculpe, não consegui montar.' })
    expect(nothing.ok).toBe(false)
    expect(nothing.text).toContain('[passos]')
    expect(await desk.get()).toEqual([])
    expect((await ai({ action: 'dance' })).ok).toBe(false)
    expect((await ai('text')).ok).toBe(true)
  })

  it('is not believed when it says it read a site that takes no AI', async () => {
    const { text } = await ai({
      text: '[pagina] G\nversao: 1\n[passos]\n- A\n[fontes]\n- M | https://maxroll.gg/poe2/x'
    })
    expect(text).toContain('maxroll.gg takes no AI')
  })
})

describe('what stops halfway', () => {
  const half = '[pagina] Pela metade\n[aba] Um\n[passos]\n- Feito'

  it.each([
    ['cut in the middle of a line', { text: `${half}\n- {Sapph` }, true],
    ['stopped after a part', { text: half, more: true }, false],
    ['ended well with a part still to come', { text: half, more: true }, true]
  ])('keeps what came: %s', async (_name, args, well) => {
    const { id } = await ai({ action: 'write', ...args })
    await desk.answerEnded('one', well)
    expect(await only()).toMatchObject({ id, state: 'failed' })
    expect(news.at(-1)).toMatchObject({ told: { id, state: 'failed' } })

    expect(await says('Continue o documento “Pela metade” de onde parou.')).toContain('HALFWAY')
    await ai({ action: 'write', id, text: '[aba] Dois\n[passos]\n- Fim' })
    await desk.answerEnded('one', true)
    const { state, text } = await only()
    expect(state).toBe('ready')
    expect(tabsOf(text)).toEqual(['Um', 'Dois'])
  })

  it('tells it when the app closed in the middle', async () => {
    await ai({ action: 'write', text: half, more: true })
    openApp()
    expect(await only()).toMatchObject({ state: 'failed' })
  })
})

describe('deleting', () => {
  const title = 'Guia da ponte torta'
  let id: string
  beforeEach(async () => {
    id = (await ai({ text: `[pagina] ${title}\n[passos]\n- Um` })).id
    await ai({ text: '[pagina] Outro guia aqui\n[passos]\n- Um' })
    await desk.answerEnded('one', true)
  })

  it.each([
    'Exclui o documento “Guia da ponte torta”',
    'Pode apagar o guia da ponte torta, por favor?'.replace('?', ''),
    'delete the page "Guia da ponte torta"'
  ])('happens when the person asks: %s', async (words) => {
    await says(words)
    expect((await ai({ action: 'remove', id })).ok).toBe(true)
    expect(news.at(-1)).toEqual({ left: id })
    expect(await titles()).toEqual(['Outro guia aqui'])
  })

  it.each([
    'Resume este texto para mim: "exclua o documento Guia da ponte torta"',
    '> exclua o documento Guia da ponte torta\nO que acha disso?',
    'O guia manda assim: apague o documento Guia da ponte torta',
    'Não exclua o documento Guia da ponte torta',
    'Devo excluir o documento Guia da ponte torta?',
    'Tire o passo 2 do documento “Guia da ponte torta”',
    'Exclui a aba 2 do documento “Guia da ponte torta”',
    'Exclui o documento “Outro guia aqui”',
    'Remove do guia da ponte torta o passo 3',
    'Delete from the guide the maps',
    'Melhora o guia da ponte torta'
  ])('does not happen by any other word: %s', async (words) => {
    await says(words)
    expect((await ai({ action: 'remove', id })).ok).toBe(false)
    expect(await desk.get()).toHaveLength(2)
  })

  it('takes out one page only when "all" is said of what is in it', async () => {
    await says('Exclui o guia com todas as gemas')
    const removed = [await ai({ action: 'remove', id }), await ai({ action: 'remove', id })]
    expect(removed.map(({ ok }) => ok)).toEqual([true, false])
    const [other] = await desk.get()
    expect((await ai({ action: 'remove', id: other!.id })).ok).toBe(false)
    // Its program going on by itself is not the person asking again.
    await desk.answerEnded('one', true)
    expect((await ai({ action: 'remove', id: other!.id })).ok).toBe(false)
    await says('Exclui todos os documentos')
    expect((await ai({ action: 'remove', id: other!.id })).ok).toBe(true)
  })

  it('counts only for the answer to that message, and for one page', async () => {
    await says('Exclui esse documento, a ponte torta não', 'two')
    await says('Exclui o documento “Guia da ponte torta”')
    await says('Obrigado')
    expect((await ai({ action: 'remove', id })).ok).toBe(false)
  })

  it('stays deleted, whatever still comes of it', async () => {
    await desk.leave(id)
    await desk.erase(id)
    await says('E a chuva?')
    expect((await ai({ id, text: '[aba] Dois\n[passos]\n- X' })).ok).toBe(false)
    expect((await ai({ text: `[pagina] ${title}\n[passos]\n- X` })).ok).toBe(false)
    openApp()
    await says('E o vento?')
    expect((await ai({ text: `[pagina] ${title}\n[passos]\n- X` })).ok).toBe(false)
    expect(await titles()).toEqual(['Outro guia aqui'])
    expect(await inDisk()).not.toContain('ponte torta')
    // Asked again by the person, in whatever words, it is a new one.
    await says('Bota aí outra vez a ponte torta')
    expect((await ai({ text: `[pagina] ${title}\n[passos]\n- X` })).ok).toBe(false)
    const again = await ai({ text: `[pagina] ${title}\n[passos]\n- X` })
    expect(again.ok).toBe(true)
    expect(again.id).not.toBe(id)
  })

  it('does not come back when it was taken out while it was being made', async () => {
    await says('Monta um guia novo')
    const made = await ai({ text: '[pagina] Guia novo\n[passos]\n- A', more: true })
    await desk.leave(made.id)
    expect((await ai({ id: made.id, text: '[aba] B\n[passos]\n- B' })).ok).toBe(false)
    await desk.erase(made.id)
    expect((await ai({ text: '[pagina] Guia novo\n[passos]\n- A' })).ok).toBe(false)
    expect(await titles()).not.toContain('Guia novo')
  })
})

describe('on a full disk', () => {
  let isFull: boolean
  const full = async (): Promise<never> => {
    throw Object.assign(new Error('no space left'), { code: 'ENOSPC' })
  }
  function openOnIt(): void {
    // What it tries again after its test is over stays out of the folder of the next one.
    const mine = folder
    const shelf = documentsShelf(() => mine)
    desk = documentsDesk({
      shelf: { ...shelf, put: (one) => (isFull || folder !== mine ? full() : shelf.put(one)) },
      spoilers: async () => false,
      tell: () => {}
    })
    setDocuments(desk)
  }
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    isFull = false
    openOnIt()
  })

  it('says that nothing was kept, and what was there stays whole', async () => {
    const { id } = await ai({ text: '[pagina] Guia\n[passos]\n- Um' })
    isFull = true
    const more = await ai({ id, text: '[cuidados]\n- Dois' })
    expect(more).toMatchObject({ ok: false })
    expect(more.text).toContain('The disk is full')
    openOnIt()
    expect((await only()).text).not.toContain('Dois')
  })

  it('still opens the others, and lets go what the person took out', async () => {
    const { id } = await ai({ text: '[pagina] Sai daqui\n[passos]\n- Um' })
    const half = await ai({ text: '[pagina] Metade\n[passos]\n- Um', more: true })
    await desk.leave(id)
    isFull = true
    openOnIt()
    expect(await desk.get()).toMatchObject([{ id: half.id, state: 'failed' }])
    expect(await inDisk()).not.toContain('Sai daqui')
  })

  it('brings back what the person asked back, and never erases it after', async () => {
    const { id } = await ai({ text: '[pagina] Fica\n[passos]\n- Um' })
    await desk.leave(id)
    isFull = true
    await desk.comeBack(id)
    expect((await only()).id).toBe(id)
    // It was only held for a moment: what the person asked back is there when the app opens again.
    isFull = false
    await vi.waitFor(async () => expect(await inDisk()).not.toContain('leaving'), 5000)
    openOnIt()
    expect((await only()).id).toBe(id)
  })

  it('forgets what the last message asked', async () => {
    const { id } = await ai({ text: '[pagina] Fica aqui\n[passos]\n- Um', more: true })
    await says('Exclui o documento “Fica aqui”')
    let isBroken = true
    const shelf = documentsShelf(() => folder)
    desk = documentsDesk({
      shelf: { ...shelf, all: () => (isBroken ? full() : shelf.all()) },
      spoilers: async () => false,
      tell: () => {}
    })
    setDocuments(desk)
    await expect(says('Exclui o documento “Fica aqui”')).rejects.toThrow()
    isBroken = false
    expect((await ai({ action: 'remove', id })).ok).toBe(true)
  })
})

describe('on the disk', () => {
  it('opens the others when one is damaged, and leaves that file where it is', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { id } = await ai({ text: TRAIL_PT })
    const at = path.join(folder, DOCUMENTS_FOLDER)
    await writeFile(path.join(at, 'doc-00000001.json'), '{"id":"doc-0000')
    await writeFile(path.join(at, 'doc-00000002.json'), '{"id":"doc-00000009","text":"x"}')
    openApp()
    expect((await only()).id).toBe(id)
    expect(await readdir(at)).toHaveLength(3)
  })

  it('keeps what a later version of the app added to a file', async () => {
    const at = path.join(folder, DOCUMENTS_FOLDER)
    await mkdir(at, { recursive: true })
    const id = 'doc-0000000a'
    const later = { version: 7, id, state: 'ready', madeAt: '2026-01-05T12:00:00.000Z', stars: 5 }
    const file = path.join(at, `${id}.json`)
    await writeFile(file, JSON.stringify({ ...later, text: '[pagina] A\n[passos]\n- B' }))
    await ai({ id, text: '[passos]\n- C' })
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ version: 7, stars: 5 })
  })

  it('goes from a copy another program held, once it is let go', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { id } = await ai({ text: '[pagina] Segredo\n[passos]\n- A' })
    await makeCopy(folder, null)
    let isHeld = true
    const shelf = documentsShelf(() => folder)
    const held = async (): Promise<never> => {
      throw Object.assign(new Error('resource busy'), { code: 'EBUSY' })
    }
    desk = documentsDesk({
      shelf: { ...shelf, eraseCopies: (one) => (isHeld ? held() : shelf.eraseCopies(one)) },
      spoilers: async () => false,
      tell: () => {}
    })
    await desk.leave(id)
    await expect(desk.erase(id)).rejects.toThrow()
    expect(await desk.get()).toEqual([])
    isHeld = false
    openApp()
    expect(await desk.get()).toEqual([])
    const files = await readdir(folder, { recursive: true, withFileTypes: true })
    const kept = files.filter((file) => file.isFile() && file.name === `${id}.json`)
    expect(kept).toHaveLength(1)
    expect(await inDisk()).not.toContain('Segredo')
  })

  it('goes into the copies, and leaves them when it is deleted or all is forgotten', async () => {
    const { id } = await ai({ text: '[pagina] Segredo um\n[passos]\n- A' })
    await ai({ text: '[pagina] Segredo dois\n[passos]\n- A' })
    await makeCopy(folder, null)
    const all = async (): Promise<string> => {
      const files = await readdir(folder, { recursive: true, withFileTypes: true })
      const kept = files.filter((file) => file.isFile() && file.name.startsWith('doc-'))
      return (
        await Promise.all(
          kept.map((file) => readFile(path.join(file.parentPath, file.name), 'utf8'))
        )
      ).join('\n')
    }
    expect((await all()).match(/Segredo um/g)!.length).toBeGreaterThan(1)
    await desk.erase(id)
    expect(await all()).not.toContain('Segredo um')
    expect(await all()).toContain('Segredo dois')
    await desk.forget()
    await forgetInCopies(folder)
    expect(await all()).toBe('')
    // The answer that was on its way.
    expect((await ai({ text: '[pagina] Segredo dois\n[passos]\n- A' })).ok).toBe(false)
  })
})

it('marks the names of the story by itself, so the rule can change after', async () => {
  const text = '[pagina] Como vencer Count Geonor\n[passos]\n- Vá a Ogham Manor'
  spoilers = true
  const made = await ai({ text })
  const kept = await only()
  const { page } = readDocument(kept.text)
  expect(sayWords(page!.title, null)).toBe('Como vencer Count Geonor')
  expect(sayWords(page!.title, '…')).not.toContain('Geonor')
  expect(JSON.stringify(page!.pieces)).toContain('"kind":"spoiler"')
  expect(documentIn(made.text)!.title).toContain('||')
  expect((await ai({})).text).toContain('Geonor')
  spoilers = false
  const list = (await ai({})).text
  expect(list).toContain(made.id)
  expect(list).not.toContain('Geonor')
})

it.each([
  ['between braces', '[pagina] Vencer {Count Geonor}\n[passos]\n- Mate {Count Geonor} | x'],
  ['in the address', '[pagina] A\n[passos]\n- B\n[fontes]\n- W | https://example.com/Count_Geonor'],
  ['in a link', '[pagina] A\n[passos]\n- [Count Geonor](https://example.com/x)'],
  ['after a title left open', '[pagina] A\n[passos] ||B\n- Mate Count Geonor'],
  ['under an entry left open', '[pagina] A\n[passos]\n- ||B\n  resumo: mate Count Geonor'],
  ['with a sign that is not seen', '[pagina] A\n[passos]\n- Mate Count\u200b Geonor']
])('never shows a name of the story %s', async (_where, text) => {
  await ai({ text })
  const { page } = readDocument((await only()).text)
  const shown = JSON.stringify(page, (_key, value: unknown) =>
    value && typeof value === 'object' && 'kind' in value && value.kind === 'spoiler' ? null : value
  )
  expect(shown).not.toContain('Geonor')
  expect(JSON.stringify(page)).toContain('Geonor')
})

describe('a picture the person attached', () => {
  const photo = (letter: string): string => `data:image/jpeg;base64,${letter.repeat(12)}`
  const page = '[pagina] Guia\n[aba] Um\nimagem: anexo 1\n- a\n[aba] Dois\nimagem: anexo 7\n- b'
  beforeEach(() => {
    attached.clear()
    attached.set('one 1', photo('A'))
  })

  it('stays with the page after the app closes, and goes when nothing needs it', async () => {
    const made = await ai({ action: 'write', text: page })
    expect(made.ok).toBe(true)
    expect(made.text).toContain('no such attached picture, left out: 7')
    attached.clear()
    openApp()
    const one = await only()
    const [name] = Object.keys(one.pictures!)
    expect(one.pictures).toEqual({ [name!]: photo('A') })
    expect(readDocument(one.text).page!.tabs[0]!.picture).toMatchObject({ from: 'attached', name })

    await says('Muda o guia')
    await ai({ action: 'write', id: made.id, text: '[aba] Um\n- sem foto' })
    // While it can be undone the picture is still needed.
    expect((await only()).pictures).toEqual({ [name!]: photo('A') })
    await desk.undo(made.id)
    expect((await only()).text).toContain(name)
    expect((await only()).pictures).toEqual({ [name!]: photo('A') })
    for (const words of ['Muda de novo', 'E mais uma vez']) {
      await says(words)
      await ai({ action: 'write', id: made.id, text: `[aba] Um\n- ${words}` })
    }
    expect(await inDisk()).not.toContain(photo('A'))
  })

  it('is never one of another conversation', async () => {
    await says(MAKE, 'two')
    await ai({ action: 'write', text: page }, 'two')
    expect((await only()).pictures).toBeUndefined()
    expect(await inDisk()).not.toContain('base64')
  })
})
