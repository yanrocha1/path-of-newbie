import { gemImage } from '../../build/gem-look'
import { assetUrl } from '../../shell/item-images'

/** The drawing the tables show: the game's own site has one of half its size. */
export function ourGem(name: string): string | null {
  const image = gemImage(name)
  return image && assetUrl(`${image}.webp`)
}
