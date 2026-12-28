// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import { textsIn } from '../i18n/texts'
import type { PlayingTreeData } from './playing-scene'
import { PlayingTreeMap } from './PlayingTreeMap'

const file = path.resolve(import.meta.dirname, '../../../../../resources/poe2-trees/0_4.json')
const tree = JSON.parse(readFileSync(file, 'utf8')) as Poe2CompactTree
const [START, NEXT, LATER] = [4739, 18845, 1755]

it('keeps the keyboard on the map after the next point is taken', async () => {
  vi.stubGlobal(
    'Path2D',
    class {
      arc(): void {}
      moveTo(): void {}
      lineTo(): void {}
      closePath(): void {}
    }
  )
  const data = {
    shown: tree,
    english: tree,
    art: null,
    words: {
      language: 'en',
      name: (_: string, name: string) => name,
      point: (_: number, name: string) => name,
      line: (line: string) => line
    }
  } as unknown as PlayingTreeData
  const pathWith = (taken: number[], ahead: number[]) =>
    ({
      version: '0_4',
      taken,
      ahead,
      ascendancy: null,
      estimated: false,
      markable: true,
      clickable: true,
      attributes: { str: [], dex: [], int: [] }
    }) as unknown as PlayingTree
  const place = document.body.appendChild(document.createElement('div'))
  const root = createRoot(place)
  const show = (shown: PlayingTree): void =>
    root.render(
      <PlayingTreeMap
        data={data}
        path={shown}
        who="Lich"
        ahead={{
          look: () => {},
          asked: 0,
          back: null,
          lookBack: () => {},
          asking: null,
          ask: () => {},
          id: shown.ahead[0],
          shown: null
        }}
        onClick={(id) => show(pathWith([START, id], [LATER]))}
        onUndo={() => {}}
        act={() => {}}
        texts={textsIn('en')}
        tools={null}
      />
    )
  await act(async () => show(pathWith([START], [NEXT, LATER])))

  const next = place.querySelector<HTMLElement>('.pl-spot.now')!
  expect(next.textContent).toBe('1')
  next.focus()
  // As Enter does: a click with no mouse button behind it.
  await act(async () => next.click())
  expect(next.isConnected).toBe(false)
  expect(document.activeElement).toBe(place.querySelector('canvas'))
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})
