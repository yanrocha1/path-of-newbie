import { describe, expect, it } from 'vitest'
import type { Poe2ReportRequest } from '../../../shared/poe2/report'
import { errorsInDiagnostics } from './report-errors'
import { reportFile } from './report-file'
import { acceptedImageSize } from './report-image'
import { writeReport, type ReportFacts } from './report-text'

const IDENTITY = {
  appFolders: ['C:\\Program Files\\Path of Newbie\\resources\\app.asar'],
  folders: ['C:\\Users\\Mariana'],
  names: ['Mariana']
}
const LEAK =
  'C:\\Users\\Mariana\\x.txt mariana@exemplo.com senha: abacaxi Exilada#4321 sk-ant-banana99'
const SECRETS = /mariana|exemplo|abacaxi|exilada|4321|banana/i

const REQUEST: Poe2ReportRequest = {
  happened: `Fechou sozinho. ${LEAK}`,
  kind: 'broken',
  screen: 'tree',
  language: 'pt',
  ai: 'chatgpt',
  errors: [`TypeError: janela ${LEAK}`],
  includeFacts: true,
  item: null,
  includeBuild: false,
  conversation: null,
  images: []
}
const FACTS: ReportFacts = {
  now: new Date('2026-12-23T14:30:00Z'),
  version: '0.1.1',
  system: 'Windows 11 Pro (10.0.26100, x64)',
  memoryBytes: { total: 16 * 1024 ** 3, free: 5.5 * 1024 ** 3, app: 0.6 * 1024 ** 3 },
  errors: [{ at: '2026-12-23T14:00:00.000Z', text: `main: programa ${LEAK}` }],
  build: JSON.stringify({ class: 'Witch', skills: [{ gem: 'Contagion' }], name: LEAK })
}

