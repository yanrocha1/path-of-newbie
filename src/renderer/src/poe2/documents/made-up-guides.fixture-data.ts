import type { PictureKey } from '../../../../shared/poe2/game-pictures'
import {
  CAMPAIGN_PT,
  CHEAP_PT,
  MECHANIC_PT,
  PIECE_EN,
  PIECE_PT
} from '../../../../shared/poe2/documents/made-up-guides.fixture-data'
import { madeUp } from '../pictures/made-up-picture.fixture-data'
import type { KeptDocument } from './documents-store'

const asAddress = (drawing: string): string => `data:image/svg+xml,${encodeURIComponent(drawing)}`

/** A landscape of triangles, in the place of a photo of the wiki or of the person. */
function madeUpPhoto(hue: number): string {
  return asAddress(
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="600" viewBox="0 0 960 600"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="hsl(${hue} 45% 9%)"/><stop offset="1" stop-color="hsl(${hue + 30} 60% 38%)"/></linearGradient><radialGradient id="l"><stop stop-color="hsl(${hue + 40} 90% 78%)"/><stop offset="1" stop-color="hsl(${hue + 30} 80% 50%)" stop-opacity="0"/></radialGradient></defs><path fill="url(#s)" d="M0 0h960v600H0z"/><circle cx="600" cy="330" r="230" fill="url(#l)"/><path fill="hsl(${hue} 35% 16%)" d="M0 430 190 230 330 400 470 290 640 470 790 300 960 440V600H0z"/><path fill="hsl(${hue} 40% 8%)" d="M0 520 240 400 420 530 620 420 800 540 960 470V600H0z"/></svg>`
  )
}

const ICON = /^wiki:(.+)_inventory_icon\.png$/

/** What main would answer. The piece of the wiki is larger than the one of the game's site. */
export function madeUpAnswer(key: PictureKey): string | null {
  const icon = ICON.exec(key)?.[1]
  if (icon) {
    return madeUp(`base:${icon}`).replace(/(width|height)%3D%22156/g, '$1%3D%22300')
  }
  return key.startsWith('wiki:') ? madeUpPhoto(key.length * 17) : madeUp(key)
}

const guide = (id: string, text: string): KeptDocument => ({
  id,
  text,
  state: 'ready',
  madeAt: '2026-01-05T12:00:00.000Z',
  pictures: { 'img-0000000000aa': madeUpPhoto(205) }
})

export const CAMPAIGN = 'doc-000000a1'
export const MECHANIC = 'doc-000000a2'
export const PIECE = 'doc-000000a3'
export const CHEAP = 'doc-000000a4'
export const madeUpGuides = (language: 'pt' | 'en' = 'pt'): readonly KeptDocument[] => [
  guide(CAMPAIGN, CAMPAIGN_PT),
  guide(MECHANIC, MECHANIC_PT),
  guide(PIECE, language === 'pt' ? PIECE_PT : PIECE_EN),
  guide(CHEAP, CHEAP_PT)
]
