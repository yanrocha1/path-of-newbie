// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import {
  BENCH_PT,
  TRAIL_PT
} from '../../../../../shared/poe2/documents/made-up-documents.fixture-data'
import {
  CAMPAIGN_PT,
  MECHANIC_PT,
  OLD_WORDS_PT,
  PIECE_PT
} from '../../../../../shared/poe2/documents/made-up-guides.fixture-data'
import { readDocument } from '../../../../../shared/poe2/documents'
import type { KnownName } from '../page/known-names'
import { fileOfText, MENU_RULES, wantsOf, type FileChoices, type FileParts } from './document-file'

const PARTS: FileParts = {
  fonts: {
    inter: 'data:font/ttf;base64,AA',
    lora: 'data:font/ttf;base64,AA',
    loraItalic: 'data:,'
  },
  paintings: { lich: 'data:image/webp;base64,LICH', forge: 'data:image/webp;base64,FORGE' },
  pictures: {},
  own: {}
}
const known = (written: string): KnownName | null =>
  written.endsWith(' Ring') ? { kind: 'base', name: written, shown: written } : null
const choices = (spoilers: boolean): FileChoices => ({
  language: 'pt',
  spoilers,
  known: () => null,
  art: 'lich'
})
const make = (text: string, spoilers = false) =>
  fileOfText(text, choices(spoilers), PARTS, '2026-01-05T12:00:00Z')
const read = (html: string): Document => new DOMParser().parseFromString(html, 'text/html')

