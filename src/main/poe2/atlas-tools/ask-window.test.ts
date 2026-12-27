import { expect, it, vi } from 'vitest'
import type { AtlasAsked } from '../../../shared/poe2/atlas/atlas-ipc'
import { askWindow } from './ask-window'

function desk(mayUse: boolean) {
  const sent: AtlasAsked[] = []
  const giveBack = vi.fn()
  const window = askWindow({
    send: (asked) => sent.push(asked),
    takeTurn: () => (mayUse ? { giveBack } : null),
    wordsOf: (chat) => `words of ${chat}`,
    asData: (lines) => `<data>${lines.join('\n')}</data>`,
    waitMs: 30
  })
  return { ...window, sent, giveBack }
}

it('gives the AI what the window answers to that very call, once', async () => {
  const { run, answered, sent, giveBack } = desk(true)
  const answer = run('make_atlas_route', { name: 'x' }, 'chat')
  expect(sent[0]).toMatchObject({
    tool: 'make_atlas_route',
    mayUse: true,
    sessionId: 'chat',
    words: 'words of chat'
  })
  answered('another', { ok: true, head: 'no', data: '', used: false })
  answered(sent[0]!.id, { ok: true, head: 1, data: '' })
  answered(sent[0]!.id, { ok: true, head: 'DONE', data: 'x', used: true })
  await expect(answer).resolves.toEqual({ ok: true, text: 'DONE\n<data>x</data>' })
  expect(giveBack).not.toHaveBeenCalled()
})

it('does not leave the AI waiting for a window that is gone', async () => {
  await expect(desk(false).run('find_atlas_points', {}, 'chat')).resolves.toMatchObject({
    ok: false
  })
})