describe('the written report', () => {
  it('carries nothing personal in any of its parts', async () => {
    const { summary, extras } = await writeReport(
      { ...REQUEST, includeBuild: true, conversation: [{ from: 'person', text: `Oi ${LEAK}` }] },
      FACTS,
      IDENTITY
    )
    const text = `${summary}\n${extras}`
    expect(text).not.toMatch(SECRETS)
    expect(summary).not.toMatch(SECRETS)
    for (const kept of [
      'Fechou sozinho.',
      'Tipo: Algo quebrou',
      'TypeError: janela',
      'main: programa',
      'Witch',
      'Contagion',
      'Pessoa: Oi',
      'Windows 11 Pro (10.0.26100, x64)',
      'Tela aberta: Árvore',
      'IA escolhida: ChatGPT'
    ]) {
      expect(text).toContain(kept)
    }
  })

  it('leaves the build and the conversation out unless they were ticked, and always out of the summary', async () => {
    const conversation = [{ from: 'ai' as const, text: 'segredo da conversa' }]
    const plain = await writeReport(REQUEST, FACTS, IDENTITY)
    expect(plain.extras).toBeNull()
    expect(plain.summary).not.toMatch(/Witch|\nBUILD\n|\nCONVERSA\n/)
    const full = await writeReport(
      { ...REQUEST, includeBuild: true, conversation },
      FACTS,
      IDENTITY
    )
    expect(full.extras).toMatch(/Witch[\s\S]*segredo da conversa/)
    expect(full.summary).not.toMatch(/Witch|segredo da conversa/)
  })

  it.each([
    ['an e-mail', 'carlos.pereira@example.com', /carlos|pereira/i],
    ['an e-mail in words', 'carlos arroba gmail ponto com', /carlos/i],
    ['a network address', 'connect 2804:14c:5b:8f00:a1b2:c3d4', /2804|14c/],
    ['a game account', 'Exilado#1234', /exilado/i],
    ['a key', 'sk-ant-banana99', /banana/],
    ['a quoted title', '"carlos pereira da silva sauro.txt"', /carlos|pereira|silva/]
  ])('drops %s that arrives already cut, wherever the cut fell', async (_name, secret, leak) => {
    for (let length = 4; length < secret.length; length++) {
      for (const [before, after] of [
        ['Request failed for ', '...'],
        ['errorMessage: Request failed for ', '..., processType: renderer']
      ]) {
        const text = `${before}${secret.slice(0, length)}${after}`
        const { summary } = await writeReport(
          { ...REQUEST, errors: [text] },
          { ...FACTS, errors: [{ at: '', text }] },
          { appFolders: [], folders: [], names: [] }
        )
        const errors = summary.slice(summary.indexOf('ÚLTIMOS ERROS'))
        expect(errors, text).not.toMatch(leak)
      }
    }
  })

  it('cuts from an error a network address glued to its label', async () => {
    const text = 'connect failed, remote:2804:14c:5b:8f00::1:443'
    const { summary } = await writeReport({ ...REQUEST, errors: [text] }, FACTS, IDENTITY)
    expect(summary).toContain('connect failed')
    expect(summary).not.toMatch(/2804|14c|8f00/)
  })

  it.each([
    [
      'Error: prompt too long: como eu faço para salvar meu bruxo da lava?',
      'prompt too long',
      'salvar'
    ],
    ['Error: bad input: how do I beat it with my frost bow', 'bad input', 'frost'],
    ['Error: 2026/12/27 10:11:12 123 [INFO Client 1] : Zeze: vendo arco barato', 'Error', 'arco'],
    ['Error: line not read @From Zeze: vendo arco barato', 'line not read', 'arco'],
    ['Error: O usuário zezinho excedeu o limite', 'excedeu o limite', 'zezinho'],
    ['Error: user zezinho over the limit', 'over the limit', 'zezinho'],
    ['Error: org-AbC12345 has no plan', 'has no plan', 'AbC'],
    ['Error: user_0192 has no plan', 'has no plan', '0192']
  ])('cuts from an error who the person is and what they said: %s', async (text, kept, leak) => {
    const { summary } = await writeReport(
      { ...REQUEST, errors: [text] },
      { ...FACTS, errors: [] },
      IDENTITY
    )
    const errors = summary.slice(summary.indexOf('ÚLTIMOS ERROS'))
    expect(errors).toContain(kept)
    expect(errors).not.toContain(leak)
  })

  it.each([
    'Error: user is not signed in',
    '[poe2] account check failed Error: EPERM, I/O error',
    'Error: the username was not read'
  ])('keeps an ordinary error whole: %s', async (text) => {
    const { summary } = await writeReport({ ...REQUEST, errors: [text] }, FACTS, IDENTITY)
    expect(summary).toContain(text)
  })

  it('keeps of an error only what explains it', async () => {
    const text = [
      "Error: ENOENT: no such file, open 'lista do zé'",
      '    at open (C:\\Program Files\\Path of Newbie\\resources\\app.asar\\out\\main\\index.js:12:34)',
      '    at zeca (D:\\zeca\\plugin.js:1:2)',
      'sent by Zeca Tatu to the program'
    ].join('\n')
    const { summary } = await writeReport({ ...REQUEST, errors: [text] }, FACTS, IDENTITY)
    expect(summary).toContain("Error: ENOENT: no such file, open '[***]'")
    expect(summary).toContain('at open (app\\out\\main\\index.js:12:34)')
    expect(summary).not.toMatch(/zé|zeca|tatu/i)
  })
})

