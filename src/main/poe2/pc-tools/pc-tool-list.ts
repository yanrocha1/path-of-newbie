import type { PcTool } from '../../../shared/poe2/pc-tools'

type Field = { type: 'string' | 'integer'; description: string }
type PcToolDefinition = {
  name: PcTool
  description: string
  inputSchema: {
    type: 'object'
    properties: Record<string, Field>
    required: string[]
    additionalProperties: false
  }
}

const tool = (
  name: PcTool,
  description: string,
  properties: Record<string, Field>,
  required: string[]
): PcToolDefinition => ({
  name,
  description,
  inputSchema: { type: 'object', properties, required, additionalProperties: false }
})
const text = (description: string): Field => ({ type: 'string', description })

/** Paid for in every message, so each one says only what the AI cannot guess. */
export const PC_TOOL_DEFINITIONS: readonly PcToolDefinition[] = [
  tool(
    'pc_read',
    "Reads a text file of the player's PC.",
    {
      path: text('Full path.'),
      from_line: { type: 'integer', description: 'First line. Default 1.' }
    },
    ['path']
  ),
  tool(
    'pc_search',
    'Finds files in a folder by name, or lines by text.',
    {
      folder: text('Full path.'),
      name: text('File name, with * allowed.'),
      text: text('Exact text to find inside the files; case does not matter.')
    },
    ['folder']
  ),
  tool(
    'pc_write',
    'Writes a whole text file, new or in place of the old one.',
    { path: text('Full path.'), text: text('All of its text.') },
    ['path', 'text']
  ),
  tool(
    'pc_edit',
    'Changes one part of a text file.',
    {
      path: text('Full path.'),
      old: text('The part as it is now; it must be there only once.'),
      new: text('What goes in its place.')
    },
    ['path', 'old', 'new']
  ),
  tool(
    'pc_run',
    "Runs a command in PowerShell on the player's PC, without a window.",
    { command: text('The command.'), folder: text('Where to run it, as a full path.') },
    ['command']
  ),
  tool(
    'pc_wait',
    'Waits for a pc_ tool that answered "still waiting".',
    { id: text('The id it gave.') },
    ['id']
  )
]
