// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it } from 'vitest'
import { atlasWithin } from '../../../../shared/poe2/atlas'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { pointTip } from '../game-tip/point-tip'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { pointName } from '../tree/tree-words'
import { AtlasChosenPoint } from './AtlasChosenPoint'
import { bothAtlases } from './both-atlases.test-support'

const both = bothAtlases()
const LETTERS = /\p{L}{2}/u

/** Every text of every point, seen with the app in this language. */
function cardsIn(language: 'pt' | 'en', game: 'pt' | 'en', spoilers: boolean): string[] {
  cleanup()
  act(() => usePoe2Preferences.setState({ language, gameLanguage: game, spoilers }))
  const { container } = render(
    atlasWithin(both[game], spoilers).flatMap((tree) =>
      Object.values(tree.nodes).map((node) => (
        <AtlasChosenPoint
          key={`${tree.id} ${node.id}`}
          tree={tree}
          node={node}
          number={undefined}
        />
      ))
    )
  )
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const said: string[] = []
  while (walker.nextNode()) {
    said.push(walker.currentNode.textContent!.trim())
  }
  return said.filter((text) => LETTERS.test(text))
}

afterEach(cleanup)

it('keeps only words of the game in the files of the Atlas', () => {
  for (const { trees } of [both.pt, both.en]) {
    const asked = trees.flatMap(({ nodes }) =>
      Object.values(nodes).flatMap(({ requires }) => (requires?.neutral ? [requires] : []))
    )
    expect(asked).toHaveLength(27)
    for (const { text, neutral } of asked) {
      expect(text.startsWith(neutral!)).toBe(true)
    }
  }
})

it.each([
  ['en', false],
  ['en', true],
  ['pt', false],
  ['pt', true]
] as const)('says the game in %s and the rest in the language of the app', (game, spoilers) => {
  const ofGame = new Set(
    both[game].trees.flatMap(({ nodes }) =>
      Object.values(nodes).flatMap(({ name, effects, requires }) =>
        [name, ...effects, ...(requires ? [requires] : [])].flatMap(({ text, neutral }) =>
          neutral ? [text, neutral] : [text]
        )
      )
    )
  )
  const [pt, en] = [cardsIn('pt', game, spoilers), cardsIn('en', game, spoilers)]
  expect(pt).toHaveLength(en.length)
  // What does not follow the app can only be the game's.
  expect(pt.filter((text, at) => text === en[at] && !ofGame.has(text))).toEqual([])
  expect(pt.filter((text, at) => text !== en[at] && ofGame.has(text))).toEqual([])
})

it('says the same of every point of the tree', () => {
  const tree: Poe2CompactTree = JSON.parse(readFileSync('resources/poe2-trees/1_0.json', 'utf8'))
  const nodes = Object.values(tree.nodes)
  const all = (language: 'pt' | 'en'): readonly string[] =>
    nodes.flatMap((node) => {
      const own = { node, marked: true, attribute: null, jewel: null } as const
      const { t } = textsIn(language)
      const tip = pointTip({ kind: 'point', ...own }, { t, words: ENGLISH_WORDS })
      return tip.sections.flat().map((line) => ('text' in line ? line.text : ''))
    })
  const ofGame = new Set(nodes.flatMap((node) => [pointName(node, ENGLISH_WORDS), ...node.stats]))
  const en = all('en')
  const own = all('pt').filter((text, at) => text === en[at] && !ofGame.has(text))
  expect(own.filter((text) => LETTERS.test(text))).toEqual([])
})
