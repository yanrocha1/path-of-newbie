import { readFileSync } from 'node:fs'
import { readAtlasPackage } from '../../../../shared/poe2/atlas'
import type { AtlasByLanguage } from '../../../../shared/poe2/atlas/atlas-ipc'

const read = (language: 'en' | 'pt-BR') => {
  const file = readAtlasPackage(readFileSync(`resources/poe2-atlas/${language}.json`, 'utf8'))
  if (!file.ok) {
    throw new Error('The Atlas of the app does not open')
  }
  return file.atlas
}

/** The Atlas that comes with the app. */
export const bothAtlases = (): AtlasByLanguage => ({ en: read('en'), pt: read('pt-BR') })
