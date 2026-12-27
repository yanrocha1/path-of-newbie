// Prova no site de verdade, uma vez, o que o app só sabe de memória (src/shared/poe2/trade-tools/unsure-asks.ts).
// Quem roda é uma pessoa: node_modules/.bin/bun config/scripts/poe2/conferir-trade.ts
// São até oito buscas e cinco leituras, com pausas de 15 segundos. Sem conta e sem cookie. Para na primeira
// recusa e não repete nada. Mostra só números: nenhum nome de quem vende.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createTradeSite, type Answer } from '../../../src/main/poe2/trade-value/trade-site'
import {
  CURRENT_TRADE_LEAGUE,
  onlyHeader,
  readTradeStats,
  type TradeQuery
} from '../../../src/shared/poe2/trade'
import {
  asGoodAs,
  exchangeLink,
  readStatTexts,
  sayUnsure,
  wantedSearch,
  type TradeAd,
  type WantedItem
} from '../../../src/shared/poe2/trade-tools'

const PAUSE_MS = 15_000
const SITE = 'https://www.pathofexile.com'
const pretend = process.env.POE2_PRETEND_TRADE_SITE
if (pretend !== undefined && !/^http:\/\/127\.0\.0\.1:\d+$/.test(pretend)) {
  throw new Error('O site de mentira tem de ser deste PC.')
}
const pause = (): Promise<unknown> => delay(pretend ? 1 : PAUSE_MS)

const ROOT = join(import.meta.dirname, '../../..')
const file = readFileSync(
  join(ROOT, 'resources/pob-engine/pob/src/Data/TradeSiteStats.lua'),
  'utf8'
)
const known = {
  stats: readTradeStats(file),
  texts: readStatTexts(file),
  uniques: new Map(),
  inExalted: () => null
}
const ANY = { lines: [], unwanted: [], numbers: {}, currency: 'exalted' } as const
const line = (said: string) => [{ line: said }]

/** The most accepted, so that these begin by what costs closest to it, as the app does. */
const MOST = { maxPrice: 20 } as const

/** Seven searches; the eighth looks for one as good as an item read here, for less. `reads`: also one
 *  reading, of a kind of ad the app never saw. */
const TRIES: readonly {
  readonly name: string
  readonly wanted: Partial<WantedItem>
  readonly reads?: true
}[] = [
  {
    name: 'Waystone de até 20 Exalted, com Pack Size de 10% ou mais e sem uma linha',
    wanted: {
      piece: 'waystone',
      numbers: { min_pack_size: 10 },
      unwanted: line('Map has #% increased number of Rare Monsters'),
      ...MOST
    },
    reads: true
  },
  {
    name: 'Tábua de Delirium com 5 usos ou mais',
    wanted: { piece: 'tablet', mechanic: 'delirium', numbers: { min_uses: 5 }, ...MOST },
    reads: true
  },
  {
    name: 'Gema Spark nível 18 com 3 encaixes',
    wanted: { base: 'Spark', numbers: { min_gem_level: 18, min_rune_sockets: 3 }, ...MOST },
    reads: true
  },
  {
    name: 'Relíquia pela linha',
    wanted: { piece: 'relic', lines: line('#% increased maximum Honour'), ...MOST },
    reads: true
  },
  { name: 'Diário da Expedição', wanted: { piece: 'logbook', isOpen: true } },
  { name: 'Patuá, entre os frascos', wanted: { piece: 'charm', isOpen: true } },
  {
    name: 'Joia Atemporal pela linha com escolha',
    wanted: {
      base: 'Timeless Jewel',
      lines: line('Glorifying the defilement of # souls in tribute to Kurgal')
    }
  }
]

/** Whether to go on: after a refusal, or when nobody answered, the site is left alone. */
function goesOn(answer: Answer<unknown>): boolean {
  if (answer.is === 'ok' || (answer.is === 'failed' && answer.badSearch)) {
    // "5:10:60" and "2:10:0": how many were asked, and in how many the site makes one wait.
    const [limits, states] = ['x-rate-limit-ip', 'x-rate-limit-ip-state'].map((name) =>
      (answer.headers?.get(name) ?? '').split(',').map((one) => Number(one.split(':')[0]))
    )
    const isNear = limits!.some((limit, at) => limit > 0 && limit - (states![at] ?? 0) <= 1)
    if (isNear) {
      console.log('Perto do limite do site: paro aqui. Espere meia hora antes de rodar de novo.')
    }
    return !isNear
  }
  console.log(`O site respondeu "${answer.is}": paro aqui. Não rode de novo hoje.`)
  return false
}

