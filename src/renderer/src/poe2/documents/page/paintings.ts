import { classNameId } from '../../../../../shared/poe2/class-names'
import { fold, type Picture, type Subject } from '../../../../../shared/poe2/documents'
import type { ArtId } from '../../art/class-art'

/** Our own paintings: one for each class, and three of the app's screens. */
export const SCENES = ['atlas', 'forge', 'road'] as const
export type SceneId = (typeof SCENES)[number]
export type PaintingId = ArtId | SceneId

const SCENE_NAMES: Readonly<Record<SceneId, readonly string[]>> = {
  atlas: ['atlas', 'mapas', 'maps', 'montanha'],
  forge: ['forja', 'forge', 'bancada', 'bench', 'criacao'],
  road: ['estrada', 'road', 'caminho', 'campanha', 'viajante']
}

/** What each subject is painted with when nobody chose. */
export const SUBJECT_PAINTING: Readonly<Record<Subject, SceneId>> = {
  campaign: 'road',
  build: 'road',
  items: 'forge',
  crafting: 'forge',
  gems: 'forge',
  tree: 'atlas',
  maps: 'atlas',
  currency: 'forge',
  other: 'road'
}

export const isScene = (id: PaintingId): id is SceneId => SCENES.some((scene) => scene === id)

export function paintingNamed(written: string): PaintingId | null {
  const asked = fold(written)
  return SCENES.find((id) => SCENE_NAMES[id].includes(asked)) ?? classNameId(written)
}

export const paintingOf = (picture: Picture | null): PaintingId | null =>
  picture?.from === 'painting' && !picture.spoiler ? paintingNamed(picture.name) : null
