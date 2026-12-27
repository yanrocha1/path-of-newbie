import { describe, expect, it } from 'vitest'
import { withoutMarks } from '../read-marks'
import { readAtlasBlock } from './atlas-block'

const BLOCK = '```poe2-atlas\n{"tree":1,"steps":[{"point":101}]}\n```'
const said = { tree: 1, steps: [{ point: 101 }] }

describe('the block that proposes Atlas steps', () => {
  it('leaves the answer and hands over what it says', () => {
    expect(readAtlasBlock(`Go left.\n\n${BLOCK}\n`)).toEqual({ text: 'Go left.', suggestion: said })
    expect(readAtlasBlock(`A\n${BLOCK}\nB`)).toEqual({ text: 'A\nB', suggestion: said })
    expect(withoutMarks(`Go left.\n\n${BLOCK}`)).toBe('Go left.')
  })

  it('never shows a piece of itself while it arrives, and proposes nothing before its end', () => {
    const answer = `Go left.\n\n${BLOCK}`
    for (let end = 0; end < answer.length; end += 1) {
      const { text, suggestion } = readAtlasBlock(answer.slice(0, end), true)
      expect('Go left.\n\n'.startsWith(text)).toBe(true)
      expect(suggestion).toBeUndefined()
    }
  })

  it('leaves other code alone, also when it only talks about the block', () => {
    for (const other of ['```js\nlet a\n```', `~~~~md\n${BLOCK}\n~~~~`, 'use `poe2-atlas` here']) {
      expect(readAtlasBlock(other)).toEqual({ text: other, suggestion: undefined })
    }
    expect(readAtlasBlock('a\n```python', true).text).toBe('a\n```python')
  })

  const fenced = (inside: string): string => `\`\`\`poe2-atlas\n${inside}\n\`\`\``

  it('hands over nothing readable for a broken or huge one', () => {
    expect(readAtlasBlock(fenced('{"tree":'))).toEqual({ text: '', suggestion: null })
    const huge = JSON.stringify({ tree: 1, title: 'a'.repeat(30_000) })
    expect(readAtlasBlock(fenced(huge))).toEqual({ text: '', suggestion: null })
  })

  it('counts only the first one, also when it is broken or was left open', () => {
    expect(readAtlasBlock(`${BLOCK}\n${fenced('{"tree":2}')}`).suggestion).toEqual(said)
    expect(readAtlasBlock(`${fenced('{"tree":')}\n${BLOCK}`)).toEqual({
      text: '',
      suggestion: null
    })
    expect(readAtlasBlock(`\`\`\`poe2-atlas\n{"tree":\nGo on.\n${BLOCK}`)).toEqual({
      text: 'Go on.',
      suggestion: null
    })
  })

  it('never hides the words after one that has no end', () => {
    const open = '```poe2-atlas\n{"tree":1,\n "steps":[{"point":101}]}'
    expect(readAtlasBlock(open)).toEqual({ text: '', suggestion: null })
    expect(readAtlasBlock(`Left.\n${open}\n\nThen rest.\n- 1 map`)).toEqual({
      text: 'Left.\nThen rest.\n- 1 map',
      suggestion: null
    })
    expect(readAtlasBlock(`${open}\nThen this:\n\`\`\`js\nlet a\n\`\`\``).text).toBe(
      'Then this:\n```js\nlet a\n```'
    )
    expect(readAtlasBlock(`${open}\nThen re`, true)).toEqual({
      text: 'Then re',
      suggestion: undefined
    })
  })

  it.each([
    '[Maps] first, then the rest.',
    '"Calm maps" pay off.',
    '"Calm maps", "then the rest"',
    '{Maps} first.',
    ': and then the rest',
    ', and then the rest',
    '"Tip": go slowly',
    '3 maps, then the rest',
    'true, that pays off'
  ])('never swallows the line "%s" after one left open', (line) => {
    const cuts = [
      '{"tree":1,"steps":[{"point":101}]}',
      '{"tree":1,\n "steps":[{"point":101}',
      '{"tree":1,',
      '{"tree":',
      '{"tree":1,"title":"Cut',
      ''
    ]
    for (const cut of cuts) {
      const text = `Left.\n${line}\nThe end.`
      expect(readAtlasBlock(`Left.\n\`\`\`poe2-atlas\n${cut}\n${line}\nThe end.`)).toEqual({
        text,
        suggestion: null
      })
    }
    // Also stuck to the end of the block.
    expect(readAtlasBlock(`Left.\n\`\`\`poe2-atlas\n${cuts[0]} ${line}`).text).toBe(
      `Left.\n${line}`
    )
  })

  const JSON_STEPS = '{"tree":1,"steps":[{"point":101,"reason":"Hidden"}]}'
  const PRETTY = JSON.stringify(JSON.parse(JSON_STEPS), null, 2)
  const indented = (text: string): string => text.replace(/\n/g, '\n  ')

  it.each([
    ['in a list', `A\n- ${indented(`\`\`\`poe2-atlas\n${PRETTY}\n\`\`\``)}\nB`],
    ['in a numbered list', `A\n1. \`\`\`poe2-atlas\n${JSON_STEPS}\n\`\`\`\nB`],
    ['in a list, as other code', `A\n- ${indented(`\`\`\`json\n${PRETTY}\n\`\`\``)}\nB`],
    ['in a quote, as other code', `A\n> \`\`\`json\n> ${JSON_STEPS}\n> \`\`\`\nB`],
    ['after words', `A \`\`\`poe2-atlas\n${PRETTY}\n\`\`\`\nB`],
    ['in one line', `A \`\`\`poe2-atlas ${JSON_STEPS}\`\`\` B`],
    ['stuck to its name', `A\`\`\`poe2-atlas${JSON_STEPS}\n\`\`\`\nB`],
    ['after words, as other code', `A \`\`\`json\n${PRETTY}\n\`\`\`\nB`],
    ['without its marks', `A\npoe2-atlas\n${PRETTY}\nB`]
  ])('is never shown raw %s, and proposes nothing from there', (_, answer) => {
    expect(readAtlasBlock(answer)).toEqual({ text: 'A\nB', suggestion: null })
    expect(readAtlasBlock(`${answer}\n${BLOCK}`)).toEqual({ text: 'A\nB', suggestion: said })
  })

  it('never shows a piece of one in a list or stuck to words while it arrives', () => {
    for (const start of ['A\n- ', 'A ']) {
      const answer = `${start}\`\`\`poe2-atlas\n${PRETTY}\n\`\`\``
      for (let end = answer.indexOf('```') + 3; end <= answer.length; end += 1) {
        expect(readAtlasBlock(answer.slice(0, end), true).text.trim()).toBe('A')
      }
    }
  })

  it('still reads one that comes after a code in a list', () => {
    const code = 'A\n- ```\n  let a\n  ```\n'
    expect(readAtlasBlock(`${code}\n${BLOCK}`)).toEqual({
      text: code.trimEnd(),
      suggestion: said
    })
    const inline = 'Write ```poe2-atlas and``` no more'
    expect(readAtlasBlock(inline)).toEqual({ text: inline, suggestion: undefined })
  })

  it('takes no steps from a quote or from code, and does not show them raw either', () => {
    const json = '{"tree":1,"steps":[{"point":101,"reason":"Hidden"}]}'
    const indented = `     \`\`\`poe2-atlas\n     ${json}\n     \`\`\``
    const quoted = `> \`\`\`poe2-atlas\n> ${json}\n> \`\`\``
    for (const wrong of [indented, quoted, `\`\`\`json\n${json}\n\`\`\``]) {
      expect(readAtlasBlock(`A\n${wrong}\nB`)).toEqual({ text: 'A\nB', suggestion: null })
      expect(readAtlasBlock(`${wrong}\n${BLOCK}`)).toEqual({ text: '', suggestion: said })
    }
  })
})
