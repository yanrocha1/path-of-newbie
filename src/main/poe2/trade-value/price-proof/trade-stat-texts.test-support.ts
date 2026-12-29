import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const DATA = join(import.meta.dirname, '../../../../../resources/pob-engine/pob/src/Data')
export const STATS_FILE = readFileSync(join(DATA, 'TradeSiteStats.lua'), 'utf8')
export const UNIQUES_FOLDER = join(DATA, 'Uniques')

/** The site's own list: each id with its text. Some ids come twice, with other words. */
export const STAT_LIST: readonly (readonly [id: string, text: string])[] = [
  ...STATS_FILE.matchAll(/\["id"\] = "([^"]+)",\s*\["text"\] = "((?:[^"\\]|\\.)*)"/g)
].map(([, id, text]) => [id, text.replaceAll('\\n', '\n')])
export const STAT_TEXTS: ReadonlyMap<string, string> = new Map(STAT_LIST)

const LOCAL = / \(local\)$/i
const shapeOf = (text: string): string =>
  text
    .replace(LOCAL, '')
    .replaceAll(/[+-]?(?:\d+(?:\.\d+)?|#)/g, '#')
    .toLowerCase()

const byShape = (isLocal: boolean): ReadonlyMap<string, string> =>
  new Map(
    [...STAT_TEXTS]
      .filter(([id, text]) => id.startsWith('explicit.') && LOCAL.test(text) === isLocal)
      .map(([id, text]) => [shapeOf(text), id])
  )
const LOCALS = byShape(true)
const PLAIN = byShape(false)

/** Which line of a weapon this is. */
export const weaponLineId = (text: string): string | undefined =>
  LOCALS.get(shapeOf(text)) ?? PLAIN.get(shapeOf(text))
