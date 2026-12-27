import { expect, it } from 'vitest'
import { shownForReport } from './shown-words'

const BLOCK =
  '```poe2-atlas\n{"tree":1,"title":"Secret Boss idea","steps":[{"point":101,"reason":"Secret Place"}]}\n```'

it('has none of what the card of the Atlas steps hides', () => {
  expect(shownForReport('ai', `Go left.\n\n${BLOCK}`)).toEqual([{ from: 'ai', text: 'Go left.' }])
  expect(shownForReport('ai', BLOCK)).toEqual([])
  expect(shownForReport('person', `Why this?\n${BLOCK}`)).toEqual([
    { from: 'person', text: 'Why this?' }
  ])
  // Cut only after the block left: a block cut in half would not be read as one.
  const [long] = shownForReport('ai', `${'word '.repeat(790)}\n${BLOCK}`)
  expect(long?.text).not.toMatch(/Secret|poe2-atlas/)
})

it('has the words of the marks, as the screen does', () => {
  expect(shownForReport('ai', 'Change your [ring](poe2:item:ring1).')).toEqual([
    { from: 'ai', text: 'Change your ring.' }
  ])
})

it('leaves out all of a block that an interrupted answer left open', () => {
  const cut = `Go left.\n\n${BLOCK.slice(0, 60)}","note":"Secret\nPlace and`
  expect(shownForReport('ai', cut, true)).toEqual([{ from: 'ai', text: 'Go left.' }])
})
