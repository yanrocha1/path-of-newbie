import { numbersText } from '../../../../shared/poe2/build-tools'
import { TABLE_NUMBERS, type PathNumbers, type TableValues } from '../../../../shared/poe2/paths'
// oxlint-disable-next-line no-restricted-imports -- the same window, for another proof page.
import { scene } from '../chat/ChatPanel.fixture'
import type { Poe2Language } from '../preferences/saved-preferences'

// What the AI calculated, in the conversation. Every build, item and number here is invented.

const FIRE: TableValues = {
  ...(Object.fromEntries(TABLE_NUMBERS.map((id) => [id, 0])) as TableValues),
  total_dps: 9983,
  main_skill_dps: 9983,
  life: 1815,
  energy_shield: 420,
  effective_life: 5049,
  mana: 667,
  spirit_left: 3,
  max_physical_hit: 2941,
  max_fire_hit: 9144,
  max_cold_hit: 7315,
  max_lightning_hit: 7315,
  max_chaos_hit: null,
  fire_resistance: 75,
  cold_resistance: 41,
  lightning_resistance: 60,
  chaos_resistance: -20,
  strength: 32,
  dexterity: 35,
  intelligence: 159
}
const path = (
  name: string,
  some: Partial<TableValues>,
  more: Partial<PathNumbers> = {}
): PathNumbers => ({
  of: 'build',
  name,
  draft: '',
  level: 42,
  penalty: 60,
  skill: 'Fireball',
  damageFrom: 'player',
  totalFrom: 'player',
  chaosImmune: false,
  notCounted: [],
  values: { ...FIRE, ...some },
  ...more
})

const WORDS = {
  pt: {
    build: 'Bruxa de Fogo',
    ask: 'O que muda se eu trocar o anel por este?',
    ring: 'Anel novo',
    ringSaid:
      'O anel dá mais vida e resistência a dano de frio, mas tira um pouco de dano e de resistência a dano elétrico. São números da build, com a penalidade de 60%.',
    askMany: 'E qual destes caminhos fica melhor?',
    many: ['Mais dano', 'Mais defesa', 'Os dois um pouco'],
    manySaid: 'Os dois um pouco: ganha dano e resistência a dano de frio sem perder vida.',
    askShield: 'E se eu for de Chaos Inoculation?',
    shield: 'Caminho de escudo',
    shieldSaid: 'A vida cai para 1, mas o escudo segura golpes maiores. O dano quase não muda.',
    askGuidance: 'Que pontos eu pego na primeira ascensão?',
    guidanceSaid:
      'Na sua build, a primeira ascensão é:\n\n1. **Mana**, que abre o caminho.\n2. **Pyromantic Pact**, que é o ponto que a build quer primeiro.\n\nSão os mesmos números que aparecem na aba Árvore. Os dois da segunda ascensão vêm depois.'
  },
  en: {
    build: 'Fire Witch',
    ask: 'What changes if I use this ring instead?',
    ring: 'New ring',
    ringSaid:
      'The ring gives more life and cold, but takes a little damage and lightning. These are the numbers of the build, with the 60% penalty.',
    askMany: 'And which of these ways is better?',
    many: ['More damage', 'More defence', 'A bit of both'],
    manySaid: 'A bit of both: more damage and cold without losing life.',
    askShield: 'What if I go Chaos Inoculation?',
    shield: 'The shield way',
    shieldSaid: 'Life falls to 1, but the shield takes bigger hits. Damage is nearly the same.',
    askGuidance: 'Which points do I take in the first ascension?',
    guidanceSaid:
      'In your build, the first ascension is:\n\n1. **Mana**, which opens the way.\n2. **Pyromantic Pact**, the point the build wants first.\n\nThey are the same numbers the Tree tab shows. The two of the second ascension come after.'
  }
} as const

const page = (what: 'one' | 'many' | 'shield' | 'guidance', language: Poe2Language) => {
  const words = WORDS[language]
  const now = path(words.build, {})
  const option = (
    at: number,
    name: string,
    some: Partial<TableValues>,
    more: Partial<PathNumbers> = {}
  ) => path(name, some, { ...more, draft: `draft-${at}` })
  const said = {
    one: [
      ['person', words.ask],
      [
        'tool',
        numbersText({
          now,
          options: [
            option(1, words.ring, {
              total_dps: 9710,
              main_skill_dps: 9710,
              life: 1893,
              effective_life: 5266,
              max_cold_hit: 8120,
              cold_resistance: 63,
              lightning_resistance: 52
            })
          ]
        })
      ],
      ['ai', words.ringSaid]
    ],
    many: [
      ['person', words.askMany],
      [
        'tool',
        numbersText({
          now,
          options: [
            option(1, words.many[0], {
              total_dps: 12_840,
              main_skill_dps: 12_840,
              life: 1702,
              effective_life: 4711
            }),
            option(2, words.many[1], {
              total_dps: 9120,
              main_skill_dps: 9120,
              life: 2044,
              effective_life: 6103,
              cold_resistance: 75
            }),
            option(3, words.many[2], {
              total_dps: 10_905,
              main_skill_dps: 10_905,
              effective_life: 5388,
              cold_resistance: 66
            })
          ]
        })
      ],
      ['ai', words.manySaid]
    ],
    // Calculated only to answer better: no table.
    guidance: [
      ['person', words.askGuidance],
      ['tool', numbersText({ now, options: [option(1, words.build, { life: 1893 })] }, false)],
      ['ai', words.guidanceSaid]
    ],
    shield: [
      ['person', words.askShield],
      [
        'tool',
        numbersText({
          now,
          options: [
            option(
              1,
              words.shield,
              {
                total_dps: 9921,
                main_skill_dps: 9921,
                life: 1,
                energy_shield: 4630,
                effective_life: 7310,
                chaos_resistance: 100,
                intelligence: 214
              },
              { chaosImmune: true }
            )
          ]
        })
      ],
      ['ai', words.shieldSaid]
    ]
  } as const
  return scene({ language, talk: said[what] })
}

export const one = page('one', 'pt')
export const oneEnglish = page('one', 'en')
export const many = page('many', 'pt')
export const manyEnglish = page('many', 'en')
export const shield = page('shield', 'pt')
export const guidance = page('guidance', 'pt')
export const guidanceEnglish = page('guidance', 'en')
