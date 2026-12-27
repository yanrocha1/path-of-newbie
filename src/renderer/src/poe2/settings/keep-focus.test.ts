// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { keepFocus } from './keep-focus'

let hidden: string[] = []
const at = (id: string): HTMLElement => document.getElementById(id) ?? document.body

beforeEach(() => {
  document.body.innerHTML = `<div id="window" tabindex="-1">
    <div class="settings-menu"><button id="other"></button><button id="current" aria-current="page"></button></div>
    <span class="settings-back"><button id="back"></button></span></div>`
  hidden = []
  for (const id of ['other', 'current', 'back']) {
    at(id).checkVisibility = () => !hidden.includes(id)
  }
})

it.each([
  ['a page opens in a narrow window', 'other', ['other', 'current'], 'back'],
  ['a narrow window goes back to the menu', 'back', ['back'], 'current'],
  ['a wide window changes page', 'other', ['back'], 'other'],
  ['the pressed row is gone in a wide window', '', ['back'], 'current']
])('keeps the keyboard inside when %s', (_, from, gone, to) => {
  at(from).focus()
  hidden = gone
  keepFocus(at('window'))
  expect(document.activeElement).toBe(at(to))
})
