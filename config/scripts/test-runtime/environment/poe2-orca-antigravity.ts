import { expect, vi } from 'vitest'

// poe2: the app opens Antigravity its own way (src/main/poe2/antigravity, with its own tests). Orca's
// tests are about Orca's opening, so in its folders ours steps aside.
const ORCA = /[\\/]src[\\/]main[\\/](?:acp|antigravity)[\\/]/
const ours = '../../../../src/main/poe2/antigravity'

if (ORCA.test(expect.getState().testPath ?? '')) {
  vi.doMock(`${ours}/launch-spec`, async () => ({
    ANTIGRAVITY_LAUNCH_SPEC: (
      await import('../../../../src/main/antigravity/antigravity-acp-launch-spec')
    ).ANTIGRAVITY_LAUNCH_SPEC
  }))
  vi.doMock(`${ours}/start-on-gemini`, () => ({ startOnGemini: async () => undefined }))
  vi.doMock(`${ours}/busy`, () => ({ antigravityBusy: () => null }))
  vi.doMock(`${ours}/watch`, () => ({ watchAntigravity: () => {}, watchOf: () => undefined }))
  vi.doMock(`${ours}/answers`, async (original) => ({
    ...(await original<object>()),
    answerAntigravity: ({
      request,
      askPerson
    }: {
      request: unknown
      askPerson: (asked: unknown) => unknown
    }) => askPerson(request)
  }))
} else {
  // A worker shared by several files keeps what the one before it changed.
  for (const name of ['launch-spec', 'start-on-gemini', 'busy', 'watch', 'answers']) {
    vi.doUnmock(`${ours}/${name}`)
  }
}
