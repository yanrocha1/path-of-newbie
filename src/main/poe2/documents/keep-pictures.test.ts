import { expect, it } from 'vitest'
import { keepPictures, MOST_PICTURES_LETTERS, picturesIn, picturesOf } from './keep-pictures'

const data = (letter: string, size = 8): string => `data:image/jpeg;base64,${letter.repeat(size)}`
const PAGE = `[pagina] A
imagem: anexo 1 | O seu ||segredo||
[passos]
- Um
  imagem: ||anexo 2||
- Dois
  imagem: anexo 9
- Tres
  imagem: anexo 1`

it('brings each picture once and names it in the text, whatever the conversation does later', async () => {
  const asked: string[] = []
  const kept = await keepPictures(PAGE, {}, async (written) => {
    asked.push(written)
    return written === '9' ? null : data(written === '1' ? 'A' : 'B')
  })
  expect(asked).toEqual(['1', '2', '9'])
  const [one, two] = Object.keys(kept.pictures)
  expect(one).toMatch(/^img-[0-9a-f]{12}$/)
  expect(kept.text).toBe(`[pagina] A
imagem: anexo ${one} | O seu ||segredo||
[passos]
- Um
  imagem: ||anexo ${two}||
- Dois
- Tres
  imagem: anexo ${one}`)
  expect(kept.missing).toEqual(['9'])
  const again = await keepPictures(kept.text, kept.pictures, async () => {
    throw new Error('it is already here')
  })
  expect(again).toMatchObject({ text: kept.text, pictures: kept.pictures, missing: [] })
  expect(picturesOf(kept.pictures, [`imagem: anexo ${two}`, null])).toEqual({
    [two!]: data('B')
  })
})

it('takes no more than a page can hold, and nothing that is no picture', async () => {
  const big = data('A', MOST_PICTURES_LETTERS)
  const text = 'imagem: anexo 1'
  expect((await keepPictures(text, {}, async () => big)).pictures).toEqual({})
  const told = await keepPictures('imagem: anexo 9 | O seu anel', {}, async () => null)
  expect(told).toMatchObject({
    text: 'imagem: anexo img-000000000000 | O seu anel',
    missing: ['9']
  })
  expect((await keepPictures(told.text, {}, async () => null)).missing).toEqual([])
  const code = 'data:text/html;base64,AAAA'
  expect((await keepPictures(text, {}, async () => code)).pictures).toEqual({})
  // A name of another page is nobody's here.
  const other = await keepPictures('imagem: anexo img-0123456789ab', {}, async () => data('A'))
  expect(other).toMatchObject({ text: '', pictures: {} })
})

it('opens from the disk only pictures', () => {
  const good = { 'img-0123456789ab': data('A') }
  expect(picturesIn({ ...good, 'img-x': data('A'), 'img-aaaaaaaaaaaa': '<svg>' })).toEqual(good)
  expect(picturesIn('x')).toBeUndefined()
  expect(picturesIn(null)).toBeUndefined()
})
