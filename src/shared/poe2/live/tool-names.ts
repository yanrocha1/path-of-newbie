/** What the AI may do with the jewels the person has in the tree of the app. Nothing in the game. */
export const JEWEL_TOOLS = ['set_jewel'] as const
export type JewelTool = (typeof JEWEL_TOOLS)[number]
