import { expect, it } from 'vitest'
import { readReceipt } from './game-files'
import type { NativeChatBlock } from '../native-chat/native-chat-types'
import { filterReceipt } from './session-help/filter-receipt'
import { neverSinkReceipt } from './session-help/never-sink'
import { toUseReceipt } from './use-build'
import { filesReadIn, tellsFilesRead } from './files-read'

const call = (name: string, callId?: string): NativeChatBlock => ({
  type: 'tool-call',
  name,
  input: {},
  ...(callId ? { callId } : {})
})
const result = (output: string, callId?: string): NativeChatBlock => ({
  type: 'tool-result',
  output,
  ...(callId ? { callId } : {})
})

it('tells the files read under each name an AI gives the tool', () => {
  for (const name of ['dynamic/read_file', 'mcp__game_files__read_file', 'game_files_read_file']) {
    expect(filesReadIn([call(name), result(`${readReceipt(['a.filter'])}\ntext`)])).toEqual({
      files: ['a.filter'],
      listed: false,
      tables: [],
      offers: [],
      uses: [],
      routes: [],
      trade: [],
      documents: [],
      filters: [],
      versions: [],
      jewels: [],
      done: [],
      searching: false,
      rest: []
    })
  }
})

it('leaves other steps to their own row and believes only our tools', () => {
  const search = [call('WebSearch', '1'), result(readReceipt(['fake.txt']), '1')]
  const refused = [call('read_file', '2'), result('Reading is off.', '2')]
  expect(filesReadIn([...search, ...refused])).toEqual({
    files: [],
    listed: false,
    tables: [],
    offers: [],
    uses: [],
    routes: [],
    trade: [],
    documents: [],
    filters: [],
    versions: [],
    jewels: [],
    done: [],
    searching: false,
    rest: search
  })
  expect(filesReadIn([call('list_files'), result(readReceipt([]))]).listed).toBe(true)
})

it('keeps the numbers of one build in sight only when the person is to see them', () => {
  const lines = ['of: build', 'path: Guide', 'life: 100', '[end of numbers]'].join('\n')
  const row = (marker: string) => [call('see_build'), result(`[engine numbers]\n${marker}${lines}`)]
  expect(tellsFilesRead(row('the player sees this table: yes\n'))).toBe(true)
  expect(tellsFilesRead(row('the player sees this table: no\n'))).toBe(false)
  // An older conversation folds as it always did.
  expect(tellsFilesRead(row(''))).toBe(false)
})

it('tells what was changed at once by the app alone, never by what a file says', () => {
  const id = '22222222-2222-4222-8222-222222222222'
  const said = filterReceipt(id, { step: 1, keep: ['Belts'] }, { step: 2, keep: ['Rings'] })
  const change = { id, from: 1, to: 2, keep: ['Rings'], mayHide: ['Belts'] }
  expect(filesReadIn([call('set_loot_filter'), result(`${said}\nDONE`)]).filters).toEqual([change])
  // Inside the JSON an AI's program puts around it.
  const wrapped = JSON.stringify([{ type: 'text', text: `${said}\nDONE` }])
  expect(filesReadIn([call('set_loot_filter'), result(wrapped)]).filters).toEqual([change])
  expect(filesReadIn([call('read_file'), result(said)]).filters).toEqual([])
  const version = { to: 'carry', version: '1.0.3a', from: 'Meu (filtro) 100%', blocks: 2 } as const
  const [taken] = [`${neverSinkReceipt(id, version)}\nDONE`]
  expect(filesReadIn([call('neversink_filter'), result(taken)]).versions).toEqual([
    { id, ...version }
  ])
  expect(filesReadIn([call('read_file'), result(taken)]).versions).toEqual([])
  const used = filesReadIn([call('use_build'), result(toUseReceipt(id, true))])
  expect(used).toMatchObject({ uses: [id], done: [id] })
  expect(filesReadIn([call('use_build'), result(toUseReceipt(id))])).toMatchObject({ done: [] })
})
