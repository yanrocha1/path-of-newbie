import { expect, it } from 'vitest'
import {
  DOCUMENT_LIMITS,
  joinDocument,
  readDocument,
  sayWords,
  type PageDocument,
  type Words
} from '.'
import { BENCH_PT, TRAIL_EN, TRAIL_PT } from './made-up-documents.fixture-data'

const page = (text: string): PageDocument => {
  const read = readDocument(text)
  if (!read.page) {
    throw new Error('nothing was read')
  }
  return read.page
}
const say = (words: Words): string => sayWords(words, '…')
const list = (text: string) => {
  const [piece] = page(text).pieces
  if (!piece || piece.kind === 'compare') {
    throw new Error('no list')
  }
  return piece
}

/** Every address and every text in it, wherever it is. */
function walk(value: unknown, found = { texts: [] as string[], urls: [] as string[] }) {
  if (Array.isArray(value)) {
    value.forEach((one) => walk(one, found))
  } else if (value && typeof value === 'object') {
    for (const [key, one] of Object.entries(value)) {
      if (typeof one === 'string') {
        found[key === 'url' ? 'urls' : 'texts'].push(one)
      } else {
        walk(one, found)
      }
    }
  }
  return found
}

it('reads the whole contract, with its accents', () => {
  const read = readDocument(TRAIL_PT)
  expect(read.problems).toEqual([])
  const trail = read.page!
  expect(trail.title).toEqual([
    { kind: 'text', text: 'A trilha ' },
    { kind: 'strong', text: 'inventada' }
  ])
  expect(trail).toMatchObject({ gameVersion: '0.9.9', className: 'Lich', subject: 'campaign' })
  expect(trail.numbers[1]).toEqual({ value: '7', label: 'bônus' })
  expect(trail.tabs.map(({ name }) => say(name))).toEqual(['Trecho 1', 'Trecho 2', 'Trecho 3'])
  expect(trail.tabs[0]!.pieces.map(({ kind }) => kind)).toEqual(['steps', 'aside', 'care'])
  expect(trail.tabs[2]!.spoiler).toBe(true)
  const steps = trail.tabs[0]!.pieces[0]!
  expect(steps.kind === 'steps' && steps.entries[1]).toMatchObject({
    title: [{ kind: 'text', text: 'Pegue a pedra da cabana torta' }],
    note: [{ kind: 'text', text: 'Nv 4' }],
    tags: [{ kind: 'bonus', words: [{ kind: 'text', text: 'Bônus permanente' }] }],
    gain: [
      { kind: 'text', text: '1 suporte à escolha. ' },
      { kind: 'name', text: 'Magnified Area II' },
      { kind: 'text', text: ' serve bem aqui.' }
    ],
    unsure: false
  })
  expect(steps.kind === 'steps' && steps.entries[4]).toMatchObject({ unsure: true })
  expect(trail.sources[1]).toEqual({
    name: [{ kind: 'text', text: 'Vídeo que não existe' }],
    url: 'https://example.org/video'
  })
  expect(readDocument(TRAIL_EN).problems).toEqual([])
  expect(readDocument(BENCH_PT).problems).toEqual([])
})

