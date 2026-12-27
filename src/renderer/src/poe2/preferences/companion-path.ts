import { COMPANION_PREFERENCES_FILE } from '../../../../shared/poe2/companion-choices'

/** A file in the folder the AI runs in, which the app and the AI's launch share. */
export async function companionPath(file: string): Promise<string> {
  const folder = await window.api.app.getFloatingTerminalCwd({ path: '', requireTrusted: true })
  return `${folder}/${file}`
}

/** Another program, such as an antivirus or a backup, may hold the file for a moment. */
const READ_AGAIN_AFTER_MS = [100, 400, 1000]

/** Null when nothing was saved yet. Throws while the file is there and does not open. */
export async function readChoicesFile(): Promise<string | null> {
  for (let turn = 0; ; turn += 1) {
    try {
      const filePath = await companionPath(COMPANION_PREFERENCES_FILE)
      return (await window.api.fs.readFile({ filePath })).content
    } catch (error) {
      if (/\bENOENT\b/.test(String(error))) {
        return null
      }
      const wait = READ_AGAIN_AFTER_MS[turn]
      if (wait === undefined) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }
}
