import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** Where OpenAI's desktop app for Windows keeps the official `codex.exe`: a folder named by build,
 *  never on PATH. Newest first; empty without the app. */
export function codexAppProgramDirectories(homePath: string): string[] {
  const root = join(homePath, 'AppData', 'Local', 'OpenAI', 'Codex', 'bin')
  try {
    return readdirSync(root)
      .map((name) => join(root, name))
      .filter((folder) => existsSync(join(folder, 'codex.exe')))
      .map((folder) => ({ folder, at: statSync(join(folder, 'codex.exe')).mtimeMs }))
      .sort((a, b) => b.at - a.at)
      .map(({ folder }) => folder)
  } catch {
    return []
  }
}
