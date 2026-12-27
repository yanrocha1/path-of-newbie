import { expect, it, vi } from 'vitest'

vi.mock('electron', () => {
  throw new Error('electron was asked for')
})

// The conversations run in Orca's backend, a plain Node process: with Electron there nothing builds.
it('goes ahead of a message with no Electron', async () => {
  await expect(import('./companion-session')).resolves.toHaveProperty('createCompanionSession')
})
