import { describe, expect, it } from 'vitest'
import { readAnswerBlocks, withoutAnswerBlocks } from './answer-blocks'
import { withoutMarks } from './read-marks'

const SWAP =
  '```poe2-swap\n{"kind":"point","add":"Zealot\'s Oath","remove":["Blood Magic","Mind Over Matter"]}\n```'
const LONG_SWAP =
  '```poe2-swap\n{\n  "kind": "support",\n  "skill": "Contagion",\n  "add": "Magnified Area II"\n}\n```'
const ATLAS =
  '```poe2-atlas\n{"tree":1,"title":"Secret Boss","steps":[{"point":101,"option":1,"reason":"Secret Place"}]}\n```'
const RAW = /poe2|[`{}[\]"]|kind|Zealot|Blood|Matter|Contagion|Magnified|tree|steps|Secret/

const BOTH = [
  ['the swap first', SWAP, ATLAS],
  ['the Atlas first', ATLAS, SWAP],
  ['a swap of many lines first', LONG_SWAP, ATLAS],
  ['a swap of many lines last', ATLAS, LONG_SWAP]
] as const

describe('an answer with Atlas steps and a swap', () => {
  it.each(BOTH)('gives each to its card, with %s', (_name, first, second) => {
    for (const between of ['\n\n', '\n', '\n\nE no Atlas:\n\n']) {
      const { text, swap, atlasSteps } = readAnswerBlocks(
        `Troque isto.\n\n${first}${between}${second}`
      )
      expect(swap).toMatchObject({ ok: true })
      expect(atlasSteps).toMatchObject({ tree: 1, steps: [{ point: 101 }] })
      expect(text).not.toMatch(RAW)
      expect(text).toContain('Troque isto.')
      expect(text.includes('E no Atlas:')).toBe(between.includes('Atlas'))
    }
  })

  it.each(BOTH)('shows nothing raw wherever it stops, with %s', (_name, first, second) => {
    const answer = `Troque isto.\n\n${first}\n\n${second}`
    for (let end = 14; end <= answer.length; end += 1) {
      const cut = answer.slice(0, end)
      const { text } = readAnswerBlocks(cut)
      // The marks alone, or their first letters, can still be any code.
      expect(text.replace(/\n(?:`{1,3}|```p|```po|```poe)$/, ''), cut).not.toMatch(RAW)
      expect(withoutMarks(cut)).toBe(text)
    }
  })

  it.each(BOTH)(
    'takes back nothing it showed while it arrives, with %s',
    (_name, first, second) => {
      const answer = `Troque isto.\n\n${first}\n\nE no Atlas:\n\n${second}\n\nQuer ver?`
      let shown = ''
      for (let end = 0; end <= answer.length; end += 1) {
        const { text } = readAnswerBlocks(answer.slice(0, end), true)
        expect(text.trimEnd().startsWith(shown), answer.slice(0, end)).toBe(true)
        expect(text).not.toMatch(RAW)
        shown = text.trimEnd()
      }
      expect(shown).toMatch(/E no Atlas:\s+Quer ver\?$/)
    }
  )

  it.each([
    ['the swap', `${SWAP.slice(0, -4)}\n${ATLAS}`, { ok: true }, { tree: 1 }],
    ['a swap cut in the middle', `${SWAP.slice(0, 40)}\n${ATLAS}`, { ok: false }, { tree: 1 }],
    ['the Atlas', `${ATLAS.slice(0, -4)}\n${SWAP}`, { ok: true }, null]
  ])('still reads the other when %s has no end', (_name, blocks, swapped, steps) => {
    const { text, swap, atlasSteps } = readAnswerBlocks(`Troque isto.\n\n${blocks}`)
    expect(text).toBe('Troque isto.')
    expect(swap).toMatchObject(swapped)
    if (steps) {
      expect(atlasSteps).toMatchObject(steps)
    } else {
      expect(atlasSteps).toBe(null)
    }
  })

  it('loses no word after a swap that was cut', () => {
    const { text, swap } = readAnswerBlocks(
      'Troque.\n```poe2-swap\n{"kind":"support","skill":"Conta\nQuer ver "isto"?\n- 3 pontos'
    )
    expect(text).toBe('Troque.\nQuer ver "isto"?\n- 3 pontos')
    expect(swap).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('leaves other code and plain words alone', () => {
    for (const answer of [
      'Use isto:\n\n```js\nlet a = {"b": 1}\n```',
      'Use isto:\n\n```js\nlet a = {"b": 1}',
      'O filtro se chama poe2-s',
      'Veja:\n```'
    ]) {
      expect(withoutAnswerBlocks(answer)).toBe(answer)
    }
  })
})

