import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { saleAdvice, saleOf } from '../../../shared/poe2/copied-item'
import {
  inEnglish,
  inPortuguese,
  item
} from '../../../shared/poe2/copied-item/game-text.test-support'
import { readTradeStats, searchOfItem, type CopiedWorth } from '../../../shared/poe2/trade'
import { itemInEnglish } from '../item-language'
import { ad, found, openPretendSite, read } from './pretend-trade-site.test-support'
import { NO_LIMITS } from './trade-limits'
import { createTradeSite } from './trade-site'
import { createTradeValueDesk } from './trade-value-desk'

const STATS = readTradeStats(
  readFileSync(
    join(import.meta.dirname, '../../../../resources/pob-engine/pob/src/Data/TradeSiteStats.lua'),
    'utf8'
  )
)
const known = { stats: async () => STATS, uniques: async () => new Map() }
const ENGLISH = item(
  inEnglish('Waystones', 'Rare', 'Pretend Route', 'Waystone (Tier 15)'),
  [
    'Waystone Tier: 15',
    'Revives Available: 1 (augmented)',
    'Item Rarity: +31% (augmented)',
    'Pack Size: +42% (augmented)',
    'Monster Rarity: +53% (augmented)',
    'Monster Effectiveness: +24% (augmented)',
    'Waystone Drop Chance: +110% (augmented)'
  ],
  ['Monster Level: 79', 'Item Level: 80'],
  ['Monsters deal 28% of Damage as Extra Cold', 'Players are Cursed with Enfeeble'],
  ['Can be used in a Map Device, allowing you to enter a Map.']
)
const portuguese = (
  pack = 'Tamanho de Grupos de Monstros',
  drop = 'Chance de obtenção de Pedra-guia'
): string =>
  item(
    inPortuguese('Pedras-guia', 'Raro', 'Rota Inventada', 'Pedra-guia (Nível 15)'),
    [
      'Nível da Pedra-guia: 15',
      'Renascimentos Disponíveis: 1 (augmented)',
      'Raridade de Itens: +31% (augmented)',
      `${pack}: +42% (augmented)`,
      'Raridade de Monstros: +53% (augmented)',
      'Efetividade dos Monstros: +24% (augmented)',
      `${drop}: +110% (augmented)`
    ],
    ['Nível dos Monstros: 79', 'Nível do Item: 80'],
    [
      'Monstros causam 28% do dano como dano de frio adicional',
      'Jogadores são amaldiçoados com Enfraquecimento'
    ],
    ['Pode ser usada em um Dispositivo de Mapas, permitindo que você entre em um mapa.']
  )
const UNKNOWN = portuguese('Rótulo Inventado')
const ODD = 'Dança inventada aumentada em 12%'
const SPOKEN = 'Jogadores são amaldiçoados com Enfraquecimento'

let site: Awaited<ReturnType<typeof openPretendSite>>
beforeEach(async () => {
  site = await openPretendSite()
})
afterEach(() => site.close())

it('makes the same search of a waystone copied in Portuguese and in English', async () => {
  const search = await searchOfItem(ENGLISH, known)
  expect(search?.blind).toBe(false)
  expect(search?.query.filters.map_filters?.filters).toEqual({
    map_rare_monsters: { min: 50 },
    map_packsize: { min: 40 },
    map_iir: { min: 29 }
  })
  for (const text of [portuguese(), portuguese(undefined, 'Chance de Queda de Pedra-guia')]) {
    const { text: english, missed } = await itemInEnglish(text)
    expect(missed).toEqual([])
    expect(await searchOfItem(english, known)).toEqual(search)
  }
})

const RING = item(
  inPortuguese('Anéis', 'Raro', 'Laço Inventado', 'Anel de Safira'),
  ['Nível do Item: 80'],
  ['+30 de vida máxima', ODD]
)

it.each([
  ['the label of a waystone', UNKNOWN, 'Rótulo Inventado: +42% (augmented)'],
  ['the line of a waystone', portuguese().replace(SPOKEN, ODD), ODD],
  ['the line of a ring', RING, ODD]
])(
  'tells %s it does not know, and never says it is not worth the time',
  async (_what, said, odd) => {
    const { text, missed } = await itemInEnglish(said)
    expect(missed).toEqual([odd])
    // Tens of others for next to nothing: of one that was read whole, it is not worth the time.
    site.replies.search = found(4, 5000)
    site.replies.fetch = read(...[0.1, 0.1, 0.2, 0.2].map((amount) => ad(amount, 'exalted')))
    const worthOf = async (copied: string): Promise<CopiedWorth | undefined> => {
      const desk = createTradeValueDesk({
        ...known,
        site: createTradeSite(site.address),
        league: 'Pretend League',
        inExalted: () => 1,
        hasOldRates: () => false,
        remember: async () => NO_LIMITS,
        save: async () => {},
        now: () => Date.parse('2030-01-01T12:00:00Z'),
        wait: async () => {}
      })
      const told: CopiedWorth[] = []
      await desk.of(copied, new AbortController().signal, (worth) => told.push(worth), missed)
      return told.at(-1)
    }
    const unread = await worthOf(text)
    const isRing = text.startsWith('Item Class: Rings')
    expect(unread).toMatchObject(
      isRing
        ? { is: 'unsure', lacks: [{ is: 'line', text: odd }] }
        : { is: 'range', trust: 'low', why: 'unknown-mod', atLeast: true }
    )
    // Without the list too: what is left in Portuguese has no name on the site.
    expect((await searchOfItem(text, known))?.isUnread).toBe(true)
    expect(saleOf({ worth: unread! })).toBe(isRing ? 'unknown' : 'may-sell')
    expect(unread?.is === 'range' && saleAdvice(unread)).toEqual(!isRing && { is: 'above' })
  }
)
