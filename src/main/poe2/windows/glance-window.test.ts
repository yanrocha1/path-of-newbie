import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {}, BrowserWindow: class {} }))
vi.mock('../../ipc/ui', () => ({ getTrustedUIRendererWindow: () => null }))
const { isOwnRequest } = await import('./glance-window')

const FOLDER = resolve('out/renderer')
const PAGE = join(FOLDER, 'glance.html')
const fileAt = (...path: string[]): string => pathToFileURL(join(FOLDER, ...path)).href

it('loads only its own files', () => {
  for (const url of [`${fileAt('glance.html')}#mini`, fileAt('assets', 'art a.png')]) {
    expect(isOwnRequest(url, undefined, PAGE)).toBe(true)
  }
  for (const url of [
    fileAt('index.html'),
    fileAt('assets'),
    fileAt('..', 'secret.txt'),
    `${fileAt('assets')}/%2e%2e/%2e%2e/secret.txt`,
    `${fileAt('assets')}/..%2f..%2fsecret.txt`,
    fileAt('assets-of-others', 'a.png'),
    'file:///C:/Users/me/notes.txt',
    'file://server/share/a.png',
    'file:////server/share/a.png',
    'file:///%zz',
    'file:'
  ]) {
    expect(isOwnRequest(url, undefined, PAGE), url).toBe(false)
  }
  expect(isOwnRequest('data:image/png;base64,AA', undefined, PAGE)).toBe(true)
  for (const url of ['http://127.0.0.1:8080/', 'https://example.com/', 'ws://localhost:1/']) {
    expect(isOwnRequest(url, undefined, PAGE)).toBe(false)
    expect(isOwnRequest(url, 'http://localhost:5173', PAGE)).toBe(false)
  }
  expect(isOwnRequest('ws://localhost:5173/?token=a', 'http://localhost:5173', PAGE)).toBe(true)
})