describe('the copied item', () => {
  const ITEM = [
    'Item Class: Rings',
    'Rarity: Rare',
    'Doom Loop',
    'Sapphire Ring',
    '--------',
    'Item Level: 80',
    '--------',
    '+42 to maximum Life',
    '+30% to Cold Resistance'
  ]
  const SOLD = [
    ...ITEM,
    '--------',
    'Note: ~b/o 5 exalted',
    '--------',
    'Account: Vendedor#1234',
    'Listed by VendedorDaSilva: https://www.pathofexile.com/trade2/search/poe2/Standard/AbC123',
    'pathofexile.com/trade2/AbC123',
    '@VendedorDaSilva Hi, I would like to buy your Doom Loop'
  ]

  it('goes whole, without who sells it, the price or the link of the offer', async () => {
    for (const line of ['Nota: ~price 1 divine', 'Hinweis: ~c/o 3 chaos', '備註: ~b/o 2 exalted']) {
      const item = [...SOLD, line].join('\r\n')
      const { extras, summary } = await writeReport({ ...REQUEST, item }, FACTS, IDENTITY)
      expect(extras).toBe(`ÚLTIMO ITEM COPIADO\n${ITEM.join('\n')}`)
      expect(summary).not.toContain('Doom Loop')
    }
  })

  it('is not there when the person did not tick it', async () => {
    expect((await writeReport(REQUEST, FACTS, IDENTITY)).extras).toBeNull()
  })
})

describe('the saved page', () => {
  it('shows what the text says without running it', () => {
    const page = reportFile(
      {
        text: '</pre><script>x()</script><img src=x onerror="y()">',
        images: ['"><script>z()</script>']
      },
      'en'
    )
    expect(page).not.toMatch(/<script|<img src=x/)
    expect(page).toContain("default-src 'none'")
  })
})

describe('errorsInDiagnostics', () => {
  it('takes only failures, with their time, and survives broken lines', () => {
    const endTimeUnixNano = '1766500000000000000'
    const payload = [
      '{"type":"bundle-header","app_version":"1"}',
      '{broken',
      'null',
      JSON.stringify({ name: 'open', endTimeUnixNano, exit: { _tag: 'Failure', cause: 'EPERM' } }),
      JSON.stringify({ name: 'fine', endTimeUnixNano, exit: { _tag: 'Success' } }),
      JSON.stringify({
        name: 'crash.breadcrumb',
        endTimeUnixNano,
        attributes: {
          'breadcrumb.name': 'main_uncaught_exception',
          'breadcrumb.data': { errorStack: 'Error: x\n at y' }
        }
      }),
      JSON.stringify({
        name: 'crash.breadcrumb',
        endTimeUnixNano,
        attributes: {
          'breadcrumb.name': 'load_failed',
          'breadcrumb.data': {
            errorCode: -105,
            fileName: 'Maria',
            userMessage: 'Maria',
            reason: 'crashed'
          }
        }
      }),
      JSON.stringify({
        name: 'crash.breadcrumb',
        attributes: { 'breadcrumb.name': 'window_focus' }
      })
    ].join('\n')
    const at = '2025-12-23T14:26:40.000Z'
    expect(errorsInDiagnostics(payload)).toEqual([
      { at, text: 'open: EPERM' },
      { at, text: 'main_uncaught_exception: Error: x\n at y' },
      { at, text: 'load_failed: errorCode: -105, reason: crashed' }
    ])
  })
})

describe('acceptedImageSize', () => {
  const png = (width: number, height: number): Uint8Array => {
    const bytes = new Uint8Array(33)
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    new DataView(bytes.buffer).setUint32(16, width)
    new DataView(bytes.buffer).setUint32(20, height)
    return bytes
  }

  it('reads PNG and JPEG and refuses the rest, however it is cut', () => {
    expect(acceptedImageSize(png(1920, 1080))).toEqual({ width: 1920, height: 1080 })
    expect(acceptedImageSize(png(60_000, 60_000))).toBeNull()
    expect(acceptedImageSize(png(0, 10))).toBeNull()
    const jpeg = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 4, 56, 7, 128, 3, 1, 1]
    expect(acceptedImageSize(new Uint8Array(jpeg))).toEqual({ width: 1920, height: 1080 })
    for (let length = 0; length < 17; length++) {
      expect(acceptedImageSize(new Uint8Array(jpeg.slice(0, length)))).toBeNull()
    }
    expect(
      acceptedImageSize(new TextEncoder().encode('<svg onload="x()"></svg>'.repeat(3)))
    ).toBeNull()
  })
})
