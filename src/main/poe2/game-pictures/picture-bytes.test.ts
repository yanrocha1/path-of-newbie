import { expect, it } from 'vitest'
import { MOST_PHOTO_BYTES, MOST_PICTURE_BYTES, pictureType } from './picture-bytes'
import { madeUpPng, madeUpWebp } from './picture-samples.test-support'

it('knows a real PNG and a real WebP', () => {
  expect(pictureType(madeUpPng())).toBe('image/png')
  expect(pictureType(madeUpWebp())).toBe('image/webp')
})

it.each([
  ['nothing', Buffer.alloc(0)],
  ['a page', Buffer.from(`<!doctype html>${' '.repeat(100)}`)],
  ['a drawing with code', Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg">${' '.repeat(80)}`)],
  ['only the start of a PNG', Buffer.concat([madeUpPng().subarray(0, 8), Buffer.alloc(100)])],
  ['half a PNG', madeUpPng().subarray(0, -12)],
  ['a PNG with something after it', Buffer.concat([madeUpPng(), Buffer.from('<script>')])],
  ['a PNG too wide to open', madeUpPng({ side: 2049 })],
  ['half a WebP', madeUpWebp().subarray(0, -4)],
  ['a sound in the same wrapping', Buffer.from(madeUpWebp()).fill('WAVE', 8, 12)],
  ['a PNG over 300 KB', madeUpPng({ padding: MOST_PICTURE_BYTES })]
])('refuses %s', (_what, bytes) => {
  expect(pictureType(bytes)).toBeNull()
})

/** Only what says that it is a JPEG: where it starts, its size, its picture and its end. */
const jpeg = (width = 640, height = 400): Buffer => {
  const size = Buffer.from([0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 1, 1, 0x11, 0])
  size.writeUInt16BE(height, 5)
  size.writeUInt16BE(width, 7)
  const scan = Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 1, 2, 3, 0xff, 0xd9])
  return Buffer.concat([Buffer.from([0xff, 0xd8]), size, scan])
}

it('takes a larger picture and a JPEG only from the wiki', () => {
  const large = madeUpPng({ padding: MOST_PICTURE_BYTES })
  expect([pictureType(large), pictureType(large, true)]).toEqual([null, 'image/png'])
  const photo = madeUpPng({ padding: 3_900 * 1024 })
  expect(pictureType(photo, true)).toBe('image/png')
  expect([pictureType(jpeg()), pictureType(jpeg(), true)]).toEqual([null, 'image/jpeg'])
  expect(pictureType(madeUpPng({ padding: MOST_PHOTO_BYTES }), true)).toBeNull()
  expect(pictureType(jpeg(5000), true)).toBeNull()
  expect(pictureType(jpeg().subarray(0, -2), true)).toBeNull()
  expect(pictureType(Buffer.concat([jpeg(), Buffer.from('<script>')]), true)).toBeNull()
})
