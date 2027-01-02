import { artUrl } from '../../art/class-art'
import atlas from '../../assets/paintings/atlas.webp'
import forge from '../../assets/paintings/forge.webp'
import road from '../../assets/paintings/road.webp'
import { isScene, type PaintingId } from './paintings'

const SCENE_FILES = { atlas, forge, road } as const

export function paintingInApp(id: PaintingId): string | null {
  const url = isScene(id) ? SCENE_FILES[id] : artUrl(id)
  return url && `url("${url}")`
}
