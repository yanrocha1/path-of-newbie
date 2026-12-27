/** What the AI may do with the player's Atlas. Neither marks a point as placed. */
export const ATLAS_TOOLS = ['find_atlas_points', 'make_atlas_route'] as const
export type AtlasTool = (typeof ATLAS_TOOLS)[number]
