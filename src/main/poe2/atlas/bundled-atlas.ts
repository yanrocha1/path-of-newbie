import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { readAtlasPackage, type AtlasPackage } from '../../../shared/poe2/atlas'
import type { AtlasByLanguage } from '../../../shared/poe2/atlas/atlas-ipc'
import { getPobEngineResourcePaths } from '../engine/pob-engine-paths'
import { atlasIdsOf, idsOnce, type AtlasIds } from '../live/atlas-lines'
import { readAtlasFile } from './atlas-file'

async function readBundled(folder: string, file: string): Promise<AtlasPackage> {
  const read = readAtlasPackage(await readFile(path.join(folder, file), 'utf8'))
  if (!read.ok) {
    throw new Error(`${file}: ${read.problem}`)
  }
  return read.atlas
}

/** The Atlas of the game, made by config/scripts/poe2/generate-atlas.mjs. */
export async function readBundledAtlas(folder: string): Promise<AtlasByLanguage | null> {
  try {
    const [en, pt] = await Promise.all([
      readBundled(folder, 'en.json'),
      readBundled(folder, 'pt-BR.json')
    ])
    return { en, pt }
  } catch (error) {
    console.error('[poe2] the bundled Atlas was not read', error)
    return null
  }
}

export async function readAtlas(userDataDir: string): Promise<AtlasByLanguage | null> {
  const own = await readAtlasFile(userDataDir)
  if (own) {
    return { en: own, pt: own }
  }
  const { treesDir } = getPobEngineResourcePaths()
  return readBundledAtlas(path.join(path.dirname(treesDir), 'poe2-atlas'))
}

/** How the game's log calls each point. Null when this Atlas does not say it, undefined when it was not
 *  read: the rest of the log is read all the same. */
async function readAtlasIds(userDataDir: string): Promise<AtlasIds | null | undefined> {
  try {
    const both = await readAtlas(userDataDir)
    return both ? atlasIdsOf(both.en) : undefined
  } catch (error) {
    console.error('[poe2] the points of the Atlas were not read', error)
    return undefined
  }
}

export const atlasIdsOnce = (userDataDir: string): (() => Promise<AtlasIds | null>) =>
  idsOnce(() => readAtlasIds(userDataDir))
