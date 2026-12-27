import { describe, expect, it } from 'vitest'
import { withoutMarks } from '../read-marks'
import { readAtlasBlock } from './atlas-block'

const STEPS = {
  tree: 1,
  title: 'Hidden idea',
  steps: [
    { point: 101, option: 2, reason: 'Hidden "one", {two} [3]: \\ and\nmore' },
    { point: 102, reason: 'Hidden, "tree": 1' }
  ]
}
const ONE_LINE = JSON.stringify(STEPS)
const PRETTY = JSON.stringify(STEPS, null, 2)
const windows = (text: string): string => text.replace(/\n/g, '\r\n')

const FORMS: readonly (readonly [string, string, string, string])[] = [
  ['fenced', 'Left.\n\n', '```poe2-atlas\n', '\n```'],
  ['with other marks', 'Left.\n', '~~~~poe2-atlas\n', '\n~~~~'],
  ['in the line of its name', 'Left.\n', '```poe2-atlas ', '```'],
  ['after words', 'Left. ', '```poe2-atlas\n', '\n```'],
  ['without a fence', 'Left.\n', 'poe2-atlas\n', '\n'],
  ['without a fence, in the line of its name', 'Left.\n', 'poe2-atlas: ', '\n'],
  ['as other code', 'Left.\n', '```json\n', '\n```'],
  ['as other code after words', 'Left. ', '```json\n', '\n```'],
  ['as code without a name', 'Left.\n', '```\n', '\n```'],
  ['in a quote', 'Left.\n', '> ```poe2-atlas\n', '\n> ```'],
  ['in a list', 'Left.\n', '- ```poe2-atlas\n', '\n  ```'],
  ['in a list, as other code', 'Left.\n', '- ```json\n', '\n  ```']
]
const CASES = FORMS.flatMap(([how, before, name, end]) =>
  [ONE_LINE, PRETTY].flatMap((json) =>
    [false, true].map((isWindows) => {
      const lead = name.startsWith('>') ? '> ' : name.startsWith('-') ? '  ' : ''
      const whole = `${name}${json.replace(/^/gm, lead).slice(name.endsWith('\n') ? 0 : lead.length)}${end}`
      const lines = `${json === PRETTY ? 'many lines' : 'one line'}${isWindows ? ', \\r\\n' : ''}`
      return {
        named: `${how}, ${lines}`,
        before: isWindows ? windows(before) : before,
        name: isWindows ? windows(name) : name,
        block: isWindows ? windows(whole) : whole,
        newLine: isWindows ? '\r\n' : '\n'
      }
    })
  )
)
/** From the first letter of its JSON on, nothing of it can show. */
const cutsOf = ({ name, block }: (typeof CASES)[number]): string[] =>
  Array.from({ length: block.length - name.length }, (_, index) =>
    block.slice(0, name.length + index + 1)
  ).filter((cut) => cut.includes('{'))

describe('an answer that stopped inside its block', () => {
  it.each(CASES)('shows no piece of it $named', (one) => {
    for (const cut of cutsOf(one)) {
      const shown = readAtlasBlock(`${one.before}${cut}`).text
      expect(shown.trimEnd(), JSON.stringify(cut)).toBe('Left.')
      expect(withoutMarks(`${one.before}${cut}`).trimEnd()).toBe('Left.')
      expect(readAtlasBlock(`${one.before}${cut}`, true).text.trimEnd()).toBe('Left.')
    }
  })

  it.each(CASES)('keeps every word after it $named', (one) => {
    // Code of another name is only known by the first name in it.
    const cuts = cutsOf(one).filter((cut) => /poe2-atlas|"tree":/.test(cut))
    for (const cut of cuts) {
      for (const after of ['Then rest.', '"Calm maps" pay off.', '{Maps} first, then 3 more.']) {
        const { newLine } = one
        const shown = readAtlasBlock(
          `${one.before}${cut}${newLine}${newLine}${after}${newLine}End.`
        )
        expect(shown.text.replace(/\s+/g, ' '), JSON.stringify(cut)).toBe(`Left. ${after} End.`)
      }
    }
  })

  it('shows no name cut short either', () => {
    for (const cut of ['```poe2', '```poe2-at', '```poe2-atlas', '~~~poe2-atlas\r']) {
      expect(readAtlasBlock(`Left.\n${cut}`).text).toBe('Left.')
    }
  })

  it('shows no reason with quotes the AI forgot to escape', () => {
    const open = '```poe2-atlas\n{"tree":1,"steps":[{"point":101,"reason":"See "Hidden Place", now'
    for (const answer of [open, `${open}"`, `${open}"}`, `${open}"}]}`]) {
      expect(readAtlasBlock(answer).text).toBe('')
      expect(readAtlasBlock(`${answer}\nThen rest.`).text).toBe('Then rest.')
    }
  })

  it('leaves other code that stopped as it is', () => {
    for (const code of ['```json\n{"name":"x","steps":["boil', '```js\n{ let tree = 1']) {
      expect(readAtlasBlock(`Left.\n${code}`).text).toBe(`Left.\n${code}`)
    }
  })
})

it('is a card also with the line ends of Windows', () => {
  for (const json of [ONE_LINE, PRETTY]) {
    for (const start of ['```poe2-atlas\n', '```poe2-atlas ']) {
      expect(readAtlasBlock(windows(`Left.\n\n${start}${json}\n\`\`\`\nThen rest.\n`))).toEqual({
        text: 'Left.\n\nThen rest.',
        suggestion: STEPS
      })
    }
  }
  // A line end inside a text does not end the line of the block.
  const separated = { tree: 1, title: 'a\u2028b', steps: [{ point: 101 }] }
  expect(
    readAtlasBlock(`\`\`\`poe2-atlas ${JSON.stringify(separated)}\n\`\`\``).suggestion
  ).toEqual(separated)
  const untouched = 'Left.\r\nThe "steps" of poe2-atlas\r\n'
  expect(readAtlasBlock(untouched).text).toBe(untouched)
})
