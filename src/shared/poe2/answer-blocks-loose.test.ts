import { describe, expect, it } from 'vitest'
import { readAnswerBlocks } from './answer-blocks'

const SWAP_JSON = '{"kind":"point","add":"Zealot\'s Oath","remove":["Blood Magic"]}'
const LONG_SWAP =
  '{\n  "kind": "point",\n  "add": "Zealot\'s Oath",\n  "remove": ["Blood Magic"]\n}'
const ATLAS_JSON =
  '{"tree":1,"title":"Secret Boss","steps":[{"point":101,"reason":"Secret Place"}]}'
const SWAP = `\`\`\`poe2-swap\n${SWAP_JSON}\n\`\`\``
const ATLAS = `\`\`\`poe2-atlas\n${ATLAS_JSON}\n\`\`\``
const indented = (text: string, by = '  '): string => text.replaceAll('\n', `\n${by}`)
const RAW = /poe2|```|[{}[\]"]|kind|Zealot|Blood|tree|steps|Secret|\*/

/** What the AI writes when it does not follow the way it was asked to. */
const LOOSE_SWAPS = [
  ['after words', `Veja: ${SWAP}`],
  ['after words, in one line', `Veja: \`\`\`poe2-swap ${SWAP_JSON}\`\`\``],
  ['after words, with its JSON in the same line', `Veja: \`\`\`poe2-swap ${SWAP_JSON}\n\`\`\``],
  ['with its end stuck to the JSON', `Veja:\n\`\`\`poe2-swap\n${SWAP_JSON}\`\`\``],
  ['in a list', `Veja:\n- ${indented(SWAP)}`],
  ['in a numbered list', `Veja:\n1. ${indented(SWAP, '   ')}`],
  ['in a list, with the rest out of it', `Veja:\n- ${SWAP}`],
  ['inside an item', `Veja:\n- isto:\n\n    ${indented(SWAP, '    ')}`],
  ['after words of an item', `Veja:\n- isto: ${indented(SWAP)}`],
  ['in bold', `Veja:\n**poe2-swap**: ${SWAP_JSON}`],
  ['in bold, in many lines', `Veja:\n**poe2-swap**\n${LONG_SWAP}`],
  ['in bold, after words', `Veja **poe2-swap:** ${SWAP_JSON}`],
  ['in bold, in a list', `Veja:\n- **poe2-swap**: ${SWAP_JSON}`],
  ['without its marks, in many lines', `Veja:\npoe2-swap\n${LONG_SWAP}`],
  ['all in bold', `Veja:\n**poe2-swap: ${SWAP_JSON}**`]
] as const
const LOOSE_ATLAS = [
  ['after words', `E o mapa: ${ATLAS}`],
  ['in one line', `E o mapa: \`\`\`poe2-atlas ${ATLAS_JSON}\`\`\``],
  ['in a list', `E o mapa:\n- ${indented(ATLAS)}`],
  ['inside an item', `E o mapa:\n- isto:\n\n    ${indented(ATLAS, '    ')}`],
  ['in bold', `E o mapa:\n**poe2-atlas**: ${ATLAS_JSON}`],
  ['in bold, with the mark inside', `E o mapa:\n**poe2-atlas:** ${ATLAS_JSON}`],
  ['as asked', `E o mapa:\n\n${ATLAS}`]
] as const

describe('a block the AI did not give a line of its own', () => {
  it.each(LOOSE_SWAPS)('still is a swap %s, and is not shown', (_name, answer) => {
    const { text, swap } = readAnswerBlocks(`${answer}\n\nQuer ver?`)
    expect(swap).toMatchObject({ ok: true, suggestion: { add: "Zealot's Oath" } })
    expect(text).not.toMatch(RAW)
    expect(text).toMatch(/^Veja:?[^]*\nQuer ver\?$/)
  })

  it.each(LOOSE_ATLAS)(
    'is not shown with Atlas steps %s, whatever comes with it',
    (_name, atlas) => {
      for (const [, swap] of LOOSE_SWAPS) {
        for (const answer of [`${atlas}\n\n${swap}`, `${swap}\n\n${atlas}`]) {
          const read = readAnswerBlocks(`${answer}\n\nQuer ver?`)
          expect(read.text, answer).not.toMatch(RAW)
          expect(read.text).toMatch(/Quer ver\?$/)
          expect(read.swap, answer).toMatchObject({ ok: true })
        }
      }
    }
  )

  it('shows none of it while it arrives nor where it stops, and takes nothing back', () => {
    for (const [, swap] of LOOSE_SWAPS) {
      for (const [, atlas] of LOOSE_ATLAS) {
        const answer = `${swap}\n\n${atlas}\n\nQuer ver?`
        let shown = ''
        for (let end = 0; end <= answer.length; end += 1) {
          const cut = answer.slice(0, end)
          const arriving = readAnswerBlocks(cut, true).text.trimEnd()
          expect(arriving, cut).not.toMatch(RAW)
          expect(arriving.startsWith(shown), JSON.stringify([cut, shown, arriving])).toBe(true)
          shown = arriving
          expect(readAnswerBlocks(cut, false, true).text, cut).not.toMatch(
            /[{}[\]"]|kind|Zealot|Blood|tree|steps|Secret/
          )
        }
      }
    }
  })

  it('leaves the words that only talk about it, and any other code of a list', () => {
    for (const answer of [
      'O bloco `poe2-swap {"kind"}` é do app.',
      'O bloco poe2-swap é do app.',
      'Chama-se **poe2-swap**.\nQuer ver?',
      'Escreva ```poe2-swap``` para trocar.',
      '- isto:\n  ```js\n  let a = {"b": 1}\n  ```\n- e isto',
      '- ```js\n  let a = 1\n  ```\n\nFim',
      '1. um\n2. dois\n\n- três\n-'
    ]) {
      expect(readAnswerBlocks(answer)).toMatchObject({ text: answer, swap: null })
    }
  })

  it('still reads a swap that comes after a code in a list', () => {
    const { text, swap } = readAnswerBlocks(`- \`\`\`js\n  let a = 1\n  \`\`\`\n\n${SWAP}`)
    expect(text).toBe('- ```js\n  let a = 1\n  ```')
    expect(swap).toMatchObject({ ok: true })
  })
})
