import { expect, it } from 'vitest'
import { structuredAgentSessionSeedCatalog } from '../agent-session/options/model-catalog/structured-agent-session-seed-catalog'
import { claudeEffortToRun, claudeReserveCatalog } from './claude-family-row'

const reserve = structuredAgentSessionSeedCatalog('claude')
const ALIASES = ['fable', 'opus', 'sonnet', 'haiku']
const EVERY = ['low', 'medium', 'high', 'xhigh', 'max']

function drawn(modelId: string) {
  const rows = claudeReserveCatalog(reserve, {
    agent: 'claude',
    source: 'builtin',
    modelId
  }).models
  const effort = rows
    .find((row) => row.id === modelId)
    ?.options.find((option) => option.id === 'effort')?.kind
  return {
    ids: rows.map((row) => row.id),
    levels: effort?.type === 'select' ? effort.choices.map((choice) => choice.value) : null
  }
}

it.each([
  ['claude-fable-5', 0],
  ['claude-opus-4-7', 1],
  ['claude-opus-5-6[1m]', 1],
  ['claude-sonnet-5-20260401', 2],
  ['claude-haiku-5-5', 3],
  ['haiku', 3],
  ['opus[1m]', 1],
  ['sonnet[1m]', 2]
])('gives %s the row and every level of its family', (modelId, index) => {
  expect(drawn(modelId)).toEqual({ ids: ALIASES.with(index, modelId), levels: EVERY })
})

it.each([
  ['claude-opus-4-6', ['low', 'medium', 'high', 'max']],
  ['claude-sonnet-4-6', ['low', 'medium', 'high', 'max']],
  ['claude-opus-4-5-20251101', ['low', 'medium', 'high']]
])('keeps the older %s beside its family, with the levels it takes', (modelId, levels) => {
  expect(drawn(modelId)).toEqual({ ids: [...ALIASES, modelId], levels })
})

it.each(['claude-haiku-4-5-20251001', 'claude-opus-4-1', 'claude-saga-7', 'gpt-5.5'])(
  'invents nothing for %s',
  (modelId) => expect(drawn(modelId)).toEqual({ ids: ALIASES, levels: null })
)

it('leaves a list that came from the account alone', () => {
  const account = { agent: 'claude', source: 'host', modelId: 'claude-opus-5-6' }
  expect(claudeReserveCatalog(reserve, account)).toBe(reserve)
})

it.each([
  ['claude-opus-4-6', 'xhigh', 'high'],
  ['claude-opus-4-6', 'max', 'max'],
  ['claude-opus-4-5', 'max', 'high'],
  ['claude-opus-5-6', 'xhigh', 'xhigh'],
  ['claude-haiku-4-5', 'high', undefined],
  ['claude-saga-7', 'xhigh', 'xhigh']
])('says what Claude Code runs for %s at %s', (modelId, saved, runs) => {
  const rows = claudeReserveCatalog(reserve, { agent: 'claude', source: 'builtin', modelId }).models
  const options = rows.find((row) => row.id === modelId)?.options ?? []
  expect(claudeEffortToRun(modelId, options, saved)).toBe(runs)
})
