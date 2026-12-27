import { ANY_PIECES, MECHANIC_NAMES } from '../../../shared/poe2/trade-tools/pieces'
import type { TradeTool } from '../../../shared/poe2/trade-tools/tool-names'
import { SHOP_PLACES } from '../../../shared/poe2/shopping/shop-places'

type Field =
  | { type: 'string'; description: string; enum?: readonly string[] }
  | { type: 'integer' | 'number' | 'boolean'; description: string }
  | { type: 'array'; description: string; items: ObjectSchema | { type: 'string' } }
type ObjectSchema = {
  type: 'object'
  properties: Record<string, Field>
  required: string[]
  additionalProperties: false
}
export type TradeToolDefinition = {
  name: TradeTool
  description: string
  inputSchema: ObjectSchema
}

const object = (properties: Record<string, Field>, required: string[] = []): ObjectSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
})
const integer = (description: string): Field => ({ type: 'integer', description })

export const TRADE_TOOL_DEFINITIONS: readonly TradeToolDefinition[] = [
  {
    name: 'find_items_for_sale',
    description:
      'Looks on the official Path of Exile 2 trade site for items on sale now and gives up to ten, the cheapest first, or with max_price the ones that cost closest to it: a reference for each and all the ad says. Only when the player asked for an item and is ready to buy it now, or asked what to sell one for. It never buys.',
    inputSchema: object({
      piece: {
        type: 'string',
        enum: ANY_PIECES,
        description: 'The kind of piece, for any base. Leave out when "base" or "unique" is given.'
      },
      base: {
        type: 'string',
        description:
          'One exact name: a base, as "Sapphire Ring", a gem, or what comes in piles, as currency, runes and uncut gems, of which you get the price of today.'
      },
      mechanic: { type: 'string', enum: MECHANIC_NAMES, description: 'What a tablet adds.' },
      unique: { type: 'string', description: 'The exact name of a unique.' },
      lines: {
        type: 'array',
        description:
          'The lines the item must have, all of them. Few and important ones find more: two to four.',
        items: object(
          {
            line: {
              type: 'string',
              description:
                'The line as the game writes it, in English or Portuguese, with # for the number: "+# to maximum Life", "+#% to Fire Resistance". Sums of the site work too: "+#% total Elemental Resistance".'
            },
            min: {
              type: 'number',
              description:
                'The least value, for every line that matters: without it any value comes.'
            },
            max: { type: 'number', description: 'The most value. Seldom needed.' }
          },
          ['line']
        )
      },
      without: {
        type: 'array',
        items: { type: 'string' },
        description: 'Lines the player does not want.'
      },
      max_level: integer(
        'The highest level the item may ask for. Leave out: the app fills in the level and attributes it knows of the player. Give it only when the player says another, or wants a piece for a later level.'
      ),
      max_strength: integer('The same, of Strength.'),
      max_dexterity: integer('The same, of Dexterity.'),
      max_intelligence: integer('The same, of Intelligence.'),
      min_armour: integer('Armour of the piece itself.'),
      min_evasion: integer('Evasion of the piece itself.'),
      min_energy_shield: integer('Energy Shield of the piece itself.'),
      min_block: integer('Block chance of the piece itself.'),
      min_spirit: integer('Spirit of the piece itself.'),
      min_damage_per_second: integer('Damage per second of the weapon itself.'),
      min_physical_damage_per_second: integer('The physical part of it.'),
      min_rune_sockets: integer('Rune sockets, or those of a gem.'),
      tier: integer('Of a waystone.'),
      min_gem_level: integer('Of a gem.'),
      min_quality: integer('Quality.'),
      min_uses: integer('Maps a tablet still changes.'),
      min_pack_size: integer(
        'Pack Size of a waystone, in percent. A waystone shows this and the five below above its lines: never ask for them in "lines".'
      ),
      min_item_rarity: integer('Item Rarity of a waystone, in percent.'),
      min_monster_rarity: integer('Monster Rarity of a waystone, in percent.'),
      min_monster_effectiveness: integer('Monster Effectiveness of a waystone, in percent.'),
      min_waystone_drop_chance: integer('Waystone Drop Chance of a waystone, in percent.'),
      min_revives: integer('Revives a waystone gives.'),
      max_price: {
        type: 'number',
        description: 'The most the player accepts to pay. Always give it when they said it.'
      },
      currency: {
        type: 'string',
        description:
          'Of max_price, by the short name of the site: exalted (the default), divine, chaos.'
      },
      instant_only: {
        type: 'boolean',
        description:
          'Only what is bought at once, without waiting for who sells. True unless the player wants others too.'
      },
      corrupted_too: {
        type: 'boolean',
        description:
          'True only when the player accepts a corrupted item, which can no longer be changed.'
      },
      item_to_sell: {
        type: 'string',
        description:
          'Only when the player asks what to sell an item for: its whole text in English, as the game copies it. The app compares it by itself and gives what others ask, how much to trust it and why. Leave the other fields out, but for look_closer.'
      },
      look_closer: {
        type: 'boolean',
        description:
          'Only with item_to_sell, once, after an answer that says so: one more search for the ones as good or better, or wider when nothing came.'
      },
      for_place: {
        type: 'string',
        enum: SHOP_PLACES,
        description:
          'Only for a piece of the shopping list that is in a set: the place it is for. The app keeps the ten cheapest for choose_set and tells you only how many came, so give each line a min.'
      },
      open_search: {
        type: 'boolean',
        description:
          'True only when the player asks for a search to look through instead of one item: gives its link and asks the site nothing.'
      }
    })
  },
  {
    name: 'link_to_item',
    description:
      'Makes the link that opens on the trade site only the chosen item, and checks it there when that takes no waiting. After a search with max_price it first looks once for the cheapest as good in all you asked for, and links to that one. The app shows it to the player as a button. Says so when the item was already sold, when others would open with it, or when it was not checked.',
    inputSchema: object(
      {
        reference: {
          type: 'string',
          description: 'The reference that find_items_for_sale gave the item, as "item-3".'
        },
        this_one: {
          type: 'boolean',
          description: 'True only when the player wants this one though a cheaper was given.'
        }
      },
      ['reference']
    )
  }
]
