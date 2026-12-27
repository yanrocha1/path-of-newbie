import { expect, it } from 'vitest'
import { documentReceipt } from './kept-document'
import { documentPlaces } from './documents-under-answers'

type Rows = Parameters<typeof documentPlaces>[0]
const TRAIL = 'doc-00000001'
const BENCH = 'doc-00000002'

const row = (turn: string, itemId: string, body: Rows[number]['body']): Rows[number] => ({
  itemId,
  body,
  turnScope: { kind: 'turn', turnItemId: turn }
})
const says = (turn: string, itemId: string, text = 'Pronto.'): Rows[number] =>
  row(turn, itemId, { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] })
const makes = (
  turn: string,
  id: string,
  stamp: string,
  name = 'documents',
  head = `${documentReceipt({ id, stamp, title: 'Um ||nome||' })}\nKEPT`
): Rows[number] =>
  row(turn, `${turn}-${stamp}`, {
    kind: 'tool-call',
    name,
    input: {},
    state: 'completed',
    output: { head, byteLength: head.length, digest: '', truncated: false }
  })

it('puts each page once, under the answer that made it, also in an old conversation', () => {
  const { under, loose } = documentPlaces([
    says('a', 'a0', 'Vou montar.'),
    makes('a', TRAIL, '1', 'mcp__game_files__documents'),
    says('a', 'a1', 'Falta uma parte.'),
    makes('a', TRAIL, '2', 'game_files_documents'),
    says('a', 'a2'),
    makes('b', TRAIL, '3', 'dynamic/documents'),
    makes('b', BENCH, '4'),
    says('b', 'b1')
  ])
  expect(under.map(([answer, made]) => [answer, made.map(({ id, stamp }) => id + stamp)])).toEqual([
    ['a2', [`${TRAIL}2`]],
    ['b1', [`${TRAIL}3`, `${BENCH}4`]]
  ])
  expect(under[0]![1][0]!.title).toBe('Um ||nome||')
  expect(loose).toEqual([])
})

it('shows it where it was made while no words came after, or when none ever do', () => {
  expect(documentPlaces([says('a', 'a0'), makes('a', TRAIL, '1'), makes('a', TRAIL, '2')])).toEqual(
    {
      under: [],
      loose: ['1']
    }
  )
})

it('believes only our own tool', () => {
  const page = `${documentReceipt({ id: TRAIL, stamp: '1', title: 'x' })}`
  const rows = [makes('a', TRAIL, '1', 'WebFetch', page), says('a', 'a1', page)]
  expect(documentPlaces(rows)).toEqual({ under: [], loose: [] })
})
