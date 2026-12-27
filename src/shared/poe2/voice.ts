/** The one recognizer the app uses. It runs on this computer; no sound leaves it. */
export const VOICE_MODEL_ID = 'parakeet-tdt-0.6b-v3-int8'
/** What the click downloads: the model and the small file that finds the pauses. */
export const VOICE_DOWNLOAD_MB = 742
export const VOICE_MODEL_NAME = 'Parakeet TDT v3'
export const VOICE_MODEL_LICENSE = 'CC BY 4.0'
/** Longer than any question; keeps a forgotten microphone from recording on. */
export const VOICE_MAX_SECONDS = 180

/** Is the model here, get it after a click, let go of it, and one recording at a time. */
export const POE2_VOICE_CHANNELS: readonly string[] = [
  'speech:getModelStates',
  'speech:downloadModel',
  'speech:cancelDownload',
  'speech:deleteModel',
  'speech:startDictation',
  'speech:feedAudio',
  'speech:stopDictation',
  'speech:cancelDictation'
]