it('carries the accents and every part in one page, and asks nothing of the internet', () => {
  const file = make(TRAIL_PT)!
  expect(file.name).toBe('A trilha inventada.html')
  expect(file.html).toContain('<meta charset="utf-8">')
  expect(file.html).toContain("default-src 'none'")
  const page = read(file.html)
  expect(page.title).toBe('A trilha inventada')
  expect(page.body.textContent).toContain('São três andares e o baú costuma vir vazio.')
  expect(page.body.textContent).toContain('1 suporte à escolha.')
  expect(page.querySelectorAll('input, button')).toHaveLength(0)
  const stops = [...page.querySelectorAll('.doc-menu a')].map((one) => one.getAttribute('href')!)
  expect(stops).toEqual(['#tab-1', '#tab-2', '#tab-3'])
  for (const stop of stops) {
    expect(page.querySelector(stop)?.textContent).toMatch(/\S/)
    // And its name lights when the page is there.
    expect(MENU_RULES).toContain(`:is(${stop},`)
  }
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

it('carries the pictures inside, and shows nothing where there is none', () => {
  const text = PIECE_PT.replace(
    '[aba] O conjunto',
    '[aba] O conjunto\nimagem: anexo img-0000000000aa | Foto'
  )
  const { page } = readDocument(text)
  const wants = wantsOf(page!, { ...choices(false), known })
  expect([...wants.paintings].toSorted()).toEqual(['forge', 'lich'])
  expect(wants.pictures).toContainEqual([
    'wiki:Sapphire_Ring_inventory_icon.png',
    'base:Sapphire Ring'
  ])
  const draw = (parts: Partial<FileParts>): Document =>
    read(fileOfText(text, { ...choices(false), known }, { ...PARTS, ...parts }, '2026-01-05')!.html)
  const full = draw({
    pictures: { 'base:Sapphire Ring': 'data:image/png;base64,BLUE' },
    own: { 'img-0000000000aa': 'data:image/jpeg;base64,MINE' }
  })
  expect(
    [...full.querySelectorAll('.doc-figure img')].map((image) => image.getAttribute('src'))
  ).toEqual(['data:image/png;base64,BLUE', 'data:image/jpeg;base64,MINE'])
  // The painting goes once, whatever shows it.
  expect(full.documentElement.innerHTML.match(/base64,FORGE/g)).toHaveLength(1)
  expect(draw({}).querySelectorAll('.doc-figure, .doc-plate')).toHaveLength(0)
  expect(draw({ paintings: {} }).querySelectorAll('.doc-art')).toHaveLength(0)
})

it('carries a picture of several places once', () => {
  const blue = 'data:image/png;base64,BLUE'
  const text = `[pagina] A
[galeria] B
- {Sapphire Ring}
- {Sapphire Ring}
- {Amethyst Ring}
- {Ruby Ring}`
  const file = fileOfText(
    text,
    { ...choices(false), known },
    {
      ...PARTS,
      pictures: {
        'base:Sapphire Ring': blue,
        // The same drawing under another name.
        'base:Amethyst Ring': blue,
        'base:Ruby Ring': 'data:image/png;base64,RED'
      },
      sizes: new Map([[blue, [108, 90]]])
    },
    '2026-01-05'
  )!
  expect(file.html.match(/base64,BLUE/g)).toHaveLength(1)
  const images = [...read(file.html).querySelectorAll<HTMLImageElement>('.doc-figure img')]
  expect(images).toHaveLength(4)
  for (const image of images.slice(0, 3)) {
    expect(decodeURIComponent(image.getAttribute('src')!)).toContain('width="108" height="90"')
    expect(image.getAttribute('style')).toContain('var(--photo-1)')
  }
  expect(images[3]!.getAttribute('src')).toBe('data:image/png;base64,RED')
})

it('keeps the caption of a picture that does not show, and the words that were none', () => {
  const html = (text: string): string => read(make(text)!.html).body.textContent
  const old = html(OLD_WORDS_PT)
  for (const line of OLD_WORDS_PT.match(/(?<=(?:Imagem|Figura|Picture): )[^|\n]+/g)!) {
    expect(old).toContain(line.trim())
  }
  expect(old).toMatch(/Esta frase fica[\s\S]*E esta também/)
  expect(html(CAMPAIGN_PT)).toContain('Olhe em volta antes de descer')
})

it('does not even ask for a picture that may tell the story', () => {
  const text = `[pagina] Guia
imagem: wiki Captain_Example.png
[passos]
- Um
  imagem: wiki Breach.png
- Dois
  imagem: ||wiki Breach_map.png||
- Tres
  spoiler: sim
  imagem: wiki Ritual.png
- Quatro
  imagem: anexo img-0000000000aa | ||Lugar Secreto||`
  const asked = (spoilers: boolean): string[] =>
    wantsOf(readDocument(text).page!, choices(spoilers)).pictures.flat()
  expect(asked(false)).toEqual(['wiki:Breach.png'])
  expect(asked(true)).toHaveLength(4)
  const own = { 'img-0000000000aa': 'data:image/jpeg;base64,MINE' }
  const html = (spoilers: boolean): string =>
    fileOfText(text, choices(spoilers), { ...PARTS, own }, '2026-01-05')!.html
  expect(html(false)).not.toMatch(/MINE|Secreto|Captain/)
  expect(html(true)).toContain('MINE')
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
  ']]>',
  '\nimagem: https://example.com/x.png',
  '\nimagem: "><script>alert(1)</script>.png | <img src=x onerror=alert(1)>',
  '\nimagem: wiki ../../x.png',
  '\nimagem: pintura url(https://example.com/x)'
]

it('never carries a line of code, wherever it was put', () => {
  const tags = (html: string): string[] =>
    [...new Set([...read(html).querySelectorAll('*')].map(({ localName }) => localName))].filter(
      (name) => ['script', 'iframe', 'object', 'embed', 'link', 'base', 'form'].includes(name)
    )
  for (const text of [TRAIL_PT, BENCH_PT, CAMPAIGN_PT, MECHANIC_PT, PIECE_PT]) {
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
            if (name === 'src' || name === 'style') {
              expect(value).toMatch(
                /^(?:data:|--size:\d+$|--art:\s*var\(--painting-[\w-]+\);?$|--photo:\s*var\(--photo-\d+\);?$)/
              )
            }
            if (name === 'href') {
              expect(value).toMatch(/^(?:https:\/\/|#(?:tab|piece)-\d+$)/)
            }
          }
        }
      }
    }
  }
})
