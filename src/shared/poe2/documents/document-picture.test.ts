import { expect, it } from 'vitest'
import { isPlainWikiFile, readDocument, readPicture, type Picture } from '.'
import { hideStory } from './hide-story'
import {
  CAMPAIGN_PT,
  CHEAP_PT,
  MECHANIC_PT,
  PIECE_EN,
  PIECE_PT
} from './made-up-guides.fixture-data'

const read = (value: string) => {
  const picture = readPicture(value)
  return picture && `${picture.from}:${picture.name}${picture.spoiler ? ' hidden' : ''}`
}

it.each([
  ['Sapphire Ring', 'name:Sapphire Ring'],
  ['{Sapphire Ring} | A base', 'name:Sapphire Ring'],
  ['wiki breach map.png', 'wiki:Breach_map.png'],
  ['wiki: Breach.jpg', 'wiki:Breach.jpg'],
  ['File:Breach.png', 'wiki:Breach.png'],
  ['[[File:Breach.png]]', 'wiki:Breach.png'],
  ['https://www.poe2wiki.net/wiki/File:Breach.png', 'wiki:Breach.png'],
  ['Breach.webp', 'wiki:Breach.webp'],
  ['pintura Lich', 'painting:Lich'],
  ['painting: forge', 'painting:forge'],
  ['anexo', 'attached:1'],
  ['anexo 2 | O seu anel', 'attached:2'],
  ['attached-1a2b3c4d', 'attached:attached-1a2b3c4d'],
  ['||wiki Breach.png||', 'wiki:Breach.png hidden'],
  ['Sapphire Ring | do ||Capitão Exemplo||', 'name:Sapphire Ring hidden']
])('reads %s', (value, said) => {
  expect(read(value)).toBe(said)
})

it.each([
  'https://example.com/a.png',
  'https://www.poe2wiki.net.example.com/wiki/File:Breach.png',
  'http://127.0.0.1/a.png',
  'data:image/png;base64,AAAA',
  'wiki ../../secret.png',
  'wiki a/b.png',
  'wiki a%2Fb.png',
  'wiki Breach.svg',
  'wiki Breach.png?x=1',
  'anexo ../../foto.png',
  'anexo C:\\Users\\foto.png',
  ''
])('never takes %s for a picture to fetch', (value) => {
  const picture = readPicture(value)
  expect(picture === null || picture.from === 'name').toBe(true)
  // As a name it is only looked up in the app's own list.
  expect(read(value) ?? '').not.toMatch(/^(?:wiki|attached)/)
})

it('takes only what the name proves for a picture that tells nothing', () => {
  const isKnown = (name: string): boolean => name === 'Sapphire Ring'
  const plain = ['Breach_map.png', 'Passive_tree.png', 'Sapphire_Ring_inventory_icon.png']
  const others = ['Captain_Example.png', 'Breach_Captain.png', 'Example_Hall_inventory_icon.png']
  expect(plain.filter((file) => isPlainWikiFile(file, isKnown))).toEqual(plain)
  expect(others.filter((file) => isPlainWikiFile(file, isKnown))).toEqual([])
})

it('puts each picture where it was asked for', () => {
  const { page, problems } = readDocument(CAMPAIGN_PT)
  expect(problems).toEqual([])
  const names = (picture: Picture | null): string | null => picture && picture.name
  expect(names(page!.picture)).toBe('estrada')
  expect(page!.tabs.map(({ picture }) => names(picture))).toEqual([null, 'atlas', null])
  const [feature] = page!.tabs[0]!.pieces
  expect(feature).toMatchObject({ kind: 'feature', picture: { name: 'Sapphire Ring' } })
  const [steps] = page!.tabs[1]!.pieces
  expect(steps!.kind === 'steps' && steps!.entries.map(({ picture }) => names(picture))).toEqual([
    null,
    null,
    null,
    'Strongbox.png',
    null
  ])
  expect(page!.tabs[2]!.pieces.map(({ kind }) => kind)).toEqual(['timeline', 'band'])
  for (const text of [MECHANIC_PT, PIECE_PT, PIECE_EN]) {
    expect(readDocument(text).problems).toEqual([])
  }
  expect(readDocument(CHEAP_PT).page!.pieces).toHaveLength(3)
})

it('keeps hiding what follows a picture with a spoiler left open, as it is marked', () => {
  const text = `[pagina] Guia
[passos]
- Um
  imagem: ||Foto
  Clearfell
- Dois`
  const marked = hideStory(text)
  const [steps] = readDocument(marked).page!.pieces
  const [first] = steps!.kind === 'steps' ? steps!.entries : []
  expect(first!.picture!.spoiler).toBe(true)
  expect(first!.text[0]).toEqual([
    { kind: 'spoiler', spans: [{ kind: 'text', text: 'Clearfell' }] }
  ])
})

it('leaves the first column without a name when the AI left it so', () => {
  const [table] = readDocument('[pagina] A\n[comparacao]\ncolunas: | B | C\n- x | 1 | 2').page!
    .pieces
  expect(table!.kind === 'compare' && table!.columns.map((words) => words.length)).toEqual([
    0, 1, 1
  ])
})

it('opens any guide cut, mixed or swollen, and does not hold the app', () => {
  const guides = [CAMPAIGN_PT, MECHANIC_PT, PIECE_PT, CHEAP_PT]
  const began = performance.now()
  for (const text of guides) {
    for (let at = 0; at < text.length; at += 13) {
      // Cut there, and with the two halves the wrong way around.
      for (const hurt of [text.slice(0, at), text.slice(at) + text.slice(0, at)]) {
        expect(readDocument(hideStory(hurt), true).problems.length).toBeLessThanOrEqual(40)
      }
    }
  }
  for (const sign of ['|', '||', ' ', ':', '_', "'", 'a ', '[[', 'wiki ', 'File:']) {
    const long = sign.repeat(60_000 / sign.length)
    const text = `[pagina] A\nimagem: ${long}\n[passos]\n- Um\n  imagem: wiki ${long}.png`
    expect(readDocument(hideStory(text)).page).not.toBeNull()
  }
  expect(performance.now() - began).toBeLessThan(20_000)
})

it('has a limit of pictures', () => {
  const many = `[pagina] A\n[galeria]\n${'- x\n  imagem: wiki Breach.png\n'.repeat(55)}`
  const { page, problems } = readDocument(many)
  const [gallery] = page!.pieces
  const shown = gallery!.kind === 'gallery' ? gallery!.entries.filter(({ picture }) => picture) : []
  expect(shown).toHaveLength(40)
  expect(problems.some(({ what }) => what === 'bad-picture')).toBe(true)
})
