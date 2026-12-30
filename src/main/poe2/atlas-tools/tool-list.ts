import type { AtlasTool } from '../../../shared/poe2/atlas-tools/tool-names'
import { object, text, type ObjectSchema } from '../build-tools/tool-schema'

export const ATLAS_TOOL_DEFINITIONS: readonly {
  name: AtlasTool
  description: string
  inputSchema: ObjectSchema
}[] = [
  {
    name: 'find_atlas_points',
    description:
      "Searches the player's Atlas trees. Gives each point's number, effects, options, cost and path. Also the Atlas masters (Hilda, Doryani, Jado): which options to take.",
    inputSchema: object({
      text: text('A name, effect, mechanic or master.'),
      tree: text('main, Breach...')
    })
  },
  {
    name: 'make_atlas_route',
    description:
      'Makes the Atlas route: the app links, orders and counts the points, from what the player placed, and fills the rest of each tree. Other trees stay as they are: when the player asks for one tree, send only that one. With back, the route before this one instead.',
    inputSchema: object(
      {
        name: text('A few words, without names of bosses.'),
        why: text('One sentence.'),
        points: {
          type: 'array',
          description: 'What matters most first.',
          items: object(
            {
              point: text('Its name or number.'),
              tree: text('Only when the name is in two.'),
              option: text('Its number, or the app takes the one it recommends.'),
              why: text('One short sentence.')
            },
            ['point']
          )
        },
        trees: text('Trees to put in whole: "Breach, Ritual".'),
        drop: text('Trees to take out.'),
        limits: text('Points left, if they said: "main 10, Breach 4".'),
        back: { type: 'boolean', description: 'The player wants the route before.' }
      },
      []
    )
  }
]
