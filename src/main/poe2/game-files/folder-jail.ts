import { constants, type BigIntStats } from 'node:fs'
import { lstat, open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { whileHeld } from '../saved-data/held-files'

/** Said to the AI. It never tells whether something outside exists. */
export class FileRefused extends Error {}

export const MAX_FILE_BYTES = 4 * 1024 * 1024

export function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

/** `\\server\share`, `\\?\` and `\\.\`: another PC, or a way around the checks below. */
export function isNetworkOrDevicePath(target: string): boolean {
  return /^[\\/]{2}/.test(target)
}

const DEVICE_NAME =
  /^(con|prn|aux|nul|conin\$|conout\$|clock\$|com[0-9\u00B9\u00B2\u00B3]|lpt[0-9\u00B9\u00B2\u00B3])\s*(\.|$)/i
// oxlint-disable-next-line no-control-regex -- none of these can be part of a Windows file name.
const BAD_CHARACTERS = /[<>:"|?*\u0000-\u001F]/

/** The parts of a path the AI asked for, refusing every spelling that could leave the folder. */
export function pathParts(asked: string): string[] {
  const parts = asked.split(/[\\/]/)
  const refused = parts.some(
    (part) =>
      part === '' ||
      part.startsWith('.') ||
      /[. ]$/.test(part) ||
      BAD_CHARACTERS.test(part) ||
      DEVICE_NAME.test(part)
  )
  if (refused || asked.length > 400) {
    throw new FileRefused('That path is not allowed.')
  }
  return parts
}

async function statInside(target: string): Promise<BigIntStats> {
  const stat = await lstat(target, { bigint: true }).catch(() => null)
  // Junctions count as symbolic links here.
  if (!stat || stat.isSymbolicLink()) {
    throw new FileRefused('There is no such file in the allowed folders.')
  }
  return stat
}

/** The real place of `parts` inside `root` (already a real path), with no link anywhere on the way. */
export async function placeInside(root: string, parts: readonly string[]): Promise<string> {
  let place = root
  for (const part of parts) {
    place = path.join(place, part)
    await statInside(place)
  }
  // Also refuses short names (PROGRA~1) and anything else that resolves elsewhere.
  const real = await realpath(place).catch(() => null)
  if (real === null || !samePath(real, place)) {
    throw new FileRefused('There is no such file in the allowed folders.')
  }
  return place
}

/** Reads the file that is inside the folder now, even if something swaps it while it is opened. */
export async function readInside(root: string, parts: readonly string[]): Promise<Buffer> {
  const place = await placeInside(root, parts)
  // One held for a moment, as by an antivirus, is not one that is gone.
  const file = await whileHeld(() => open(place, constants.O_RDONLY)).catch(() => {
    throw new FileRefused('The file could not be opened.')
  })
  try {
    const opened = await file.stat({ bigint: true })
    await placeInside(root, parts)
    const inside = await statInside(place)
    if (
      !opened.isFile() ||
      opened.ino !== inside.ino ||
      opened.dev !== inside.dev ||
      // A second name for a file that may live anywhere on the disk.
      opened.nlink > 1n
    ) {
      throw new FileRefused('There is no such file in the allowed folders.')
    }
    if (opened.size > BigInt(MAX_FILE_BYTES)) {
      throw new FileRefused('The file is too large to read.')
    }
    const bytes = Buffer.alloc(Number(opened.size))
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0)
    return bytes.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

export function decodeText(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes)
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes)
  }
  return new TextDecoder('utf-8').decode(bytes)
}
