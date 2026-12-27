import { statSync } from 'node:fs'
import { join } from 'node:path'
import { getCatalogModel } from './model-catalog'
import { SILERO_VAD_MODEL, type SpeechModelDownload } from './model-download-catalog'
import type { ModelManager } from './model-manager'
import { hasSpeechModelFiles } from './speech-model-files'

/** A catalog model, or the VAD helper the model manager downloads the same way but never lists. */
export function speechModelDownload(modelId: string): SpeechModelDownload | undefined {
  return modelId === SILERO_VAD_MODEL.id ? SILERO_VAD_MODEL : getCatalogModel(modelId)
}

/** Whether a catalog model listens for pauses, and so needs the VAD file beside it. */
function needsSileroVad(modelId: string): boolean {
  return getCatalogModel(modelId)?.files?.some((file) => file.endsWith('.gguf')) ?? false
}

/** poe2: with this file missing the model is offered again, not completed without asking. */
export function lacksSileroVad(
  models: Pick<ModelManager, 'getModelDir'>,
  modelId: string
): boolean {
  return (
    needsSileroVad(modelId) &&
    !hasSpeechModelFiles(SILERO_VAD_MODEL.downloadFiles, models.getModelDir(SILERO_VAD_MODEL.id))
  )
}

/** Part of the same click as its model, so a failure is that download's failure. */
export async function downloadSileroVadFor(
  models: Pick<ModelManager, 'downloadModel'>,
  modelId: string
): Promise<void> {
  if (needsSileroVad(modelId)) {
    await models.downloadModel(SILERO_VAD_MODEL.id)
  }
}

export function cancelSileroVadFor(
  models: Pick<ModelManager, 'cancelDownload'>,
  modelId: string
): void {
  if (needsSileroVad(modelId)) {
    models.cancelDownload(SILERO_VAD_MODEL.id)
  }
}

// Settings never lists the VAD, so once its file is in place it stays; only a new models folder rechecks.
let verifiedVadPath: string | undefined

function placedSileroVadPath(models: Pick<ModelManager, 'getModelDir'>): string | undefined {
  const [file] = SILERO_VAD_MODEL.downloadFiles
  const path = join(models.getModelDir(SILERO_VAD_MODEL.id), file.name)
  if (path === verifiedVadPath) {
    return path
  }
  try {
    if (statSync(path).size === file.sizeBytes) {
      verifiedVadPath = path
      return path
    }
  } catch {
    // Not downloaded yet, e.g. the model came before VAD support.
  }
  return undefined
}

/** Whether a model-state change for `modelId` means the Silero VAD file is now in place. */
export function sileroVadLanded(
  models: Pick<ModelManager, 'getModelDir'>,
  modelId: string
): boolean {
  return modelId === SILERO_VAD_MODEL.id && placedSileroVadPath(models) !== undefined
}

/** The downloaded Silero VAD file. poe2: never fetched from here, a download needs the person's click. */
export function sileroVadModelPath(models: Pick<ModelManager, 'getModelDir'>): string | undefined {
  return placedSileroVadPath(models)
}
