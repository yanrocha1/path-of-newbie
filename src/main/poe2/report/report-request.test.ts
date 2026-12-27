import { describe, expect, it } from 'vitest'
import type { Poe2ReportRequest } from '../../../shared/poe2/report'
import { isReportRequest } from './report-request'

const GOOD: Poe2ReportRequest = {
  happened: 'fechou',
  expected: 'abrir',
  screen: 'build',
  language: 'pt',
  ai: 'claude',
  errors: ['TypeError'],
  includeBuild: false,
  conversation: null,
  images: [],
  name: ''
}

describe('the report request', () => {
  it('accepts exactly its fields', () => {
    expect(isReportRequest(GOOD)).toBe(true)
    expect(
      isReportRequest({
        ...GOOD,
        conversation: [{ from: 'person', text: 'oi' }],
        images: [1, 2, 3].map((byte) => new Uint8Array([byte])),
        name: 'Zé'
      })
    ).toBe(true)
  })

  const { images: _images, ...withoutImages } = GOOD
  it.each<[string, unknown]>([
    ['nothing', null],
    ['a list', [GOOD]],
    ['a field missing', withoutImages],
    ['a field too many', { ...GOOD, path: 'C:\\x' }],
    ['a hidden field too many', { ...GOOD, [Symbol('path')]: 'C:\\x' }],
    ['a field only inherited', Object.assign(Object.create({ images: [] }), withoutImages)],
    ['another screen', { ...GOOD, screen: 'C:\\Users' }],
    ['an AI that is a method of objects', { ...GOOD, ai: 'constructor' }],
    ['another language', { ...GOOD, language: 'fr' }],
    ['a text too long', { ...GOOD, happened: 'a'.repeat(4001) }],
    ['a text that is an object', { ...GOOD, happened: { toString: () => 'a' } }],
    ['too many errors', { ...GOOD, errors: Array.from({ length: 21 }, () => 'a') }],
    ['an error that is not text', { ...GOOD, errors: [1] }],
    ['a list with holes', { ...GOOD, errors: Array.from<string>({ length: 0 }).concat(Array(2)) }],
    ['a yes that is not one', { ...GOOD, includeBuild: 'yes' }],
    ['an unknown speaker', { ...GOOD, conversation: [{ from: 'system', text: 'a' }] }],
    ['a message field too many', { ...GOOD, conversation: [{ from: 'ai', text: 'a', id: '1' }] }],
    ['a picture address', { ...GOOD, images: ['file:///C:/x.png'] }],
    ['an empty picture', { ...GOOD, images: [new Uint8Array()] }],
    ['a huge picture', { ...GOOD, images: [new Uint8Array(10 * 1024 * 1024 + 1)] }],
    ['a fourth picture', { ...GOOD, images: [1, 2, 3, 4].map((byte) => new Uint8Array([byte])) }],
    ['a name as long as a text', { ...GOOD, name: 'a'.repeat(41) }]
  ])('refuses %s', (_name, request) => {
    expect(isReportRequest(request)).toBe(false)
  })
})
