import { lstat, mkdir, open, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** Said to the AI as it is. */
export class PcRefused extends Error {}

const MOST_BYTES = 4 * 1024 * 1024
const MOST_FILES = 4_000
const MOST_FOUND = 100
const LONGEST_FOUND_LINE = 300

async function textOf(file: string): Promise<string> {
  const stat = await lstat(file).catch(() => null)
  if (!stat?.isFile()) {
    throw new PcRefused('There is no such file.')
  }
  if (stat.size > MOST_BYTES) {
    throw new PcRefused('That file is too big to read here.')
  }
  const bytes = await readFile(file)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return bytes.toString('utf16le')
  }
  if (bytes.subarray(0, 8_000).includes(0)) {
    throw new PcRefused('That file is not text.')
  }
  return bytes.toString('utf8')
}

export async function readText(file: string, fromLine: number): Promise<string> {
  const lines = (await textOf(file)).split(/\r?\n/).slice(Math.max(0, fromLine - 1))
  return lines.map((line, at) => `${Math.max(1, fromLine) + at}: ${line}`).join('\n')
}

export async function writeText(file: string, text: string): Promise<string> {
  const stat = await lstat(file).catch(() => null)
  if (stat && !stat.isFile()) {
    throw new PcRefused('That is not a plain file.')
  }
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, text, 'utf8')
  return 'Written.'
}

export async function editText(file: string, old: string, next: string): Promise<string> {
  const stat = await lstat(file).catch(() => null)
  if (!stat?.isFile() || stat.size > MOST_BYTES) {
    throw new PcRefused('There is no such file, or it is too big to change here.')
  }
  const handle = await open(file, 'r+')
  try {
    const bytes = await handle.readFile()
    const text = bytes.toString('utf8')
    if (!Buffer.from(text, 'utf8').equals(bytes) || bytes.includes(0)) {
      throw new PcRefused('That file is not plain text, so nothing was changed.')
    }
    const at = old === '' ? -1 : text.indexOf(old)
    if (at === -1 || text.includes(old, at + 1)) {
      throw new PcRefused(
        at === -1
          ? 'Nothing changed: that part is not in the file.'
          : 'Nothing changed: that part is there more than once. Send a longer one.'
      )
    }
    const changed = Buffer.from(text.slice(0, at) + next + text.slice(at + old.length), 'utf8')
    await handle.write(changed, 0, changed.length, 0)
    await handle.truncate(changed.length)
    return 'Changed.'
  } finally {
    await handle.close()
  }
}

const nameRule = (pattern: string): RegExp =>
  new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')}$`,
    'i'
  )

/** Never goes through a link, and opens only the files the app lets the AI read. */
export async function searchFolder(
  folder: string,
  wanted: { name: string; text: string },
  mayRead: (file: string) => boolean,
  signal: AbortSignal
): Promise<string> {
  const fits = wanted.name ? nameRule(wanted.name) : null
  const found: string[] = []
  const folders = [folder]
  let seen = 0
  while (folders.length > 0 && found.length < MOST_FOUND && seen < MOST_FILES) {
    if (signal.aborted) {
      break
    }
    const here = folders.shift()!
    const entries = await readdir(here, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      const place = path.join(here, entry.name)
      if (entry.isDirectory()) {
        folders.push(place)
      }
      if (!entry.isFile() || found.length >= MOST_FOUND || (fits && !fits.test(entry.name))) {
        continue
      }
      seen += 1
      if (!mayRead(place)) {
        continue
      }
      if (!wanted.text) {
        found.push(place)
        continue
      }
      const lines = (await textOf(place).catch(() => '')).split(/\r?\n/)
      const at = lines.findIndex((line) => line.toLowerCase().includes(wanted.text.toLowerCase()))
      if (at !== -1) {
        found.push(`${place}:${at + 1}: ${lines[at]!.trim().slice(0, LONGEST_FOUND_LINE)}`)
      }
    }
  }
  const isCut = folders.length > 0
  return `${found.length === 0 ? 'Nothing found.' : found.join('\n')}${isCut ? '\n(Not everything was looked at. Search a folder further in.)' : ''}`
}
