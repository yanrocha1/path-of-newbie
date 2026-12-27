import type { GameFileTool } from '../../../shared/poe2/game-files'

export type FileToolDefinition = {
  name: GameFileTool
  description: string
  inputSchema: {
    type: 'object'
    properties: Record<string, { type: 'string' | 'integer'; description: string }>
    required: string[]
    additionalProperties: false
  }
}

const NEEDS_LEAVE = 'Read-only. Works only while the player allows it in the app.'

export const FILE_TOOL_DEFINITIONS: readonly FileToolDefinition[] = [
  {
    name: 'list_files',
    description: `Lists the Path of Exile 2 files on the player's PC that you may read: loot filters, build files, and the game's language and filter in use. ${NEEDS_LEAVE}`,
    inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false }
  },
  {
    name: 'read_file',
    description: `Reads part of one file that list_files showed. ${NEEDS_LEAVE}`,
    inputSchema: {
      type: 'object',
      properties: {
        file: { type: 'string', description: 'The file, exactly as list_files wrote it.' },
        from_line: { type: 'integer', description: 'The first line to read. Default 1.' }
      },
      required: ['file'],
      additionalProperties: false
    }
  },
  {
    name: 'search_files',
    description: `Finds the lines that contain a text, in one file or in all of them. ${NEEDS_LEAVE}`,
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The exact text to find; case does not matter.' },
        file: { type: 'string', description: 'Search only this file, as list_files wrote it.' }
      },
      required: ['text'],
      additionalProperties: false
    }
  }
]
