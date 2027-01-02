// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { giveFiles } from '../chat/compose/dropped-files'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { ReportForm } from './ReportForm'
import { startNewDraft, useReportDraft } from './report-draft'

vi.mock('./report-photo', () => ({
  usablePhoto: async (file: File) => (file.type.startsWith('image/') ? file : null)
}))

const photo = (name: string): File => new File(['x'], name, { type: 'image/png' })
const names = (): string[] => useReportDraft.getState().photos.map(({ name }) => name)
let root: Root
const field = (): HTMLElement => document.querySelector<HTMLElement>('.compose-box')!

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', { speech: new Proxy({}, { get: () => () => () => {} }) })
  usePoe2Preferences.setState({ language: 'pt' })
  startNewDraft()
  document.body.innerHTML = '<div></div>'
  root = createRoot(document.querySelector('div')!)
  await act(async () => root.render(<ReportForm canSend mine={null} onNotice={() => {}} />))
})
afterEach(async () => act(async () => root.unmount()))

it('names each symbol inside the field, and asks for no screen', () => {
  const tools = [...field().querySelectorAll('button')]
  expect(tools.map((button) => button.getAttribute('aria-label'))).toEqual([
    'Fotografar o app',
    'Adicionar foto',
    'Falar em vez de escrever'
  ])
  expect(document.querySelector('select, [role="combobox"]')).toBeNull()
})

it('takes pictures that are pasted and dropped, up to three', async () => {
  const paste = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
    clipboardData: { files: [photo('pasted.png')], getData: () => '' }
  })
  await act(async () => field().querySelector('textarea')!.dispatchEvent(paste))
  expect(paste.defaultPrevented).toBe(true)
  expect(names()).toEqual(['pasted.png'])
  await act(async () => giveFiles([photo('a.png'), photo('b.png'), photo('c.png')]))
  expect(names()).toEqual(['pasted.png', 'a.png', 'b.png'])
  expect(field().querySelector<HTMLButtonElement>('.add')!.disabled).toBe(true)
  expect(field().querySelector<HTMLButtonElement>('.speak')!.disabled).toBe(false)
})
