import { MOST_OPTIONS, type BuildTool } from '../../../shared/poe2/build-tools'
import { PRICE_CURRENCIES } from '../../../shared/poe2/prices'
import { CHANGE_KINDS } from './change-kinds'
import { CHECK_SWAP_TOOL } from './check-swap-tool-list'
import { ASKED } from './read-changes'
import { LEVELING_TOOL } from './leveling-tool-list'
import { object, text, type Field, type ObjectSchema } from './tool-schema'

export type BuildToolDefinition = {
  name: BuildTool
  description: string
  inputSchema: ObjectSchema
}

const WHICH_BUILD =
  '"current" (the build in use, the default), "person" (the player as the app knows them: level, points and kept items), "pasted" (the last build code or link the player sent in this chat), a build file they attached such as "attached-1a2b3c4d", a draft such as "draft-1", or the name of a build in "Minhas builds" ("My builds").'

const AT_LEVEL: Field = {
  type: 'integer',
  description:
    'Leave it out for the build as it was saved. With it, everything is measured at this character level, in the stage the build has for it, and the changes also go to the later stages, never to the earlier ones.'
}

const CHANGE: ObjectSchema = object(
  {
    kind: {
      type: 'string',
      enum: CHANGE_KINDS,
      description: [
        'item: put on the item in "text" at "slot" (no text: leave the place empty).',
        'support: in the skill "skill", "add" and/or "remove" a support gem.',
        'skill: "add" or "remove" a skill gem.',
        'main_skill: calculate the damage of "skill".',
        'gem_level: give the skill gem "skill" the level "value".',
        'point: "add" or "remove" a notable or keystone of the passive tree; the way to it is taken too.',
        'ascendancy: "add" is another ascendancy of the same class; its points are taken after, with "point".',
        'level: character level "value".',
        'penalty: elemental resistance penalty "value", 0 to 60 (60 is the endgame).'
      ].join(' ')
    },
    slot: text(
      'For item: Weapon 1, Weapon 2, Helmet, Body Armour, Gloves, Boots, Belt, Amulet, Ring 1, Ring 2, Flask 1, Flask 2, Charm 1, Charm 2, Charm 3, or a jewel place such as "Jewel 12345" from see_build.'
    ),
    text: text(
      'For item: the whole text of the item, line by line, as copied from the game or the trade site.'
    ),
    skill: text('Name of the skill gem.'),
    add: text('Name of what comes in. Several go in one text, with ";" between them.'),
    remove: text('Name of what goes out, or several as in "add".'),
    value: { type: 'integer', description: 'For gem_level, level and penalty.' },
    attribute: {
      type: 'string',
      enum: ['strength', 'dexterity', 'intelligence'],
      description: 'For point: what the attribute points on the way give.'
    }
  },
  ['kind']
)

const PLACE = text(
  'Weapon 1, Weapon 2, Helmet, Body Armour, Gloves, Boots, Belt, Amulet, Ring 1, Ring 2, Flask 1, Flask 2, Charm 1, Charm 2 or Charm 3.'
)
const PLANNED: ObjectSchema = object(
  {
    place: PLACE,
    what: text('What to look for, in a few words of the language of the player.'),
    needs: {
      type: 'array',
      description: 'What it must bring, each in a few words, such as "30 cold resistance".',
      items: text('One of them.')
    },
    why: text('Why, in one short line, in the language of the player.'),
    old: text(
      'What to do with the piece they wear there now, in a few words: keep it for later, sell it, break it down.'
    ),
    from_level: {
      type: 'integer',
      description: 'The least item level or required level to look for.'
    },
    to_level: { type: 'integer', description: 'The most required level: never above theirs.' },
    most: { type: 'number', description: 'The most to pay for it, in the currency of the list.' },
    in_set: {
      type: 'boolean',
      description:
        'true when it touches elemental resistances, a needed attribute or Spirit, so it only works together with the others that do.'
    }
  },
  ['place', 'what', 'why', 'old', 'most']
)

