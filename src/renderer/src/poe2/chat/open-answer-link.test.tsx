// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'
import { openAnswerLink } from './open-answer-link'

const openPage = vi.hoisted(() => vi.fn())
vi.mock('../browser/open-page', () => ({ openPage }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const TRADE = 'https://www.pathofexile.com/trade2'
const WIKI = 'https://www.poe2wiki.net/'
const place = document.createElement('div')
document.body.append(place)
const root = createRoot(place)

beforeEach(() => {
  openPage.mockClear()
  act(() =>
    root.render(
      <div onClickCapture={openAnswerLink} onAuxClickCapture={openAnswerLink}>
        <div data-native-chat-message-author="agent">
          <div className="native-chat-markdown">
            <a id="trade" href={TRADE}>
              <b>trocas</b>
            </a>
            <a id="wiki" href={WIKI}>
              wiki
            </a>
            <a id="file" href="file:///C:/a.txt">
              arquivo
            </a>
            <span data-native-chat-remote-image-gate="">
              <a id="image" href="http://a.com/b.png">
                Abrir no navegador
              </a>
            </span>
          </div>
          <a id="verify" href="https://accounts.google.com/">
            Entrar
          </a>
        </div>
        <div className="native-chat-markdown">
          <a id="notice" href="https://claude.ai/login">
            Entrar
          </a>
        </div>
      </div>
    )
  )
})

/** Whether the window was left to follow the link by itself. */
function press(find: string, name = 'click', more: MouseEventInit = {}): boolean {
  const event = new MouseEvent(name, { bubbles: true, cancelable: true, detail: 1, ...more })
  document.querySelector(find)?.dispatchEvent(event)
  return !event.defaultPrevented
}

it('opens a site by the app, whatever the button or key held', () => {
  expect(press('#wiki')).toBe(false)
  expect(press('#trade b')).toBe(false)
  expect(press('#wiki', 'click', { ctrlKey: true })).toBe(false)
  expect(press('#wiki', 'auxclick', { button: 1 })).toBe(false)
  expect(openPage.mock.calls).toEqual([[WIKI], [TRADE], [WIKI], [WIKI]])
})

it('a double click opens once, and the right button nothing', () => {
  press('#trade')
  expect(press('#trade', 'click', { detail: 2 })).toBe(false)
  expect(press('#wiki', 'auxclick', { button: 2 })).toBe(true)
  expect(openPage).toHaveBeenCalledExactlyOnceWith(TRADE)
})

it.each(['#verify', '#notice', '#file', '#image'])('leaves %s as it was', (find) => {
  expect(press(find)).toBe(true)
  expect(openPage).not.toHaveBeenCalled()
})
