import path from 'node:path'
import { expect, it, vi } from 'vitest'

const { readBuildFile } = vi.hoisted(() => ({ readBuildFile: vi.fn() }))
vi.mock('../access/ai-access', () => ({ decideForChat: () => ({ does: 'ask' }) }))
vi.mock('../game-files/game-files', async (original) => ({
  ...(await original<typeof GameFilesModule>()),
  readBuildFile
}))

import type * as GameFilesModule from '../game-files/game-files'
import { FileRefused } from '../game-files/folder-jail'
import { READING_OFF } from '../game-files/game-files'
import { readPcBuild } from './pc-build-file'

const PLACE = path.resolve('/Games/BuildPlanner/Chayula.build')

it('asks for one thing only: the button on the screen, when reading is off', async () => {
  readBuildFile.mockRejectedValueOnce(new FileRefused(READING_OFF))
  const refused = readPcBuild(PLACE, 'chat')
  await expect(refused).rejects.toThrow(/button to allow it/)
  await expect(refused).rejects.not.toThrow(/attach it here/)
})

it('asks to attach what is out of the folders the player allowed', async () => {
  readBuildFile.mockRejectedValueOnce(new FileRefused('That folder is not allowed.'))
  await expect(readPcBuild(PLACE, 'chat')).rejects.toThrow(/attach it here/)
})
