// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { focusQuestion } from './focus-question'

const COMPOSE = '<form class="poe2-compose"><textarea id="question"></textarea></form>'
const TALK = '<form class="talk-field"><textarea id="link"></textarea></form>'
const frame = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(done))

afterEach(() => document.body.replaceChildren())

it.each([
  ['the question', COMPOSE, 'question'],
  ['the link, with the question hidden behind the talk', COMPOSE + TALK, 'link']
])('puts the cursor in the field of %s', async (_, html, id) => {
  document.body.innerHTML = html
  focusQuestion()
  await frame()
  expect(document.activeElement?.id).toBe(id)
})