describe('an answer that was interrupted', () => {
  const REASON = '```poe2-atlas\n{"tree":1,"title":"Secret Boss","steps":[{"point":101,"reason":"'
  const LEFT_OPEN = [
    ['a field nobody asked for', '```poe2-atlas\n{"tree":1,"name":"Secret Boss","steps":[{"poi'],
    ['a note', `${REASON}Secret Place","note":"Secret Pact and so`],
    ['a line end inside a text', `${REASON}Secret Place\nthen Secret Pact, which`],
    ['a quote inside a text', `${REASON}the "Secret Place" of Secret Pact: go`],
    ['many lines', '```poe2-atlas\n{\n  "tree": 1,\n  "why": "Secret\nPlace",\n  "steps": [\n    {']
  ] as const

  it.each(LEFT_OPEN)('hides all the block it left open, with %s', (_name, block) => {
    for (let end = '```poe2-a'.length; end <= block.length; end += 1) {
      const cut = `Comece aqui.\n\n${block.slice(0, end)}`
      const read = readAnswerBlocks(cut, false, true)
      expect(read.text.trimEnd(), cut).toBe('Comece aqui.')
      expect(read.atlasSteps ?? null).toBe(null)
      expect(read.isAtlasCut, cut).toBe(end >= '```poe2-atlas'.length)
    }
  })

  it('also hides a swap left open, after Atlas steps that are whole', () => {
    const swap = '```poe2-swap\n{"kind":"point","note":"Blood\nMagic","add":"Zealot'
    const read = readAnswerBlocks(`Comece aqui.\n\n${ATLAS}\n\n${swap}`, false, true)
    expect(read.text).toBe('Comece aqui.')
    expect(read.swap).toEqual({ ok: false, reason: 'cut' })
    expect(read).toMatchObject({ atlasSteps: { tree: 1 }, isAtlasCut: false })
  })

  it('changes nothing in a block that got to its end', () => {
    for (const answer of [
      `Comece aqui.\n\n${ATLAS}\n\nDepois`,
      `Comece aqui.\n\n${SWAP}\n\nDepois`,
      `Comece aqui.\n\n${ATLAS.slice(0, -4)}\n\nDepois disso, jogue com cal`,
      `Comece aqui.\n\n${SWAP.slice(0, -4)}\n\nDepois disso, jogue com cal`,
      `${ATLAS}\n\n${SWAP}`
    ]) {
      expect(readAnswerBlocks(answer, false, true)).toEqual(readAnswerBlocks(answer))
    }
  })

  it('takes back nothing it showed while it arrived', () => {
    for (const block of [ATLAS, SWAP, LONG_SWAP, ...LEFT_OPEN.map(([, one]) => one)]) {
      const answer = `Comece aqui.\n\n${block}`
      for (let end = 0; end <= answer.length; end += 1) {
        const cut = answer.slice(0, end)
        const shown = readAnswerBlocks(cut, true).text.trimEnd()
        expect(readAnswerBlocks(cut, false, true).text.startsWith(shown), cut).toBe(true)
      }
    }
  })
})
