import type { BuildToolDefinition } from './tool-list'
import { object, text } from './tool-schema'

export const CHECK_SWAP_TOOL: BuildToolDefinition = {
  name: 'check_swap',
  description:
    'Before you suggest one swap with the small card (the poe2-swap block): makes the check of the card and says whether the player can accept it, or why not. Changes nothing.',
  inputSchema: object(
    {
      kind: {
        type: 'string',
        enum: ['support', 'point', 'item'],
        description: 'As in the block. A point may be of the ascendancy of the build.'
      },
      skill: text('For support: the skill gem.'),
      add: text('What comes in.'),
      remove: text('What goes out. Several points go in one text, with ";" between them.'),
      slot: text('For item: its place, as in the block.'),
      text: text('For item: the whole text the player pasted, as they did.')
    },
    ['kind']
  )
}
