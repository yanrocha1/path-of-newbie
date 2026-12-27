import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentNews } from '../../../../shared/poe2/documents'
import {
  documentsSeen,
  finishRemoving,
  forgetDocuments,
  removeDocument,
  shownDocuments,
  tellDocument,
  undoRemoving,
  UNDO_AI_MS,
  UNDO_MS,
  useDocuments,
  watchDocuments,
  type KeptDocument
} from './documents-store'

const page = (id: string, title: string, state: KeptDocument['state'] = 'ready'): KeptDocument => ({
  id,
  text: `[pagina]\ntitulo: ${title}\n`,
  state,
  madeAt: '2026-01-05T12:00:00.000Z'
})
const shown = (): string[] => shownDocuments(useDocuments.getState()).map(({ id }) => id)

describe('excluding a document', () => {
  let disk: Map<string, 'kept' | 'leaving'>
  let hear: (news: DocumentNews) => void
  let stop: () => void
  beforeEach(async () => {
    vi.useFakeTimers()
    disk = new Map([
      ['a', 'kept'],
      ['b', 'kept']
    ])
    forgetDocuments()
    vi.stubGlobal('window', {
      addEventListener: () => {},
      removeEventListener: () => {},
      api: {
        poe2Documents: {
          get: async () => [page('a', 'Uma', 'making'), page('b', 'Outra')],
          leave: async (id: string) => void disk.set(id, 'leaving'),
          comeBack: async (id: string) => void disk.set(id, 'kept'),
          undo: async () => {},
          erase: async (id: string) => void disk.delete(id),
          onChanged: (callback: typeof hear) => {
            hear = callback
            return () => {}
          }
        }
      }
    })
    stop = watchDocuments()
    await vi.advanceTimersByTimeAsync(0)
  })
  afterEach(() => {
    stop()
    forgetDocuments()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('erases it only when the time to undo is over, and no late answer brings it back', () => {
    removeDocument('a')
    expect(shown()).toEqual(['b'])
    expect(disk.get('a')).toBe('leaving')
    documentsSeen()
    hear({ told: page('a', 'Uma') })
    expect(shown()).toEqual(['b'])
    expect(useDocuments.getState().hasNews).toBe(false)
    vi.advanceTimersByTime(UNDO_MS)
    expect([...disk.keys()]).toEqual(['b'])
    expect(tellDocument(page('a', 'Uma'))).toBe(false)
    expect(shown()).toEqual(['b'])
  })

  it('brings back what the AI went on writing meanwhile', () => {
    removeDocument('a')
    hear({ told: { ...page('a', 'Uma'), text: '[pagina] Uma\n[passos]\n- Ande' } })
    undoRemoving()
    vi.advanceTimersByTime(UNDO_MS * 2)
    expect(shown()).toEqual(['a', 'b'])
    expect(useDocuments.getState().documents[0]!.text).toContain('Ande')
    expect(disk.get('a')).toBe('kept')
  })

  it('gives the longer time to one the AI took out, even with another taken out by hand', () => {
    hear({ left: 'a' })
    removeDocument('b')
    vi.advanceTimersByTime(UNDO_AI_MS - 1)
    expect(disk.size).toBe(2)
    vi.advanceTimersByTime(1)
    expect(disk.size).toBe(0)
  })

  it('erases at once when the app closes', () => {
    removeDocument('a')
    finishRemoving()
    expect([...disk.keys()]).toEqual(['b'])
  })
})