/** Few tools, with plain names: the free AIs have to get them right too. */
export const BUILD_TOOL_DEFINITIONS: readonly BuildToolDefinition[] = [
  {
    name: 'see_build',
    description:
      "Calculates a build now with the app's Path of Building engine. Gives its numbers, skills with supports, items and passive notables.",
    inputSchema: object({
      build: text(`Which build: ${WHICH_BUILD}`),
      level: AT_LEVEL,
      show_numbers: {
        type: 'boolean',
        description:
          'true only when the player asked for the numbers of the build. Left out, they are only for you.'
      }
    })
  },
  {
    name: 'try_changes',
    description: `Tries changes on a copy of a build and gives the numbers before and after, calculated by Path of Building. Several changes go together in one option, up to a whole new path: main skill, ascendancy, a branch of the tree and items; up to ${MOST_OPTIONS} options are compared in one call. Never changes the player's build. Each option becomes a draft to go on from. The player sees the table only by what "asked" says. Example: {"asked":"swap","options":[{"name":"New ring","changes":[{"kind":"item","slot":"Ring 1","text":"Rarity: Rare\\nStorm Loop\\nSapphire Ring\\n--------\\n+55 to maximum Life"},{"kind":"support","skill":"Comet","add":"Arcane Tempo"}]}]}`,
    inputSchema: object(
      {
        build: text('Where to begin, as "build" in see_build.'),
        level: AT_LEVEL,
        asked: {
          type: 'string',
          enum: ASKED,
          description:
            'What the player asked for, which decides whether they see the numbers. "guidance": what to do, which points to take and in what order, what something is for; the numbers are only for you to answer better, and nothing is drawn. "swap": whether to change an item, a gem, a support, the build or its way. "numbers": they asked for numbers or a comparison. In doubt, "guidance".'
        },
        options: {
          type: 'array',
          description: `What to try, 1 to ${MOST_OPTIONS} options.`,
          items: object(
            {
              name: text(
                'The name of the option, one to three words, in the language of the player.'
              ),
              build: text(
                'Only to compare with another build: its name or draft, as in "build". Leave "changes" out to measure it as it is.'
              ),
              changes: {
                type: 'array',
                description: 'The changes of this option, in order.',
                items: CHANGE
              }
            },
            []
          )
        }
      },
      ['asked', 'options']
    )
  },
  CHECK_SWAP_TOOL,
  {
    name: 'new_build',
    description:
      'Begins an empty build as a draft: no items and no points yet. Go on with try_changes on that draft.',
    inputSchema: object(
      {
        class: text('The class, as "Witch".'),
        ascendancy: text('The ascendancy, or leave it out.'),
        main_skill: text('The skill gem that deals the damage.'),
        level: { type: 'integer', description: 'Character level, 1 to 100.' }
      },
      ['class', 'main_skill', 'level']
    )
  },
  {
    name: 'find_names',
    description:
      "Finds in the engine's own data the exact English name, what it asks (level and attributes) and what it does. Use it instead of your memory before you name or suggest a gem, passive, item base, unique, rune or modifier. Searches names and effects. A unique without a minimum level is said as such.",
    inputSchema: object(
      {
        kind: {
          type: 'string',
          enum: ['skill', 'support', 'passive', 'base', 'unique', 'rune', 'modifier'],
          description: 'What to look for.'
        },
        text: text('Words in English, as "chaos damage" or "Ring".')
      },
      ['kind', 'text']
    )
  },
  {
    name: 'offer_build',
    description:
      'Shows the player the card of a finished draft, with what changes and the numbers before and now. A change of their build becomes a path of it, to use or keep, and the original of the guide stays whole; another class goes to "Minhas builds" ("My builds"). The card also copies the Path of Building code. Only the click of the player changes anything. Use it for every change or build you recommend, once compared.',
    inputSchema: object(
      {
        build: text('The draft, such as "draft-2". "current" also works, to give the code.'),
        name: text('A short name for the build, in the language of the player.')
      },
      ['build', 'name']
    )
  },
  {
    name: 'list_builds',
    description:
      'The builds the player keeps in "Minhas builds" ("My builds"): id, name, class, level, stages and which one is in use. Takes nothing.',
    inputSchema: object({})
  },
  {
    name: 'use_build',
    description:
      'Puts another build in use, from this conversation, which goes on with it. The app reads and checks the file itself. Use it whenever the player asks to use, switch to or import a build. The .build files of the phases of one guide become one build in one call: never one call for each. Depending on their access, the app shows a card with one button or changes it at once; the answer says which. For a change of the build in use you worked out, use offer_build.',
    inputSchema: object(
      {
        build: text(
          'An attached file such as "attached-1a2b3c4d", a .build or .xml file of the PC (as list_files names it, or its full path), a draft, "pasted", or the id or name of one of list_builds.'
        ),
        name: text(
          'A short name for it, in the language of the player. Leave it out to keep its own.'
        ),
        others: {
          type: 'array',
          description:
            'Only for a .build file that is one phase of a guide: the other files of the same build, attached or of the PC. Leave it out to join those attached in the same message, and the attached ones of the same guide. Send an empty list to use that file alone.',
          items: text('One file, named as in "build".')
        },
        pick: text(
          'Which file goes in use, of two versions or endings of the same moment. Only when the player said which.'
        )
      },
      ['build']
    )
  },
  {
    name: 'review_items',
    description:
      'The player changed items and wants you to look ("I updated my items, take a look"). Takes nothing. Gives their life, damage and resistances before and now, the worst problem found, and the places whose item the app does not know.',
    inputSchema: object({})
  },
  {
    name: 'rank_copied_items',
    description:
      'Which of the items the player copied in the game with Ctrl+C is best for what they play now, in order, with what each changes, where it goes and why some cannot be judged. Use it when they ask which item is better or what to wear of what they found, and keep its order and reasons: it is the order on their screen. Takes nothing. Asks nothing of the trade site.',
    inputSchema: object({})
  },
  {
    name: 'see_shopping',
    description:
      'The shopping list of the build in use: how much the player had and has left, each piece with its state, what still lacks in resistances, attributes and Spirit, and the level block to buy for, with prices the app already has. Asks nothing of the trade site.',
    inputSchema: object({})
  },
  {
    name: 'plan_shopping',
    description:
      'Writes the whole shopping plan in the "O que melhorar" ("What to improve") tab: one piece for each place, the most important first, without asking the trade site. Call it again to change anything: how much they have, how often they change pieces, or the pieces. "pieces" replaces those not bought yet, so send them all. What was bought stays.',
    inputSchema: object({
      has: { type: 'number', description: 'How much the player said they have now.' },
      currency: { type: 'string', enum: PRICE_CURRENCIES, description: 'In which currency.' },
      every: {
        type: 'integer',
        description: 'How many levels between one change of pieces and the next, when they say so.'
      },
      resistance_goal: {
        type: 'integer',
        description:
          'What each elemental resistance has to reach. Left out: 75 after the campaign, 0 before.'
      },
      penalty: {
        type: 'integer',
        description:
          'What the elemental resistances lose now, only while the level does not say it: 0 in act 1, 10 more for each act, 60 after the campaign.'
      },
      pieces: { type: 'array', description: 'The pieces, in order.', items: PLANNED }
    })
  },
  {
    name: 'pick_piece',
    description:
      'Puts one item for sale in its place of the list, with its link, after measuring the player before and after it. Refuses what they cannot use, what does not fit the money and what breaks their resistances. Not for a piece of the set: that is choose_set. Use it instead of link_to_item for a piece of the list.',
    inputSchema: object(
      {
        place: text('Its place in the list, as in plan_shopping.'),
        reference: text('The reference find_items_for_sale gave the item, such as "item-3".'),
        this_one: { type: 'boolean', description: 'As in link_to_item.' }
      },
      ['place', 'reference']
    )
  },
  {
    name: 'choose_set',
    description:
      'For the pieces of the list planned with "in_set": from what was found with "for_place", works out in the app the combination that closes resistances with slack, attributes, Spirit and money and has most substitutes, checks it whole on the site once, and gives two to four links in the order to buy. Gives no link when a single sale could undo it, and says what to change. Call it again after each piece of the set the player marks.',
    inputSchema: object({
      go_on: {
        type: 'boolean',
        description:
          'True only after the player was warned that a piece has fewer than three options and said to go on.'
      }
    })
  },
  {
    name: 'mark_piece',
    description:
      'Marks what the player says of a piece they had the link of: bought, or gone. Counts again what is left and what the other pieces must bring.',
    inputSchema: object(
      {
        place: text('Its place in the list, as in plan_shopping.'),
        as: { type: 'string', enum: ['bought', 'gone'], description: 'As the player said.' },
        paid: { type: 'number', description: 'Only when they paid another amount.' }
      },
      ['place', 'as']
    )
  },
  LEVELING_TOOL
]
