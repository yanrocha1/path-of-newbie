import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, open, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { VOICE_MODEL_ID } from '../../shared/poe2/voice'
import { SILERO_VAD_MODEL } from '../speech/model-download-catalog'
import { ModelManager } from '../speech/model-manager'
import { sileroVadModelPath, speechModelDownload } from '../speech/speech-vad-model'

// The real model has 740 MB, so here a file that exists is whole.
vi.mock('../speech/speech-model-files', () => ({
  hasSpeechModelFiles: (files: readonly { name: string }[] | undefined, folder: string) =>
    files?.every(({ name }) => existsSync(path.join(folder, name))) ?? false
}))

let folder: string
const request = vi.fn(() => {
  throw new Error('no network in tests')
})

async function place(modelId: string): Promise<void> {
  await mkdir(path.join(folder, modelId), { recursive: true })
  for (const { name } of speechModelDownload(modelId)?.downloadFiles ?? []) {
    const file = await open(path.join(folder, modelId, name), 'w')
    await file.close()
  }
}

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'poe2-voice-'))
  request.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(folder, { recursive: true, force: true })
})

it('offers the voice again when the file that finds pauses is missing, and downloads on the click only', async () => {
  await place(VOICE_MODEL_ID)
  const models = new ModelManager(folder, request as never)
  expect(await models.getModelState(VOICE_MODEL_ID)).toMatchObject({ status: 'not-downloaded' })
  expect(sileroVadModelPath(models)).toBeUndefined()
  expect(request).not.toHaveBeenCalled()

  await expect(models.downloadModel(VOICE_MODEL_ID)).rejects.toThrow()
  expect(request).toHaveBeenCalled()

  await place(SILERO_VAD_MODEL.id)
  expect(await models.getModelState(VOICE_MODEL_ID)).toMatchObject({ status: 'ready' })
})
