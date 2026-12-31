// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, expect, it } from 'vitest'

const FILES = ['poe2-shell.css', 'poe2-parts.css', 'poe2-chat.css', '../shell/shell.css']

/** The rules without their @scope, which this DOM does not know. */
const unscoped = (css: string): string =>
  css.replace(/^@scope [^{]*\{\n([\s\S]*?)^\}/gm, (_scope, rules: string) => rules)

const styleOf = (selector: string): CSSStyleDeclaration =>
  getComputedStyle(document.querySelector(selector)!)

beforeEach(() => {
  document.head.innerHTML = FILES.map((file) => {
    const css = readFileSync(path.join(import.meta.dirname, file), 'utf8').replaceAll('\r\n', '\n')
    return `<style>${unscoped(css)}</style>`
  }).join('')
})

it('gives the conversation the whole window while the panel is hidden, and its own width beside it', () => {
  document.body.innerHTML =
    '<div class="poe2"><div class="shell talking"><div class="left-side"></div><main></main></div></div>'
  document.querySelector<HTMLElement>('.shell')!.style.setProperty('--poe2-chat-width', '500px')
  expect(styleOf('.left-side').width).toContain('500px')
  document.querySelector('.shell')!.classList.add('alone')
  expect(styleOf('.left-side').width).toBe('100%')
  expect(styleOf('main').display).toBe('none')
})

it('lets the steps scroll above a conversation, and never the field to write in', () => {
  document.body.innerHTML =
    '<div class="poe2"><div class="chat-stage"><div class="account"></div><div class="poe2-chat"></div></div></div>'
  expect(styleOf('.account')).toMatchObject({ overflow: 'auto', minHeight: '0' })
  const chat = styleOf('.poe2-chat')
  expect(chat.flexShrink).toBe('0')
  expect(chat.minHeight).toMatch(/px/)
})

it('lets a notice scroll in its own place, and keeps the room of the field to write in', () => {
  document.body.innerHTML =
    '<div class="poe2"><div class="chat-column"><div class="app-notices"><div class="slot"></div></div><div class="chat-stage"></div></div></div>'
  expect(styleOf('.slot')).toMatchObject({ overflow: 'auto', minHeight: '0', flexShrink: '1' })
  expect(styleOf('.chat-stage').minHeight).toMatch(/px/)
})

it('gives the button of a new phase a line of its own only in the conversation', () => {
  const notice =
    '<section class="status-notice"><div><dl class="phase-change"></dl></div><div class="campaign-answers"></div></section>'
  document.body.innerHTML = `<div class="poe2">${notice}</div>`
  expect(styleOf('.campaign-answers').flexBasis).not.toBe('100%')
  document.body.innerHTML = `<div class="poe2"><div class="chat-column">${notice}</div></div>`
  expect(styleOf('.campaign-answers').flexBasis).toBe('100%')
})