it('puts right the mistakes a small AI makes', () => {
  const steps = list(`Claro! Aqui está a página:
\`\`\`
### **[Pagína]** Título
versão: patch 0.5.1b
## [Pasos] O que fazer
1. **Primeiro** | bônus
* [ ] Segundo | nível: 4 | pule: longe
Dica: olhe antes (não confirmado)
\`\`\``)
  expect(steps).toMatchObject({ kind: 'steps' })
  expect(steps.entries.map(({ title }) => say(title))).toEqual(['Primeiro', 'Segundo'])
  expect(steps.entries[0]!.tags).toEqual([{ kind: 'bonus', words: [] }])
  expect(steps.entries[1]).toMatchObject({ unsure: true, tags: [{ kind: 'skip' }] })
  expect(say(steps.entries[1]!.hint)).toBe('olhe antes')

  // A name nobody knows keeps what it holds, and the AI is told.
  const odd = readDocument('[pagina] T\n[cronômetro]\n- Um\n- Dois')
  expect(odd.page!.pieces[0]).toMatchObject({ kind: 'cards' })
  expect(odd.problems).toContainEqual({ line: 2, what: 'unknown-piece', about: 'cronômetro' })

  const table = page('[tabela]\n| A | B |\n|---|:-:|\n| 1 | 2 | 3 |\n| 4 |').pieces[0]!
  expect(table.kind === 'compare' && table.columns.map(say)).toEqual(['A', 'B', ''])
  expect(table.kind === 'compare' && table.rows.map(({ cells }) => cells.map(say))).toEqual([
    ['1', '2', '3'],
    ['4', '', '']
  ])
  // A piece with nothing in it leaves; the others stay.
  expect(page('[passos]\n[cartoes]\n- Fica').pieces.map(({ kind }) => kind)).toEqual(['cards'])
  expect(readDocument('Desculpe, não consegui.').page).toBeNull()
})

it('says what was not said', () => {
  const bare = readDocument('[passos]\n- Um passo')
  expect(bare.page).toMatchObject({ gameVersion: null, sources: [], title: [] })
  expect(bare.problems.map(({ what }) => what)).toEqual(['no-title', 'no-version', 'no-source'])
})

it('hides a spoiler that is never closed, up to the next piece', () => {
  const text = `[passos]
- Vá até ||Lugar Secreto | Nv 3
  Fale com Pessoa Secreta.
  dica: Nome Secreto
- Outro Secreto
[cartoes]
- À vista`
  const { pieces } = page(text)
  const [steps, cards] = pieces
  const told = (piece: unknown): string => {
    const out: string[] = []
    const look = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(look)
      } else if (value && typeof value === 'object') {
        if ('kind' in value && value.kind === 'spoiler') {
          return
        }
        Object.values(value).forEach(look)
      } else if (typeof value === 'string') {
        out.push(value)
      }
    }
    look(piece)
    return out.join(' ')
  }
  expect(told(steps)).toContain('Vá até')
  expect(told(steps)).not.toContain('Secret')
  expect(told(cards)).toContain('À vista')
})

it.each([
  'http://example.com/a',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  'file:///C:/Windows',
  'https://localhost/a',
  'https://127.0.0.1/a',
  'https://192.168.0.1/a',
  'https://site@evil.example/a',
  'https://example.com:8443/a',
  'https://'
])('never makes a link of %s', (address) => {
  const { sources, pieces } = page(
    `[passos]\n- [Abra](${address})\n  ${address}\n[fontes]\n- Um | ${address}\n- [Dois](${address})`
  )
  expect(walk({ sources, pieces }).urls).toEqual([])
})

it('joins a page sent in parts, and a tab sent again takes its own place', () => {
  const at = TRAIL_PT.indexOf('[aba] Trecho 2')
  const whole = joinDocument(TRAIL_PT.slice(0, at), TRAIL_PT.slice(at))
  expect(page(whole)).toEqual(page(TRAIL_PT))
  const again = page(joinDocument(whole, '[aba] trecho 1\n[passos]\n- Só isto'))
  expect(again.tabs.map(({ name }) => say(name))).toEqual(['trecho 1', 'Trecho 2', 'Trecho 3'])
  expect(again.tabs[0]!.pieces).toHaveLength(1)
  expect(say(again.title)).toBe('A trilha inventada')
  expect(say(page(joinDocument(whole, '[pagina] Outro título\nversao: 1')).title)).toBe(
    'Outro título'
  )
})

