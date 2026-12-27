// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRootBoundary } from './AppRootBoundary'

const SCRIPT = readFileSync(
  path.resolve(__dirname, '../../../public/poe2-start-failure.js'),
  'utf8'
)

function screen(): HTMLElement | null {
  return document.getElementById('poe2-start-failure')
}

/** Mutation observers report in a microtask, before the fake clock moves. */
async function wait(ms: number): Promise<void> {
  await Promise.resolve()
  await vi.advanceTimersByTimeAsync(ms)
}

function appears(): void {
  document.getElementById('root')?.append(document.createElement('div'))
}

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

describe('the screen for when the app cannot open', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    document.body.innerHTML = '<div id="root"></div>'
    Object.defineProperty(document, 'currentScript', {
      configurable: true,
      value: { src: 'http://localhost/poe2-start-failure.js' }
    })
    new Function(SCRIPT)()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('appears after an error while the window is still empty', async () => {
    window.dispatchEvent(new Event('error'))
    await wait(2000)
    expect(screen()?.querySelector('h1')?.textContent).toBe('O app não conseguiu abrir')
    expect(screen()?.querySelector('button')?.textContent).toBe('Tentar de novo')
  })

  it('appears when nothing happened for a long time, even without an error', async () => {
    await wait(10000)
    expect(screen()).toBeNull()
    await wait(11000)
    expect(screen()).not.toBeNull()
  })

  it('appears when the app is taken down after opening', async () => {
    appears()
    await wait(0)
    document.getElementById('root')?.replaceChildren()
    await wait(2000)
    expect(screen()).not.toBeNull()
  })

  it('stays away from an app that opened, whatever fails later', async () => {
    appears()
    await wait(0)
    window.dispatchEvent(new Event('error'))
    await wait(60000)
    expect(screen()).toBeNull()
  })

  it('leaves when a slow app opens after all', async () => {
    await wait(21000)
    expect(screen()).not.toBeNull()
    appears()
    await wait(0)
    expect(screen()).toBeNull()
  })

  it('appears at once when the app breaks while drawing its first screen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const root = createRoot(document.getElementById('root')!)
    function Broken(): never {
      throw new Error('broken')
    }
    act(() => root.render(createElement(AppRootBoundary, null, createElement(Broken))))
    expect(screen()?.querySelector('h1')?.textContent).toBe('O app não conseguiu abrir')
    act(() => root.unmount())
  })

  it('speaks the language chosen in the app', async () => {
    localStorage.setItem('poe2.preferences.v1', JSON.stringify({ language: 'en' }))
    await wait(21000)
    expect(screen()?.querySelector('h1')?.textContent).toBe('The app could not open')
  })
})