const site = createTradeSite(pretend ?? SITE)
type Read = { readonly name: string; readonly search: TradeQuery; readonly ad: TradeAd }

/** Null when the site is to be left alone. */
async function tryAll(): Promise<readonly Read[] | null> {
  const read: Read[] = []
  for (const [at, { name, wanted, reads }] of TRIES.entries()) {
    const search = wantedSearch(
      { ...ANY, instantOnly: false, corruptedToo: true, ...wanted },
      known
    )
    if (!('query' in search)) {
      throw new Error(`${name}: ${JSON.stringify(search)}`)
    }
    if (at > 0) {
      await pause()
    }
    const found = await site.search(
      search.query,
      CURRENT_TRADE_LEAGUE,
      wanted.maxPrice === undefined ? 'asc' : 'desc'
    )
    const said =
      found.is === 'ok'
        ? found.value.total > 0
          ? `ACEITO, ${found.value.total} à venda`
          : 'SEM RESULTADO: não prova nada, confira no navegador'
        : 'RECUSADO'
    console.log(
      `${at + 1}. ${name}: ${said}\n   prova: ${sayUnsure(search.unsure) || 'só o que já foi visto funcionar'}`
    )
    if (!goesOn(found)) {
      return null
    }
    if (reads && found.is === 'ok' && found.value.items.length > 0) {
      await pause()
      const ads = await site.ads({ ...found.value, items: found.value.items.slice(0, 1) })
      const [ad] = ads.is === 'ok' ? ads.value : []
      console.log(
        ad
          ? `   anúncio lido: ${ad.base}, ${ad.amount} ${ad.currency}; ${ad.shows.length} dados; ${ad.lines.length} linhas; ${ad.lines.filter(({ stat }) => stat !== null).length} com número do site`
          : '   anúncio NÃO lido'
      )
      if (ad) {
        if (ad.base.startsWith('Waystone')) {
          // Diz se o app lê o cabeçalho da waystone como o site o escreve.
          const header = Object.keys(onlyHeader(ad.totals)).join(', ')
          console.log(`   cabeçalho: ${ad.shows.join('; ')}\n   entendido: ${header || 'nada'}`)
        }
        read.push({ name, search: search.query, ad })
      }
      if (!goesOn(ads)) {
        return null
      }
    }
  }
  return read
}

/** The eighth search: as before a link, one as good as an item near the most accepted. */
async function tryCheaper(read: readonly Read[]): Promise<void> {
  for (const { name, search, ad } of read) {
    const good = asGoodAs(search, ad, known.texts)
    if ('unread' in good) {
      console.log(`   não dá para comparar "${name}": ${good.unread.join(', ')}`)
      continue
    }
    await pause()
    const found = await site.search(good.query, CURRENT_TRADE_LEAGUE)
    console.log(
      `8. Igual ou melhor que "${name}" de ${ad.amount} ${ad.currency}: ${
        found.is === 'ok' ? `${found.value.total} à venda` : 'RECUSADO'
      }`
    )
    if (goesOn(found) && found.is === 'ok' && found.value.items.length > 0) {
      await pause()
      const ads = await site.ads({ ...found.value, items: found.value.items.slice(0, 1) })
      const [low] = ads.is === 'ok' ? ads.value : []
      console.log(
        low ? `   a partir de ${low.amount} ${low.currency}` : '   o mais barato NÃO foi lido'
      )
    }
    return
  }
  console.log('8. Igual ou melhor por menos: não feita, nenhum anúncio serviu para comparar.')
}

const read = await tryAll()
if (read) {
  await tryCheaper(read)
}
console.log(
  `Abra no navegador e veja se é a troca de moedas: ${exchangeLink(CURRENT_TRADE_LEAGUE)}`
)
