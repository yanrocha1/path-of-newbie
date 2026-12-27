import { readFile } from 'node:fs/promises'
import path from 'node:path'

/** One support as Path of Building lists it; `gemId` is the list's key, `gameId` goes in the file. */
export type SupportGem = {
  readonly gemId: string
  readonly name: string
  readonly gameId: string
  readonly variantId: string
  readonly skillId: string
  /** The skill it supports no longer freezes, shocks or ignites, which no number tells. */
  readonly stopsAilments?: boolean
}

export type SupportGems = ReadonlyMap<string, SupportGem>

/** The names of those that end freezing, shocking and igniting. */
export const stoppersAmong = (gems: Iterable<SupportGem>): ReadonlySet<string> =>
  new Set([...gems].flatMap((gem) => (gem.stopsAilments ? [gem.name] : [])))

const SKILL = /^skills\["([^"\n]+)"\] = \{\n([\s\S]*?)^\}/gm

/** The supports, by the id of what they grant, with the game's own stat for it. */
export function ailmentStoppersIn(lua: string): readonly string[] {
  return [...lua.replaceAll('\r\n', '\n').matchAll(SKILL)].flatMap(([, id = '', body = '']) =>
    body.includes('"cannot_inflict_elemental_ailments"') ? [id] : []
  )
}

const ENTRY = /^\t\["([^"\n]+)"\] = \{\n([\s\S]*?)^\t\},?$/gm

/** By lower-case name. Only the engine's own list is read, never a name from a build or an answer. */
export function supportGemsIn(lua: string, stoppers: readonly string[] = []): SupportGems {
  const gems = new Map<string, SupportGem>()
  for (const [, gemId = '', body = ''] of lua.replaceAll('\r\n', '\n').matchAll(ENTRY)) {
    const field = (name: string): string =>
      new RegExp(String.raw`^\t\t${name} = "([^"\n]*)"`, 'm').exec(body)?.[1] ?? ''
    const name = field('name')
    if (name && field('gemType') === 'Support' && !gems.has(name.toLowerCase())) {
      gems.set(name.toLowerCase(), {
        gemId,
        name,
        gameId: field('gameId'),
        variantId: field('variantId'),
        skillId: field('grantedEffectId'),
        stopsAilments: stoppers.includes(field('grantedEffectId'))
      })
    }
  }
  return gems
}

const SUPPORT_FILES = ['sup_dex', 'sup_int', 'sup_str'].map((name) =>
  path.join('Skills', `${name}.lua`)
)

export function supportGemReader(pobRoot: string): () => Promise<SupportGems> {
  const data = path.join(pobRoot, 'src', 'Data')
  const readAll = async (): Promise<SupportGems> => {
    const [gems = '', ...skills] = await Promise.all(
      ['Gems.lua', ...SUPPORT_FILES].map((name) => readFile(path.join(data, name), 'utf8'))
    )
    return supportGemsIn(gems, skills.flatMap(ailmentStoppersIn))
  }
  let reading: Promise<SupportGems> | null = null
  return () => {
    reading ??= readAll().catch((error: unknown) => {
      reading = null
      throw error
    })
    return reading
  }
}
