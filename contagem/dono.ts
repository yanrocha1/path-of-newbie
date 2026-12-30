// Where the owner's key is on the owner's PC: never inside the project.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

const HERE = import.meta.dirname
const NAME = 'CHAVE_DO_DONO'

function ownerFile(): string {
  const base =
    (process.platform === 'win32' && process.env.APPDATA) || path.join(homedir(), '.config')
  return path.join(base, 'path-of-newbie-contagem', 'chave.txt')
}
/** Only for the pretend service of `npm run experimentar`; git leaves it out. */
const pretendFile = path.join(HERE, '.dev.vars')

export function readKey(isLocal: boolean): string | null {
  const file = isLocal ? pretendFile : ownerFile()
  if (!isLocal && process.env.CONTAGEM_CHAVE) {
    return process.env.CONTAGEM_CHAVE.trim()
  }
  return existsSync(file) ? readFileSync(file, 'utf8').trim().replace(`${NAME}=`, '') : null
}

export function keepKey(key: string, isLocal: boolean): string {
  const file = isLocal ? pretendFile : ownerFile()
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, isLocal ? `${NAME}=${key}\n` : `${key}\n`, { mode: 0o600 })
  return file
}
