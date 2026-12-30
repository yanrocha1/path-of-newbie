// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import type { TreeScene } from '../tree/tree-scene'
import { useSceneOf, type PlayingTreeData } from './playing-scene'

const file = path.resolve(import.meta.dirname, '../../../../../resources/poe2-trees/0_4.json')
const shown = JSON.parse(readFileSync(file, 'utf8')) as Poe2CompactTree
const data = { shown, art: null } as unknown as PlayingTreeData
const [START, NEXT, LATER, SOCKET] = [4739, 18845, 1755, 2491]

const TREE = {
  taken: [START, NEXT],
  ahead: [LATER],
  attributes: { str: [], dex: [], int: [] },
  sets: { one: [NEXT], two: [] },
  tips: [{ point: LATER, texts: ['first'] }],
  doubt: null
} as unknown as PlayingTree
const JEWELS: PlayingJewels = {
  sockets: [SOCKET],
  mine: [{ socket: SOCKET, name: 'Doom Eye', drawn: ['Doom Eye', 'Ruby'], tip: null }]
}

// The map draws the whole tree again whenever this object is another.
it('makes the scene again only for what is drawn on it, not for every item copied', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal(
    'Path2D',
    class {
      arc(): void {}
      moveTo(): void {}
      lineTo(): void {}
      closePath(): void {}
    }
  )
  let scene: TreeScene | null = null
  function Scene(props: { tree: PlayingTree; jewels: PlayingJewels }): null {
    scene = useSceneOf(data, props.tree, 'Lich', props.jewels)
    return null
  }
  const root = createRoot(document.createElement('div'))
  const sceneOf = async (tree: PlayingTree, jewels: PlayingJewels): Promise<TreeScene> => {
    await act(async () => root.render(<Scene tree={tree} jewels={jewels} />))
    return scene!
  }
  const first = await sceneOf(TREE, JEWELS)

  expect(await sceneOf(structuredClone(TREE), structuredClone(JEWELS))).toBe(first)
  const copied = { ...JEWELS, news: { is: 'placed', name: 'Doom Eye' } } as const
  expect(await sceneOf({ ...structuredClone(TREE), doubt: 'other words' }, copied)).toBe(first)

  const withPoint = await sceneOf({ ...TREE, taken: [START, NEXT, LATER], ahead: [] }, JEWELS)
  expect(withPoint).not.toBe(first)
  expect(withPoint.byId.get(LATER)?.marked).toBe(true)

  const otherSet = await sceneOf({ ...TREE, sets: { one: [], two: [NEXT] } }, JEWELS)
  expect([first, otherSet].map(({ byId }) => byId.get(NEXT)?.set)).toEqual([1, 2])

  const [jewel] = JEWELS.mine
  const other = { ...JEWELS, mine: [{ ...jewel!, drawn: ['Doom Heart', 'Emerald'] }] }
  const before = await sceneOf(TREE, JEWELS)
  expect(await sceneOf(TREE, other)).not.toBe(before)
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})
