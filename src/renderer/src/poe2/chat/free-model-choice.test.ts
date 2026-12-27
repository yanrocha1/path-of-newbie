import { describe, expect, it } from 'vitest'
import type { SessionOptionDescriptor } from '../../../../shared/native-chat/input/native-chat-session-options'
import { freeSnapshot } from './compose/OptionPickers'
import { offeredPicks, withFreeModel } from './use-launch-options'

const DEEPSEEK = 'opencode/deepseek-v4.1-flash-free'
const snapshot = (...ids: string[]): SessionOptionDescriptor[] => [
  {
    id: 'model',
    label: 'Model',
    category: 'model',
    kind: { type: 'select', choices: ids.map((value) => ({ value, label: value })) },
    valueSource: 'default',
    transport: 'agent-session',
    settable: true
  }
]

describe('the model a free conversation begins with', () => {
  it('is said by name even when nobody picked one', () => {
    const listed = snapshot('opencode/big-pickle', DEEPSEEK)
    expect(offeredPicks(withFreeModel({}, listed), listed)).toEqual({ model: DEEPSEEK })
  })

  it('leaves a saved pick that is paid or gone, and keeps the other picks', () => {
    const listed = snapshot('opencode/claude-opus-5-6', DEEPSEEK)
    const saved = { model: 'opencode/claude-opus-5-6', effort: 'low' }
    expect(withFreeModel(saved, listed)).toEqual({ model: DEEPSEEK, effort: 'low' })
    expect(withFreeModel(saved, snapshot('opencode/claude-opus-5-6'))).toEqual({ effort: 'low' })
  })

  // Each version of the program writes the name in its own way.
  it.each([
    'OpenCode / DeepSeek V4.1 Flash Free',
    'OpenCode/DeepSeek V4.1 Flash Free',
    'opencode/DeepSeek V4.1 Flash Free'
  ])('shows no paid model, and each free one by its own name: %s', (label) => {
    const listed = snapshot('opencode/claude-opus-5-6', DEEPSEEK)
    const kind = listed[0]!.kind
    if (kind.type === 'select') {
      kind.choices[1]!.label = label
    }
    expect(freeSnapshot(listed, 'Usual')[0]?.kind).toMatchObject({
      choices: [{ value: DEEPSEEK, label: 'DeepSeek V4.1 Flash' }]
    })
  })
})
