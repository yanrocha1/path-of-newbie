import type { JewelTool } from '../../../shared/poe2/live/tool-names'
import { object, type ObjectSchema } from '../build-tools/tool-schema'

export const JEWEL_TOOL_DEFINITIONS: readonly {
  name: JewelTool
  description: string
  inputSchema: ObjectSchema
}[] = [
  {
    name: 'set_jewel',
    description:
      'Only when the player asks: tells the app that the jewel they copied last with Ctrl+C is in a socket of their tree, in place of any there, or that a socket is empty now. Nothing changes in the game.',
    inputSchema: object(
      {
        do: { type: 'string', description: 'What to do.', enum: ['place', 'take_out'] },
        socket: {
          type: 'integer',
          description: 'The id of the socket. Empty when only one can be meant.'
        }
      },
      ['do']
    )
  }
]
