import { ITEM_SLOTS } from '../../../shared/poe2/highlight-targets'
import { LOOK_FOR } from '../../../shared/poe2/leveling'
import type { BuildToolDefinition } from './tool-list'
import { object, text, type Field } from './tool-schema'

const STEP_LEVEL: Field = {
  type: 'integer',
  description: 'From which level. Left out: the first one of the act that can use it.'
}
const STEP_WHY = text('Why, in one short sentence in the language of the player.')

export const LEVELING_TOOL: BuildToolDefinition = {
  name: 'set_leveling',
  description:
    'The leveling of the build in use, act by act, in the Leveling tab. With nothing it only reads: what the app took from the guide, what nobody told, and the bonuses with a choice. With "acts" it writes what depends on the build; each part sent takes the place of that part of that act, so send it whole. Rewards, flasks, resistances and penalties are of the app and cannot be written. In "why" name no area, boss or quest and give no percentage: the app shows what it measured. Use it when the player brings a guide or asks to set up the leveling.',
  inputSchema: object({
    acts: {
      type: 'array',
      description: 'Acts 1 to 6, and 7 for the first maps. Only the ones to change.',
      items: object(
        {
          act: { type: 'integer', description: '1 to 7.' },
          skills: {
            type: 'array',
            description: 'Every skill in use at the end of the act, the main one first.',
            items: object(
              {
                gem: text('Exact English name.'),
                level: STEP_LEVEL,
                instead: text('The skill it takes the place of, if any.'),
                why: STEP_WHY,
                supports: {
                  type: 'array',
                  description: 'Its support gems.',
                  items: object(
                    {
                      gem: text('Exact English name.'),
                      level: STEP_LEVEL,
                      instead: text(
                        'The support it takes the place of, if any: the app then measures the swap.'
                      ),
                      why: STEP_WHY
                    },
                    ['gem']
                  )
                }
              },
              ['gem']
            )
          },
          pieces: {
            type: 'array',
            description: 'The pieces to change in the act.',
            items: object(
              {
                slot: { type: 'string', enum: ITEM_SLOTS, description: 'Where it goes.' },
                unique: text('A unique, by its exact English name.'),
                base: text('Or a base, by its exact English name.'),
                look_for: {
                  type: 'array',
                  description: 'What to look for in it, the most important first, up to 4.',
                  items: {
                    type: 'string',
                    enum: LOOK_FOR.map(({ en }) => en),
                    description: 'One of the list.'
                  }
                },
                level: STEP_LEVEL,
                why: STEP_WHY
              },
              ['slot']
            )
          },
          points: {
            type: 'array',
            description: 'Passive points to take and to give back.',
            items: object({
              take: { type: 'integer', description: 'How many to take.' },
              back: { type: 'integer', description: 'How many to give back.' },
              level: STEP_LEVEL,
              why: STEP_WHY
            })
          }
        },
        ['act']
      )
    },
    choices: {
      type: 'array',
      description: 'Which option to take in a bonus with a choice, by the ids this tool gives.',
      items: object({ bonus: text('Its id.'), option: text('The id of it.'), why: STEP_WHY }, [
        'bonus',
        'option'
      ])
    },
    from_guide: {
      type: 'boolean',
      description:
        'True goes back to what the guide says. What you wrote stays kept, and the player can bring it back.'
    }
  })
}
