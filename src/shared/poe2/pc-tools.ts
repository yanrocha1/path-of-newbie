import { GAME_FILES_SERVER, toolAmong } from './game-files'

/** What an AI on the person's own key does on the PC. The app itself does it, away from OpenCode,
 *  whose own commands would be born with the key in their environment. */
export const PC_TOOLS = [
  'pc_read',
  'pc_search',
  'pc_write',
  'pc_edit',
  'pc_run',
  'pc_wait'
] as const
export type PcTool = (typeof PC_TOOLS)[number]

export const pcTool = (name: string): PcTool | null => toolAmong(PC_TOOLS, name)
export const pcToolNames = (): string[] => PC_TOOLS.map((tool) => `${GAME_FILES_SERVER}_${tool}`)
