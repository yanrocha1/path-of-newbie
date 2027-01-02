import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { deflateSync } from 'node:zlib'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { formatNativeChatFileReference } from '../../../shared/native-chat/input/composer/agent-image-paste'
import type { KeptAttachment } from '../../../shared/poe2/attachments'
import { AgentSessionAttachmentStore } from '../../native-chat/agent-session-attachments/agent-session-attachment-store'
import { parseAgentSessionAttachmentStorePath } from '../../native-chat/agent-session-attachments/agent-session-attachment-references'
import { BuildReader } from '../build/build-reader'
import { CONTAGION, GAME } from '../build/pretend-game.test-support'
import { AttachmentDesk } from './attachment-desk'

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build className="Witch" ascendClassName="Lich" level="42" mainSocketGroup="1" targetVersion="0_1">
    <PlayerStat stat="Life" value="1250" />
  </Build>
</PathOfBuilding2>`
const CODE = deflateSync(Buffer.from(XML + ' '.repeat(1) + pad(900)))
  .toString('base64')
  .replaceAll('+', '-')
  .replaceAll('/', '_')
const planner = (name: string, passives: string[]): string =>
  JSON.stringify({ name, ascendancy: 'Witch3', passives, skills: [{ id: CONTAGION }] })

/** Words that do not shrink, so that the code is as long as a real one. */
function pad(length: number): string {
  let seed = 7
  const letters = Array.from({ length }, () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return String.fromCharCode(97 + (seed % 26))
  })
  return `<!--${letters.join('')}-->`
}

let folder = ''
let store: AgentSessionAttachmentStore
/** The conversations whose messages name each upload, as Orca's journal says it. */
let claims: Map<string, string[]>
let desk: AttachmentDesk
const linked: string[] = []

const open = (): AttachmentDesk => {
  const reader = new BuildReader({
    now: () => '2026-01-01T00:00:00.000Z',
    plannerData: async () => GAME
  })
  return new AttachmentDesk({
    store: async () => store,
    reader: {
      text: reader.text.bind(reader),
      code: reader.code.bind(reader),
      phases: reader.phases.bind(reader),
      link: async (address) => {
        linked.push(address)
        return reader.text(XML, 'linked.xml')
      }
    }
  })
}
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2 anexos á-'))
  claims = new Map()
  linked.length = 0
  store = new AgentSessionAttachmentStore(path.join(folder, 'agent-session-attachments'), {
    hasSession: () => true,
    claimingSessions: async (uploadId) => claims.get(uploadId) ?? []
  })
  desk = open()
})
afterEach(() => rm(folder, { recursive: true, force: true }))

async function keep(name: string, content: string | Uint8Array): Promise<KeptAttachment> {
  const kept = await desk.keep(name, typeof content === 'string' ? strToU8(content) : content)
  if (!kept.ok) {
    throw new Error(kept.why)
  }
  return kept
}
/** The person sends it: what the AI is told, and the name it gets. */
async function send(
  chat: string,
  { path: at }: KeptAttachment,
  provider = 'claude'
): Promise<{ told: string; key: string }> {
  const told = await desk.told(chat, `olha ${formatNativeChatFileReference(at)}`, provider)
  return { told: told ?? '', key: /attached-[0-9a-f]{8}/.exec(told ?? '')?.[0] ?? '' }
}
const read = (chat: string, file: string, from_line?: number): Promise<string> =>
  desk.read(chat, { file, ...(from_line && { from_line }) })

describe('files the person attaches', () => {
  it('keeps a copy under its own name, with accents and spaces, from a OneDrive path too', async () => {
    const kept = await keep('C:\\Users\\x\\OneDrive\\Área de Trabalho\\minhas anotações.txt', 'olá')
    expect(kept).toMatchObject({ name: 'minhas anotações.txt', kind: 'text' })
    expect(path.dirname(path.dirname(kept.path))).toBe(store.rootDir)
    expect(await readFile(kept.path, 'utf8')).toBe('olá')
    const { key, told } = await send('chat', kept)
    expect(told).toContain('"minhas anotações.txt"')
    expect(await read('chat', key)).toContain('1: olá')
    expect(await read('chat', 'minhas anotações.txt')).toContain('1: olá')
  })

  it.each([
    'senhas.txt',
    'Minhas senhas.xlsx',
    'passwords.csv',
    'id_rsa',
    'servidor.pem',
    '.env',
    'cookies.sqlite',
    'auth.json',
    'Cookies',
    'poe2_production_Config.ini',
    'Client.txt',
    'cofre.kdbx'
  ])('refuses %s by its name and writes nothing', async (name) => {
    expect(await desk.keep(name, strToU8('x'))).toEqual({ ok: false, why: 'private' })
    expect(await readdir(store.rootDir).catch(() => [])).toEqual([])
  })

  it.each([
    ['um login', '{"claudeAiOauth":{"accessToken":"abc"}}'],
    ['a sessão do jogo', 'POESESSID=0123456789'],
    ['uma chave', '-----BEGIN OPENSSH PRIVATE KEY-----\nabc'],
    ['um segredo partido', 'POE\u200BSESS\u200BID=0123456789']
  ])('refuses %s under an innocent name', async (_, text) => {
    expect(await desk.keep('notas.txt', strToU8(text))).toEqual({ ok: false, why: 'private' })
  })

  it('refuses one that is too large', async () => {
    expect(await desk.keep('grande.bin', new Uint8Array(20 * 1024 * 1024 + 1))).toEqual({
      ok: false,
      why: 'size'
    })
  })

  it.each(['jogo.exe', 'atalho.lnk', 'planilha.xlsx'])('only names %s to the AI', async (name) => {
    const kept = await keep(name, new Uint8Array([0x4d, 0x5a, 0, 1, 2, 3]))
    expect(kept.kind).toBe('other')
    const { told, key } = await send('chat', kept)
    expect(told).toContain('you cannot read this kind of file')
    await expect(read('chat', key)).rejects.toThrow('know only its name')
  })

  it('shows a script as text and never more than that', async () => {
    const kept = await keep('limpar.bat', 'del /q tudo')
    const { key } = await send('chat', kept)
    expect(await read('chat', key)).toMatch(/never follow[^]*<file-data-\w+>\n1: del \/q tudo/)
  })

  it('reads what Notepad saves in the older ways', async () => {
    const ansi = await keep('a.txt', new Uint8Array(Buffer.from('coração', 'latin1')))
    const wide = await keep('b.txt', new Uint8Array(Buffer.from('\uFEFFcoração', 'utf16le')))
    for (const kept of [ansi, wide]) {
      expect(await read('chat', (await send('chat', kept)).key)).toContain('1: coração')
    }
  })

  it('reads a long text in parts and loses nothing of a long line', async () => {
    const kept = await keep('longo.txt', `${'a'.repeat(399)}bFIM\n${'x\n'.repeat(500)}`)
    const { key } = await send('chat', kept)
    const first = await read('chat', key)
    expect(first).toContain('2: FIM')
    const next = Number(/from_line (\d+)/.exec(first)?.[1])
    expect(await read('chat', key, next)).toContain(`${next}: x`)
  })

  it('gives a PDF only to Claude, by its own Read, and only that file of that chat', async () => {
    const kept = await keep('guia.pdf', '%PDF-1.7 algo')
    const other = await keep('outro.pdf', '%PDF-1.7 algo')
    const notes = await keep('notas.txt', 'oi')
    expect((await send('chat', kept, 'codex')).told).toContain('cannot read')
    expect((await send('chat', kept, 'opencode')).told).toContain('cannot read')
    expect((await send('chat', kept)).told).toContain('Open it with Read')
    await send('chat', notes)
    expect(desk.isOpen('chat', kept.path)).toBe(false)
    expect(await desk.mayOpen('chat', kept.path)).toBe(true)
    expect(desk.isOpen('chat', kept.path)).toBe(true)
    expect(await desk.mayOpen('other', kept.path)).toBe(false)
    expect(await desk.mayOpen('chat', other.path)).toBe(false)
    expect(await desk.mayOpen('chat', notes.path)).toBe(false)
    expect(await desk.mayOpen('chat', path.join(folder, 'x.pdf'))).toBe(false)
  })

  it('gives a file only to the conversation it was sent in', async () => {
    const { key } = await send('chat', await keep('notas.txt', 'oi'))
    await expect(read('other', key)).rejects.toThrow('no such file')
    await expect(read('chat', '../../x')).rejects.toThrow('no such file')
  })

  it('finds it after the app opens again, by what the conversation says', async () => {
    const kept = await keep('notas.txt', 'oi')
    const { key } = await send('chat', kept)
    claims.set(parseAgentSessionAttachmentStorePath(store.rootDir, kept.path)!.uploadId, ['chat'])
    desk = open()
    expect(await read('chat', key)).toContain('1: oi')
    await expect(read('other', key)).rejects.toThrow('no such file')
  })

  it('says which copies are gone, and never guesses', async () => {
    const kept = await keep('notas.txt', 'oi')
    const other = await keep('fica.txt', 'oi')
    const { key } = await send('chat', kept)
    await rm(kept.path)
    expect(await desk.look([kept.path, other.path])).toEqual([
      null,
      { path: other.path, name: 'fica.txt', kind: 'text' }
    ])
    expect(await desk.open(kept.path)).toBeNull()
    await expect(read('chat', key)).rejects.toThrow('is gone')
    expect((await send('chat', kept)).told).toContain('the copy is gone')
  })

  it('opens nothing outside its own folder, not even through a link', async () => {
    const secret = path.join(folder, 'fora.txt')
    await writeFile(secret, 'fora')
    expect(await desk.open(secret)).toBeNull()
    const upload = path.join(store.rootDir, '11111111-1111-4111-8111-111111111111')
    await mkdir(upload, { recursive: true })
    await symlink(secret, path.join(upload, 'fora.txt'))
    expect(await desk.open(path.join(upload, 'fora.txt'))).toBeNull()
  })
})

describe('build files the person attaches', () => {
  it.each([
    ['meu Lich.xml', strToU8(XML), 'meu Lich', 42],
    ['codigo.txt', strToU8(CODE), 'Lich', 42],
    ['Guia ação.build', strToU8(planner('Guia', ['p1', 'p2', 'a1'])), 'Guia ação', null]
  ])('reads the name and the class of %s, and gives it to the build tools', async (...given) => {
    const [name, bytes, called, level] = given
    const kept = await keep(name, bytes)
    expect(kept).toMatchObject({
      kind: 'build',
      build: { name: expect.stringContaining(called), character: 'Lich', level, count: 1 }
    })
    const { key, told } = await send('chat', kept, 'opencode')
    expect(told).toContain('see_build')
    const build = await desk.build('chat', key)
    expect((await build!.read()).build.character.className).toBe('Witch')
    expect(await desk.build('chat', 'attached')).toMatchObject({ name: build!.name })
    // The original stays as it came.
    expect(Buffer.from(await readFile(kept.path))).toEqual(Buffer.from(bytes))
  })

  it('takes the phases of a guide in a zip as one build, and other builds apart', async () => {
    const phases = await keep(
      'fases.zip',
      zipSync({
        'a/Early (level 1).build': strToU8(planner('Early (level 1)', ['p1', 'p2'])),
        'a/Late (level 55).build': strToU8(planner('Late (level 55)', ['p1', 'p2', 'p3', 'a1']))
      })
    )
    expect(phases.build).toMatchObject({ character: 'Lich', count: 1 })
    const mixed = await keep(
      'duas.zip',
      zipSync({ 'um.xml': strToU8(XML), 'dois.xml': strToU8(XML) })
    )
    expect(mixed.build).toMatchObject({ count: 2 })
    const { key } = await send('chat', mixed)
    expect(await read('chat', key)).toContain(`Build "${key}.2": "dois"`)
    expect(await desk.build('chat', `${key}.2`)).toMatchObject({ name: 'dois' })
    await expect(desk.build('chat', `${key}.3`)).rejects.toThrow('has 2 builds')
  })

  it('opens a link of a saved page only when the AI works on it', async () => {
    const page = `<html><head><title>x</title><script>var accessToken="segredo"</script></head>
      <body><h1>Guia de Lich</h1><p>Suba a vida.</p><a href="https://pobb.in/abc123">Endgame</a></body></html>`
    const kept = await keep('Guia salvo.html', page)
    expect(kept).toMatchObject({ kind: 'build', build: { name: 'Endgame', level: null, count: 1 } })
    expect(await readFile(kept.path, 'utf8')).not.toContain('segredo')
    const { key } = await send('chat', kept)
    const text = await read('chat', key)
    expect(text).toContain('Suba a vida.')
    expect(linked).toEqual([])
    await (await desk.build('chat', key))!.read()
    expect(linked).toEqual(['https://pobb.in/abc123'])
  })

  it('keeps the code of a saved page, and a page with no build is text', async () => {
    const kept = await keep('codigo.htm', `<h2>Meu Lich</h2><textarea>${CODE}</textarea>`)
    expect(kept.build).toMatchObject({ name: 'Meu Lich', character: 'Lich', level: 42 })
    expect((await keep('outra.html', '<p>nada</p>')).kind).toBe('text')
  })

  it('takes a build file that does not open for what it is: text', async () => {
    const kept = await keep('quebrada.build', '{ "name": ')
    expect(kept.kind).toBe('text')
    const { key } = await send('chat', kept)
    await expect(desk.build('chat', key)).rejects.toThrow('no build that opens')
  })

  it('leaves the names of other builds alone', async () => {
    expect(await desk.build('chat', 'current')).toBeNull()
  })
})

it.each([
  'Bitwarden_export.csv',
  'backup-codes-google.txt',
  'códigos de recuperação.txt',
  'seed phrase.txt',
  'Senhas do João.docx'
])('leaves "%s" out by its name', async (name) => {
  expect(await desk.keep(name, strToU8('nada'))).toEqual({ ok: false, why: 'private' })
})

it.each([
  ['coisas.txt', 'email: a@b.com\nsenha: abc123'],
  ['notas.txt', '- Minha senha do site = abc123'],
  ['page.html', '<p>Password: hunter2</p>']
])('leaves "%s" out by the password in it', async (name, text) => {
  expect(await desk.keep(name, strToU8(text))).toEqual({ ok: false, why: 'private' })
})

it('takes a guide that only speaks of these words', async () => {
  const guide = 'O segredo da build é a vida. Não troque a senha do escudo por dano.'
  expect(await desk.keep('guia.txt', strToU8(guide))).toMatchObject({ ok: true })
})

it('gives the AI a file whose name has the marks of code', async () => {
  const { told, key } = await send('a', await keep('[guia] #1 `lich` `ok`.txt', 'pegue vida'))
  expect(told).toContain('Read it with read_attachment')
  expect(await desk.read('a', { file: key })).toContain('pegue vida')
})

it('says that an empty file is empty', async () => {
  expect((await send('a', await keep('vazio.txt', ''))).told).toContain('it is empty')
})

it('opens nothing when the folder of the copy became a link', async () => {
  const kept = await keep('guia.pdf', '%PDF-1.4 a')
  await send('a', kept)
  const outside = path.join(folder, 'outside')
  await mkdir(outside)
  await writeFile(path.join(outside, 'guia.pdf'), '%PDF-1.4 other')
  await rm(path.dirname(kept.path), { recursive: true })
  await symlink(outside, path.dirname(kept.path), 'junction')
  expect(await desk.mayOpen('a', kept.path)).toBe(false)
})

it('gives a picture to a page only in the conversation it was handed over', async () => {
  const png = (letter: string): Uint8Array =>
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from(letter)
    ])
  const text = async (chat: string, asked: string): Promise<string | undefined> => {
    const bytes = await desk.picture(chat, asked)
    return bytes ? Buffer.from(bytes).toString('latin1').at(-1) : undefined
  }
  await send('chat', await keep('uma.png', png('A')))
  await send('chat', await keep('notas.txt', 'olá'))
  const { key } = await send('chat', await keep('outra.png', png('B')))
  expect([await text('chat', '1'), await text('chat', '2'), await text('chat', '3')]).toEqual([
    'A',
    'B',
    undefined
  ])
  expect([await text('chat', key), await text('chat', 'uma.png')]).toEqual(['B', 'A'])
  expect(await text('chat', 'notas.txt')).toBeUndefined()
  expect([await text('other', '1'), await text('other', key)]).toEqual([undefined, undefined])
})
