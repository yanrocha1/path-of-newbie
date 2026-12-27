// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import {
  BENCH_PT,
  TRAIL_PT
} from '../../../../../shared/poe2/documents/made-up-documents.fixture-data'
import { fileOfText, type FileParts } from './document-file'

const PARTS: FileParts = {
  fonts: {
    inter: 'data:font/ttf;base64,AA',
    lora: 'data:font/ttf;base64,AA',
    loraItalic: 'data:,'
  },
  art: 'data:image/webp;base64,AA'
}
const make = (text: string, spoilers = false) =>
  fileOfText(text, { language: 'pt', spoilers, known: () => null }, PARTS, '2026-01-05T12:00:00Z')
const read = (html: string): Document => new DOMParser().parseFromString(html, 'text/html')

it('carries the accents and the tabs, and asks nothing of the internet', () => {
  const file = make(TRAIL_PT)!
  expect(file.name).toBe('A trilha inventada.html')
  expect(file.html).toContain('<meta charset="utf-8">')
  expect(file.html).toContain("default-src 'none'")
  const page = read(file.html)
  expect(page.title).toBe('A trilha inventada')
  expect(page.body.textContent).toContain('São três andares e o baú costuma vir vazio.')
  expect(page.body.textContent).toContain('1 suporte à escolha.')
  expect(page.querySelectorAll('input[type="radio"]')).toHaveLength(3)
  expect(page.querySelectorAll('[data-tab]')).toHaveLength(3)
  expect(file.html).not.toMatch(/(?:src|srcset)="(?!data:)|url\("(?!data:)|@import/)
})

it('leaves a spoiler out of the file, and not only out of sight', () => {
  const text = `[pagina] Guia ||Titulo Secreto||
[aba] ||Aba Secreta||
[passos]
- Ande ||Lugar Secreto||
[aba] Fim Secreto
spoiler: sim
[cartoes]
- Pessoa Secreta | nota secreta
[fontes]
- ||Fonte Secreta|| | https://example.com/segreta`
  const hidden = make(text)!
  expect(`${hidden.name}${hidden.html}`).not.toMatch(/secret|Secret|segreta/)
  expect(make(text, true)!.html).toMatch(/Lugar Secreto[\s\S]*Pessoa Secreta/)
})

const CODE = [
  '<script>alert(1)</script>',
  '</style><script>alert(1)</script>',
  '</title><script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '"><svg/onload=alert(1)>',
  '<iframe srcdoc="<b>x">',
  '<style>*{display:none}</style>',
  '[a](javascript:alert(1))',
  '[a](https://example.com/"onclick="alert(1))',
  '{<img src=x onerror=alert(1)>}',
  '&lt;script&gt;alert(1)&lt;/script&gt;',
  '<!--',
  ']]>'
]

it('never carries a line of code, wherever it was put', () => {
  const tags = (html: string): string[] =>
    [...new Set([...read(html).querySelectorAll('*')].map(({ localName }) => localName))].filter(
      (name) => ['script', 'iframe', 'object', 'embed', 'link', 'base', 'form'].includes(name)
    )
  for (const text of [TRAIL_PT, BENCH_PT]) {
    const lines = text.split('\n')
    for (let at = 0; at < lines.length; at += 1) {
      const code = CODE[at % CODE.length]!
      const hurt = lines.with(at, `${lines[at]} ${code}`).join('\n')
      for (const one of [hurt, hurt.replace(/^(\[pagina\]).*/, `$1 ${code}`)]) {
        const file = make(one, at % 2 === 0)!
        expect(file.name).toMatch(/^[\p{L}\p{N} _-]+\.html$/u)
        expect(tags(file.html), code).toEqual([])
        const page = read(file.html)
        expect(page.querySelectorAll('style')).toHaveLength(1)
        for (const { attributes } of page.querySelectorAll('*')) {
          for (const { name, value } of attributes) {
            expect(name).not.toMatch(/^on|^srcdoc$/)
            if (name === 'href') {
              expect(value).toMatch(/^https:\/\//)
            }
          }
        }
      }
    }
  }
})
