import { KEEPABLE } from '../../../shared/poe2/session-help/filter-steps'
import type { FilterTool } from '../../../shared/poe2/session-help/tool-names'
import { object, type Field, type ObjectSchema } from '../build-tools/tool-schema'

const kinds = (description: string): Field => ({
  type: 'array',
  description,
  items: { type: 'string', description: 'A class of item.', enum: KEEPABLE }
})

export const FILTER_TOOL_DEFINITIONS: readonly {
  name: FilterTool
  description: string
  inputSchema: ObjectSchema
}[] = [
  {
    name: 'set_loot_filter',
    description:
      "Hides more or less with the app's item filter, when the player asks: never edit a filter file for it. Whatever words they use for it. Empty, it tells how it is and which filter the game uses. What the build looks for, uniques and what has value always stay.",
    inputSchema: object({
      change: {
        type: 'string',
        description: 'before: as it was before the last change.',
        enum: ['cleaner', 'looser', 'before']
      },
      never_hide: kinds('Kinds the player wants always shown.'),
      may_hide: kinds('Kinds to take off that list.')
    })
  },
  {
    name: 'neversink_filter',
    description:
      "The version of NeverSink's loot filter under the app's own. Empty, it tells the one in use, the last one, and what went up or down of tier. Change it only when the player asks.",
    inputSchema: object({
      do: {
        type: 'string',
        description:
          'carry_own_blocks: takes the blocks the player wrote in an old NeverSink to a new file on the last version. go_back: the one before the last change.',
        enum: ['tell', 'use_newest', 'go_back', 'carry_own_blocks']
      },
      filter: {
        type: 'string',
        description: "For carry_own_blocks: the name of the player's filter. Empty, the one in use."
      }
    })
  }
]
