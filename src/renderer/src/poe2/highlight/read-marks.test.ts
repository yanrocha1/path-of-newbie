import { describe, expect, it } from 'vitest'
import {
  EXAMPLE_POINTS,
  findMarkTarget,
  markInstructions
} from '../../../../shared/poe2/highlight-targets'
import { EXAMPLE_GEMS } from '../data/example-build'
import { EXAMPLE_ATLAS, EXAMPLE_TREE } from '../data/example-paths'
import { createMarkReader, readMarks, withoutMarks } from '../../../../shared/poe2/read-marks'

const read = (source: string, arriving = false) =>
  readMarks(source, { arriving, find: findMarkTarget })

describe('readMarks', () => {
  it('lists up to 3 pieces in order of mention and leaves a fourth as plain words', () => {
    const answer = read(
      '[caos](poe2:stat:chaos), [anel](poe2:item:ring1), [fogo](poe2:stat:fire) e [gelo](poe2:stat:cold).'
    )
    expect(answer.targets).toEqual(['stat:chaos', 'item:ring1', 'stat:fire'])
    expect(answer.text).toBe(
      '[caos](poe2:stat:chaos), [anel](poe2:item:ring1), [fogo](poe2:stat:fire) e gelo.'
    )
  })

  it('counts a repeated piece once and keeps both mentions', () => {
    const answer = read(
      '[caos](poe2:stat:chaos) e [anel](poe2:item:ring1). [Esse caos](poe2:stat:chaos) sobe.'
    )
    expect(answer.targets).toEqual(['stat:chaos', 'item:ring1'])
    expect(answer.text).toContain('[Esse caos](poe2:stat:chaos)')
  })

  it.each([
    ['[caos](poe2:stat:chaos sobe', 'caos sobe'],
    ['[caos](poe2:stat', 'caos'],
    ['[caos](poe2:', 'caos'],
    ['[caos][poe2:stat:chaos] sobe', 'caos sobe'],
    ['caos (poe2:stat:chaos) sobe', 'caos sobe'],
    ['caos poe2:stat:chaos', 'caos'],
    ['[caos](poe2:javascript:alert(1)) sobe', 'caos sobe'],
    ['[bota](poe2:item:boot) velha', 'bota velha'],
    ['[chefe](poe2:boss:alguem)', 'chefe'],
    ['[chefe](POE2:boss:alguem)', 'chefe'],
    ['[caos](poe2: stat: chaos) sobe', 'caos sobe'],
    ['caos (PoE2:stat:chaos) sobe', 'caos sobe'],
    ['caos poe2:chaos sobe', 'caos sobe'],
    ['anel (poe2:ring1).', 'anel.']
  ])('shows only the words of %s', (source, shown) => {
    expect(read(source)).toEqual({ text: shown, targets: [] })
  })

  it('reads capitals and a target without its kind', () => {
    expect(read('[anel](POE2:Item:Ring1)').text).toBe('[anel](poe2:item:ring1)')
    expect(read('[frasco](poe2:item:lifeflask)').targets).toEqual(['item:lifeFlask'])
    expect(read('[caos](poe2:chaos)').text).toBe('[caos](poe2:stat:chaos)')
    expect(withoutMarks('[anel](POE2:item:ring1) novo')).toBe('anel novo')
  })

  it('reads a mark with small slips', () => {
    expect(read('[caos] (poe2:stat:chaos)').text).toBe('[caos](poe2:stat:chaos)')
    expect(read('[caos](<poe2:stat:chaos>)').targets).toEqual(['stat:chaos'])
    expect(read('[**caos**](poe2:stat:chaos "Caos")').text).toBe('[**caos**](poe2:stat:chaos)')
  })

  it('never marks inside code, and still hides the mark there', () => {
    for (const source of [
      'Antes\n```\n[caos](poe2:stat:chaos)\n```\nDepois',
      'Antes\n~~~md\n[caos](poe2:stat:chaos)',
      'Use `[caos](poe2:stat:chaos)` assim'
    ]) {
      const answer = read(source)
      expect(answer.targets).toEqual([])
      expect(answer.text).toBe(source.replace('[caos](poe2:stat:chaos)', 'caos'))
    }
    expect(read('```\ncódigo\n```\n[caos](poe2:stat:chaos)').targets).toEqual(['stat:chaos'])
  })

  it.each([
    'Comece por [caos](poe2:stat:chaos) e [bota](poe2:item:boot), veja [isto](https://example.com) [x].',
    'O PoE2 pede [caos](POE2:stat:chaos) (poe2:boot) e poe2:boot aqui. No poe2: calma, poeta'
  ])(
    'never shows part of a mark while it arrives, and only adds to what it showed: %s',
    (source) => {
      let shown = ''
      for (let end = 0; end <= source.length; end += 1) {
        const { text } = read(source.slice(0, end), true)
        expect(text.startsWith(shown)).toBe(true)
        expect(text.replaceAll('[caos](poe2:stat:chaos)', 'caos')).not.toMatch(
          /poe2:\w|boot|\[c|\[b/i
        )
        shown = text
      }
      expect(read(source).text.startsWith(shown)).toBe(true)
    }
  )

  it('reads a growing answer the same as a whole one, and starts again when it changes', () => {
    const source =
      '[caos](poe2:chaos)\n\n```\n[a](poe2:fire)\n\n[b](poe2:cold)\n```\n\n`x\n\n[anel](poe2:item:ring1) [caos](poe2:stat:chaos)\n\n[x](poe2:nada) [gelo](poe2:cold) [vida](poe2:life)'
    const grow = createMarkReader(findMarkTarget)
    for (let end = 0; end <= source.length; end += 1) {
      expect(grow(source.slice(0, end), true)).toEqual(read(source.slice(0, end), true))
    }
    expect(grow(source, false)).toEqual(read(source))
    expect(grow(source, false).targets).toEqual(['stat:chaos', 'item:ring1', 'stat:cold'])
    expect(grow('Outra [vida](poe2:life)', false).targets).toEqual(['stat:life'])
  })

  it('leaves ordinary text and links alone', () => {
    const source = 'O PoE2: bom. [site](https://example.com) [ ] `a[0]`\n\n- [x] feito'
    expect(read(source)).toEqual({ text: source, targets: [] })
    expect(withoutMarks('[caos](poe2:stat:chaos) e [site](https://example.com)')).toBe(
      'caos e [site](https://example.com)'
    )
  })
})

describe('the list of pieces', () => {
  it('matches what the screens show', () => {
    expect(Object.entries(EXAMPLE_POINTS.gem)).toEqual(
      EXAMPLE_GEMS.map((gem) => [gem.id, gem.name])
    )
    expect(Object.keys(EXAMPLE_POINTS.tree).toSorted()).toEqual(
      [...EXAMPLE_TREE.planned].toSorted()
    )
    const route = EXAMPLE_ATLAS.steps.map((step) => step.node)
    expect(Object.keys(EXAMPLE_POINTS.atlas).filter((id) => !route.includes(id))).toEqual([])
  })

  it('teaches an example that the reader understands', () => {
    expect(read(markInstructions().split('\n')[1] ?? '').targets).toEqual([
      'stat:chaos',
      'item:ring1'
    ])
  })
})
