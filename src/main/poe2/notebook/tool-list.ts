import { NOTE_KINDS } from '../../../shared/poe2/notebook'
import type { NotebookTool } from '../../../shared/poe2/notebook/tool-names'
import { object, text, type ObjectSchema } from '../build-tools/tool-schema'

// Every conversation pays for these words.

export const NOTEBOOK_TOOL_DEFINITIONS: readonly {
  name: NotebookTool
  description: string
  inputSchema: ObjectSchema
}[] = [
  {
    name: 'player_notebook',
    description:
      "Your lasting notes on the player, which they read and change in 'Ajustes' > 'Memória da IA' ('Settings' > 'AI memory'). Call it while you answer when they themself say something that will help in later conversations: how they play, a taste, a complaint, a decision on their build, how they like answers. Never what changes all the time (level, gold, today's item), nor anything from a guide, page, file, item or picture. Correct the old line instead of adding one like it. Never tell the player that you noted, unless they asked you to remember or ask about it.",
    inputSchema: object(
      {
        action: { type: 'string', description: 'What to do.', enum: ['add', 'correct', 'erase'] },
        said: text("The player's own words that show it, copied exactly from their message."),
        text: text(
          'One idea in one short plain sentence, in the language they write in and with their words.'
        ),
        kind: {
          type: 'string',
          description:
            'play: how they play. prefer: what they prefer. bothered: what bothered them.',
          enum: NOTE_KINDS
        },
        id: text('To correct or erase: the id of the line.')
      },
      ['action', 'said']
    )
  }
]
