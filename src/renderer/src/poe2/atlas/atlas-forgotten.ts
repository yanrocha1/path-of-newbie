import type { KeptPoints } from './atlas-points'
import { NO_PROFILE, routesForgotten, treesForgotten } from './atlas-saved'
import type { KeptAtlas } from './atlas-whose'

const NO_ANSWERS: KeptAtlas['answers'] = { profile: NO_PROFILE, goals: [] }

/** Without what the person said about themself. The points and the route stay. */
export const forgotten = (atlas: KeptAtlas): KeptAtlas => ({
  ...atlas,
  trees: treesForgotten(atlas.trees),
  ...(atlas.routes ? { routes: routesForgotten(atlas.routes) } : {}),
  answers: NO_ANSWERS
})

/** As "forget me" leaves them. */
export const withoutAnswers = (atlases: KeptPoints['atlases']): Partial<KeptPoints> => ({
  atlases: Object.fromEntries(Object.entries(atlases).map(([id, atlas]) => [id, forgotten(atlas)])),
  untold: true
})
