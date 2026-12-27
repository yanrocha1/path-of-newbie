import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PRINT_MAX_BYTES } from '../../shared/poe2/print-image'
import { assertOnlyKeptPrints, onlyPrintImage, sentPrintPath } from './print-image-policy'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const UUID = '0b0f6f0e-3c1a-4f6e-9d55-2f1f6f1f9a01'

describe('keeping a picture', () => {
  it('passes on the picture and nothing else that was asked', () => {
    const eventImageBytes = new Uint8Array(PNG)
    expect(onlyPrintImage({ eventImageBytes, connectionId: 'server', fileName: '../x' })).toEqual({
      forNativeChatDraft: true,
      forStructuredChat: true,
      eventImageBytes,
      eventImageOnly: true
    })
  })

  it.each([
    ['nothing, which would read the clipboard', undefined],
    ['no bytes', {}],
    ['a list posing as bytes', { eventImageBytes: PNG }],
    ['a program', { eventImageBytes: new Uint8Array([0x4d, 0x5a, 0x90, 0x00]) }],
    ['a WebP, which main cannot open', { eventImageBytes: Buffer.from('RIFF0000WEBP') }]
  ])('refuses %s', (_, request) => {
    expect(() => onlyPrintImage(request)).toThrow('not a picture')
  })

  it('refuses a picture over the limit', () => {
    const eventImageBytes = new Uint8Array(PRINT_MAX_BYTES + 1)
    eventImageBytes.set(PNG)
    expect(() => onlyPrintImage({ eventImageBytes })).toThrow('not a picture')
  })
})

describe('showing back a sent picture', () => {
  let root = ''
  let userData = ''
  let sent = ''
  const access = { kind: 'chat-image' }
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'poe2-print-'))
    userData = path.join(root, 'data')
    const folder = path.join(userData, 'agent-session-attachments', UUID)
    mkdirSync(folder, { recursive: true })
    sent = path.join(folder, 'print.png')
    writeFileSync(sent, Buffer.from(PNG))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('finds one the conversation keeps', () => {
    expect(sentPrintPath({ filePath: sent, access }, userData)).toMatch(/print\.png$/)
  })

  it('refuses other files, other kinds of access and other computers', () => {
    const elsewhere = path.join(root, 'agent-session-attachments', UUID, 'print.png')
    mkdirSync(path.dirname(elsewhere), { recursive: true })
    writeFileSync(elsewhere, Buffer.from(PNG))
    const text = path.join(path.dirname(sent), 'login.json')
    writeFileSync(text, '{}')
    for (const request of [
      { filePath: elsewhere, access },
      { filePath: text, access },
      { filePath: sent },
      { filePath: sent, access: { kind: 'other' } },
      { filePath: sent, access, connectionId: 'server' },
      { filePath: path.join(path.dirname(sent), '..', '..', 'orca.png'), access }
    ]) {
      expect(sentPrintPath(request, userData)).toBeNull()
    }
  })

  it('lets a message carry only pictures from there', () => {
    const message = (block: object, skills?: object[]): object => ({
      envelope: {},
      body: { kind: 'message', blocks: [{ type: 'text', text: 'oi' }, block], skills }
    })
    const check = (params: object) => () => assertOnlyKeptPrints(params, userData)
    expect(check(message({ type: 'image-ref', path: sent }))).not.toThrow()
    for (const block of [
      { type: 'image-ref', path: path.join(root, 'private.png') },
      { type: 'image-ref', path: '\\\\server\\share\\private.png' },
      { type: 'image-ref', url: 'https://example.com/a.png' },
      { type: 'image-ref', path: sent, url: 'https://example.com/a.png' },
      { type: 'image-ref' }
    ]) {
      expect(check(message(block))).toThrow('not a picture this app keeps')
    }
    expect(check(message({ type: 'text' }, [{ name: 'x', path: 'C:/x' }]))).toThrow('no skills')
  })

  it('refuses a folder link that leads out of the store', () => {
    const outside = path.join(root, 'outside')
    mkdirSync(outside)
    writeFileSync(path.join(outside, 'print.png'), Buffer.from(PNG))
    const link = path.join(userData, 'agent-session-attachments', UUID.replace('01', '02'))
    symlinkSync(outside, link, 'junction')
    expect(sentPrintPath({ filePath: path.join(link, 'print.png'), access }, userData)).toBeNull()
  })
})
