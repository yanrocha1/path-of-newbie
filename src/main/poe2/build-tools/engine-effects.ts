import { readFile } from 'node:fs/promises'
import path from 'node:path'

/** A rune, soul core or the like in one kind of place. */
export type RuneUse = {
  readonly name: string
  readonly type: string
  /** Where it goes, as the engine names it: "armour" is every piece of armour, "weapon" no wand or staff. */
  readonly place: string
  readonly level: number
  readonly lines: readonly string[]
}

const text = (lua: string): string => lua.replaceAll('\r\n', '\n')

export function runesIn(lua: string): readonly RuneUse[] {
  return [...text(lua).matchAll(/^\t\["([^"\n]+)"\] = \{\n([\s\S]*?)^\t\}/gm)].flatMap(
    ([, name = '', uses = '']) =>
      [...uses.matchAll(/^\t\t\["([^"\n]+)"\] = \{\n([\s\S]*?)^\t\t\}/gm)].flatMap(
        ([, place = '', body = '']) => {
          const lines = [...body.matchAll(/^\t{4}"((?:[^"\\\n]|\\.)*)",/gm)].map(([, line = '']) =>
            line.replaceAll('\\n', ' / ')
          )
          const type = /^\t{4}type = "([^"]+)"/m.exec(body)?.[1] ?? 'Rune'
          const level = Number(/^\t{4}levelReq = (\d+)/m.exec(body)?.[1] ?? 0)
          // Where it only does what bonding adds, it does nothing for who only puts it there.
          return lines.length > 0 ? [{ name, place, type, level, lines }] : []
        }
      )
  )
}

/** What each skill or support does, by the id of what the gem grants. */
export function skillWordsIn(lua: string): ReadonlyMap<string, string> {
  return new Map(
    [...text(lua).matchAll(/^skills\["([^"\n]+)"\] = \{\n([\s\S]*?)^\}/gm)].flatMap(
      ([, id = '', body = '']) => {
        const said = /^\tdescription = "((?:[^"\\\n]|\\.)*)"/m.exec(body)?.[1]
        const cost = Number(/\bmanaMultiplier = (-?\d+)/.exec(body)?.[1] ?? 0)
        const more = cost === 0 ? '' : ` Mana cost of the skill: ${cost > 0 ? '+' : ''}${cost}%.`
        return said
          ? [[id, `${said.replaceAll('\\n', ' ').replaceAll('\\"', '"')}${more}`] as const]
          : []
      }
    )
  )
}

/** Reads once, and again only when it failed. */
export function readOnce<T>(read: () => Promise<T>): () => Promise<T> {
  let reading: Promise<T> | null = null
  return () => {
    reading ??= read().catch((error: unknown) => {
      reading = null
      throw error
    })
    return reading
  }
}

const SKILL_FILES = ['act_dex', 'act_int', 'act_str', 'sup_dex', 'sup_int', 'sup_str', 'other']

/** From the lists that come with the engine; nothing is asked of the internet. */
export function effectReader(pobRoot: string) {
  const data = path.join(pobRoot, 'src', 'Data')
  return {
    runes: readOnce(async () => runesIn(await readFile(path.join(data, 'ModRunes.lua'), 'utf8'))),
    skillWords: readOnce(async () => {
      const files = await Promise.all(
        SKILL_FILES.map((name) => readFile(path.join(data, 'Skills', `${name}.lua`), 'utf8'))
      )
      return new Map(files.flatMap((file) => [...skillWordsIn(file)]))
    })
  }
}
export type Effects = ReturnType<typeof effectReader>
