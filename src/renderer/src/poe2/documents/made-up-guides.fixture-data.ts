import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import {
  CAMPAIGN_PT,
  CHEAP_PT,
  MECHANIC_PT,
  OLD_WORDS_PT,
  OPENED_PT,
  PIECE_EN,
  PIECE_PT,
  SAME_TWICE_PT,
  SIGNS_PT
} from '../../../../shared/poe2/documents/made-up-guides.fixture-data'
import type { KeptDocument } from './documents-store'

declare global {
  /** Only in config/scripts/poe2/fotos-dos-guias.mjs, on a computer with internet. */
  var poe2RealPicture: ((key: PictureKey) => Promise<string | null>) | undefined
}

/** The pictures of the game that are in the repository: inside the page, as main hands them over. */
const OURS = import.meta.glob<string>('../assets/[A-Z]*.webp', {
  query: '?inline',
  import: 'default'
})

/** What main would answer: the real picture, or nothing. A drawing in its place would show a page that
 *  nobody will have. */
export async function realPicture(key: PictureKey): Promise<string | null> {
  const name = key.slice(key.indexOf(':') + 1).replaceAll(' ', '_')
  return (
    (await globalThis.poe2RealPicture?.(key)) ?? (await OURS[`../assets/${name}.webp`]?.()) ?? null
  )
}

const guide = (id: string, text: string): KeptDocument => ({
  id,
  text,
  state: 'ready',
  madeAt: '2026-01-05T12:00:00.000Z'
})

export const CAMPAIGN = 'doc-000000a1'
export const MECHANIC = 'doc-000000a2'
export const PIECE = 'doc-000000a3'
export const CHEAP = 'doc-000000a4'
export const OLD_WORDS = 'doc-000000a5'
export const SIGNS = 'doc-000000a6'
export const OPENED = 'doc-000000a7'
export const SAME_TWICE = 'doc-000000a8'
export const madeUpGuides = (language: 'pt' | 'en' = 'pt'): readonly KeptDocument[] => [
  guide(CAMPAIGN, CAMPAIGN_PT),
  guide(MECHANIC, MECHANIC_PT),
  guide(PIECE, language === 'pt' ? PIECE_PT : PIECE_EN),
  guide(CHEAP, CHEAP_PT),
  guide(OLD_WORDS, OLD_WORDS_PT),
  guide(SIGNS, SIGNS_PT),
  guide(OPENED, OPENED_PT),
  guide(SAME_TWICE, SAME_TWICE_PT)
]
