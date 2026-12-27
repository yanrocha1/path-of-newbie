// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { takesFiles } from '../chat/compose/dropped-files'
import { updatePreferences } from '../preferences/preferences-store'
import { BuildDrop } from './BuildDrop'

const talk = vi.hoisted(() => ({
  open: false,
  bringFiles: vi.fn(async (_files: readonly File[]) => {})
}))
vi.mock('../bring/bring-store', () => ({
  bringFiles: talk.bringFiles,
  isBuildFile: (name: string) => /\.(?:build|xml|html|zip)$/.test(name)
}))
vi.mock('../bring/bring-state', () => ({
  useBring: { getState: () => ({ open: talk.open }) }
}))
const importDroppedBuild = vi.hoisted(() => vi.fn(async () => true))
vi.mock('./current-build', () => ({
  importDroppedBuild,
  useBuild: { getState: () => ({ error: null }) }
}))

/** Whether the drop was left to the conversation. */
function drop(where: string, ...names: string[]): boolean {
  const event = new Event('drop', { bubbles: true, cancelable: true })
  const files = names.map((name) => new File(['x'], name))
  Object.assign(event, { dataTransfer: { files, types: ['Files'] } })
  act(() => void document.querySelector(where)?.dispatchEvent(event))
  return !event.defaultPrevented
}

beforeEach(() => {
  cleanup()
  vi.clearAllMocks()
  talk.open = false
  updatePreferences({ language: 'pt' })
  render(
    <>
      <div className="left-side" />
      <main />
      <BuildDrop />
    </>
  )
})

it('gives any file dropped in the conversation to its message box, builds too', () => {
  const taken = vi.fn()
  const leave = takesFiles(taken)
  for (const name of ['a.build', 'guia.html', 'print.png']) {
    expect(drop('.left-side', name)).toBe(false)
  }
  leave()
  expect(taken).toHaveBeenCalledTimes(3)
  expect(talk.bringFiles).not.toHaveBeenCalled()
  expect(importDroppedBuild).not.toHaveBeenCalled()
})

it('is not undone by the pane of the conversation, which takes no file of its own', () => {
  const leave = takesFiles(vi.fn())
  const pane = document.querySelector('.left-side')!
  // As Orca's pane does: the browser never drops where the last word is "none".
  pane.addEventListener(
    'dragover',
    (event) => Object.assign((event as DragEvent).dataTransfer!, { dropEffect: 'none' }),
    true
  )
  const event = new Event('dragover', { bubbles: true, cancelable: true })
  const dataTransfer = { files: [], types: ['Files'], dropEffect: 'none' }
  Object.assign(event, { dataTransfer })
  act(() => void pane.dispatchEvent(event))
  leave()
  expect(event.defaultPrevented).toBe(true)
  expect(dataTransfer.dropEffect).toBe('copy')
})

it('takes a build to the talk that is bringing one, and with no message box on the screen', () => {
  const taken = vi.fn()
  const leave = takesFiles(taken)
  talk.open = true
  expect(drop('.left-side', 'a.build')).toBe(false)
  leave()
  talk.open = false
  expect(drop('.left-side', 'a.build')).toBe(false)
  expect(drop('.left-side', 'print.png')).toBe(true)
  expect(talk.bringFiles).toHaveBeenCalledTimes(2)
  expect(taken).not.toHaveBeenCalled()
})

it('hands the talk all the phases dropped at once, and never brings only one of them', () => {
  drop('main', 'a.build', 'b.build')
  drop('main', 'todas.zip')
  expect(talk.bringFiles.mock.calls.map(([files]) => files.length)).toEqual([2, 1])
  expect(importDroppedBuild).not.toHaveBeenCalled()
})

it('reads a build dropped elsewhere at once, and needs the talk for a page', () => {
  drop('main', 'a.build')
  expect(importDroppedBuild).toHaveBeenCalledTimes(1)
  drop('main', 'guia.html')
  talk.open = true
  drop('main', 'a.build')
  expect(talk.bringFiles).toHaveBeenCalledTimes(2)
})