const LETTERS = [...'[]{}|*-:#`<>&"\'?()\n\n\n  aé01\u202E\u200B\uD800\0'].concat([
  '||',
  '**',
  '[?]',
  '[passos]',
  '[aba]',
  '\n- ',
  'https://',
  'javascript:',
  '<script>',
  '</script>',
  '<img src=x onerror=alert(1)>',
  'spoiler: sim\n',
  'colunas: ',
  '&lt;',
  '\r\n',
  '${1}',
  '__proto__: x\n'
])
/** The same numbers every time, so a failure can be seen again. */
function* chance(seed: number): Generator<number> {
  let state = seed
  for (;;) {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    yield state / 2_147_483_648
  }
}

// oxlint-disable-next-line no-control-regex -- the signs that hide or turn around what is written.
const HIDDEN_SIGNS = /[\u0000-\u0008\u200b\u202e]/

function isSound(text: string): void {
  for (const arriving of [false, true]) {
    const { page: read, problems } = readDocument(text, arriving)
    expect(problems.length).toBeLessThanOrEqual(DOCUMENT_LIMITS.problems)
    if (!read) {
      continue
    }
    const { texts, urls } = walk(read)
    expect(urls.every((url) => /^https:\/\/[^/@]+\./.test(url))).toBe(true)
    expect(texts.filter((one) => HIDDEN_SIGNS.test(one) || !one.isWellFormed())).toEqual([])
    expect(texts.every((one) => one.length <= DOCUMENT_LIMITS.line)).toBe(true)
    expect(read.tabs.length).toBeLessThanOrEqual(DOCUMENT_LIMITS.tabs)
    for (const piece of [...read.pieces, ...read.tabs.flatMap(({ pieces }) => pieces)]) {
      const lines = piece.kind === 'compare' ? piece.rows : piece.entries
      expect(lines.length).toBeLessThanOrEqual(DOCUMENT_LIMITS.entries)
    }
  }
}

it('never fails with a text cut anywhere', () => {
  for (const text of [TRAIL_PT, TRAIL_EN, BENCH_PT]) {
    for (let at = 0; at < text.length; at += 7) {
      isSound(text.slice(0, at))
    }
  }
})

it('never fails with a broken text', () => {
  const next = chance(62)
  const roll = (most: number): number => Math.floor(next.next().value * most)
  for (let round = 0; round < 600; round += 1) {
    const signs = [...(round % 2 === 0 ? BENCH_PT : TRAIL_PT)]
    for (let hurt = 0; hurt < 60; hurt += 1) {
      const rubbish = LETTERS[roll(LETTERS.length)]!
      signs.splice(roll(signs.length), roll(12), rubbish)
    }
    isSound(signs.join(''))
    isSound(Array.from({ length: 200 }, () => LETTERS[roll(LETTERS.length)]).join(''))
  }
})

it('never stalls with a huge text', () => {
  const start = performance.now()
  const shapes = ['[passos]\n', '[comparacao]\n- a|', '[passos]\n- '].map(
    (head) => `${head}${'*{[|'.repeat(300)}\n`
  )
  for (const one of [
    '[',
    '{',
    '**',
    '||',
    '|',
    '- ',
    '`',
    '<',
    '-',
    '-|',
    ' ',
    'a:',
    '#',
    '\n'
  ].concat(['https://', '[a](', '[passos]\n- a\n', '[aba] x\n'], shapes)) {
    const huge = one.repeat(Math.ceil(1_000_000 / one.length))
    isSound(huge)
    isSound(`[passos]\n- ${huge}`)
    joinDocument(huge.slice(0, DOCUMENT_LIMITS.text), huge.slice(0, DOCUMENT_LIMITS.text))
  }
  expect(performance.now() - start).toBeLessThan(15_000)
})

it('never stalls with one long line of dashes that is no line of a table', () => {
  const start = performance.now()
  for (const head of ['[passos] a\n- x', '[comparacao] a\n- a | b']) {
    isSound(`[pagina] T\n${head}\n|${'-'.repeat(1_500)}x\nend`)
  }
  expect(performance.now() - start).toBeLessThan(1_000)
})
