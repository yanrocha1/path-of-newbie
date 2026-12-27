import { POE2_APP_IDENTITY } from './app-identity'
import { ATLAS_TOOLS, type AtlasTool } from './atlas-tools/tool-names'
import { ATTACHMENT_TOOLS, type AttachmentTool } from './attachments'
// The names alone: Orca's small processes load this, and the build refuses them for their size.
import { BUILD_TOOLS, FROM_SITE_TOOLS, isToolHere, type BuildTool } from './build-tools/tool-names'
import { DOCUMENT_TOOLS, type DocumentTool } from './documents/tool-names'
import { GAME_FILE_TOOLS, toolAmong } from './game-files'
import { JEWEL_TOOLS, type JewelTool } from './live/tool-names'
import { NOTEBOOK_TOOLS, type NotebookTool } from './notebook/tool-names'
import { FILTER_TOOLS, type FilterTool } from './session-help/tool-names'
import { TRADE_TOOLS, type TradeTool } from './trade-tools/tool-names'

/** Every tool of the app the AI has: what reads the game's files and those the
 *  person attached, works on a build, on the Atlas and on the item filter, says which jewel is in a socket, makes pages, notes in the
 *  person's notebook, and looks
 *  for items on sale. A version that never asks the trade site has none of the last ones. */
export const APP_TOOLS = [
  ...GAME_FILE_TOOLS,
  ...ATTACHMENT_TOOLS,
  ...BUILD_TOOLS.filter(isToolHere),
  ...ATLAS_TOOLS,
  ...FILTER_TOOLS,
  ...JEWEL_TOOLS,
  ...DOCUMENT_TOOLS,
  ...NOTEBOOK_TOOLS,
  ...(POE2_APP_IDENTITY.tradeValues ? TRADE_TOOLS : [])
] as const
export type AppTool = (typeof APP_TOOLS)[number]

/** The tools under the names Claude (`mcp__game_files__`) or OpenCode (`game_files_`) gives them. */
export const appToolNames = (prefix: string): string[] =>
  APP_TOOLS.map((tool) => `${prefix}${tool}`)

export const buildTool = (name: string): BuildTool | null => toolAmong(BUILD_TOOLS, name)
export const attachmentTool = (name: string): AttachmentTool | null =>
  toolAmong(ATTACHMENT_TOOLS, name)
export const atlasTool = (name: string): AtlasTool | null => toolAmong(ATLAS_TOOLS, name)
export const filterTool = (name: string): FilterTool | null => toolAmong(FILTER_TOOLS, name)
export const jewelTool = (name: string): JewelTool | null => toolAmong(JEWEL_TOOLS, name)
export const documentTool = (name: string): DocumentTool | null => toolAmong(DOCUMENT_TOOLS, name)
export const notebookTool = (name: string): NotebookTool | null => toolAmong(NOTEBOOK_TOOLS, name)
export const tradeTool = (name: string): TradeTool | null => toolAmong(TRADE_TOOLS, name)

/** Whose answers come with links to the trade site. */
export const givesTradeLinks = (name: string): boolean => {
  const tool = buildTool(name)
  return tradeTool(name) !== null || (tool !== null && FROM_SITE_TOOLS.has(tool))
}
