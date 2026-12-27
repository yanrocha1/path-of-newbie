import { expect, it } from 'vitest'
import { MOST_PICTURE_BYTES, pictureType } from './picture-bytes'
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
