import { limitHeaders } from '../pretend-trade-site.test-support'
import {
  NotKnown,
  record,
  type PieceLine,
  type PretendAd,
  type Raw
} from './pretend-piece.test-support'
import { searchMarket } from './pretend-search.test-support'

const MOST_READ = 10
const PAGE = 100

const SHOWN: Readonly<Record<string, string>> = {
  ar: 'Armour',
  ev: 'Evasion Rating',
  es: 'Energy Shield',
  spirit: 'Spirit',
  aps: 'Attacks per Second',
  map_packsize: 'Pack Size',
  map_iir: 'Item Rarity',
  map_rare_monsters: 'Monster Rarity',
  map_bonus: 'Waystone Drop Chance'
}
const FIELDS = ['explicit', 'fractured', 'crafted', 'desecrated', 'implicit', 'enchant', 'rune']
const DEFENCES = ['ar', 'ev', 'es', 'dps', 'pdps', 'edps']

/** One ad as the site writes it. */
function written({ piece, ...ad }: PretendAd, id: string): object {
  // Relics are the only ones with lines of the kind "sanctum", and they come among the explicit.
  const kindOf = ({ stat }: PieceLine): string => {
    const [kind] = stat.split('.')
    return kind === 'sanctum' ? 'explicit' : kind
  }
  const kinds = FIELDS.map(
    (kind) => [kind, piece.lines.filter((line) => kindOf(line) === kind)] as const
  ).filter(([, lines]) => lines.length > 0)
  const isMap = (name: string): boolean => name.startsWith('map_')
  return {
    id,
    listing: {
      method: 'psapi',
      indexed: new Date(ad.listedAt).toISOString(),
      ...(ad.instant ? { fee: 900, hideout_token: 'pretend' } : { whisper: '@Pretend hi' }),
      account: { name: ad.seller },
      price: { type: '~b/o', amount: ad.amount, currency: ad.currency }
    },
    item: {
      rarity: piece.rarity,
      name: piece.name ?? (piece.rarity === 'Rare' ? 'Pretend Whisper' : ''),
      typeLine: piece.base,
      baseType: piece.base,
      ilvl: piece.itemLevel,
      identified: true,
      ...(piece.corrupted && { corrupted: true }),
      ...(piece.sanctified && { sanctified: true }),
      ...(piece.sockets > 0 && {
        sockets: Array.from({ length: piece.sockets }, () => ({ group: 0, type: 'rune' }))
      }),
      properties: [
        ...(piece.quality > 0 ? [{ name: '[Quality]', values: [[`+${piece.quality}%`, 1]] }] : []),
        ...Object.entries(piece.numbers).flatMap(([name, value]) =>
          SHOWN[name]
            ? [{ name: SHOWN[name], values: [[isMap(name) ? `+${value}%` : `${value}`, 1]] }]
            : []
        )
      ],
      ...(piece.level > 0 && {
        requirements: [{ name: 'Level', values: [[`${piece.level}`, 0]] }]
      }),
      ...Object.fromEntries(
        kinds.map(([kind, lines]) => [`${kind}Mods`, lines.map(({ text }) => text)])
      ),
      extended: {
        ...Object.fromEntries(
          DEFENCES.flatMap((name) => (piece.numbers[name] ? [[name, piece.numbers[name]]] : []))
        ),
        hashes: Object.fromEntries(
          kinds.map(([kind, lines]) => [kind, lines.map(({ stat }, at) => [stat, [at]])])
        )
      }
    }
  }
}

const reply = (status: number, body: object, headers: Record<string, string>): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers }
  })

/** A trade site without a socket: it reads each search as the real one does, and answers with these ads
 *  alone. Nothing leaves the test. */
export function openMarket(ads: readonly PretendAd[], now: () => number) {
  const kept = new Map<string, readonly PretendAd[]>()
  const queries: Raw[] = []
  const notKnown: string[] = []
  let reads = 0
  const idOf = (search: string, at: number): string => `${search}-${String(at).padStart(4, '0')}`

  function search(body: string): Response {
    const { query, sort } = record(JSON.parse(body))
    queries.push(record(query))
    const headers = limitHeaders('search', '1:10:0,1:60:0,1:300:0')
    try {
      const order = record(sort).price === 'desc' ? 'desc' : 'asc'
      const { found, total } = searchMarket(ads, query, order, now())
      const id = `Pretend${queries.length}`
      kept.set(id, found)
      const result = found.slice(0, PAGE).map((_, at) => idOf(id, at))
      return reply(200, { id, complexity: 5, total, result }, headers)
    } catch (error) {
      if (!(error instanceof NotKnown)) {
        throw error
      }
      notKnown.push(error.message)
      return reply(400, { error: { code: 2, message: 'Invalid query' } }, headers)
    }
  }

  function read(path: string): Response {
    reads += 1
    const ids = path.slice(path.lastIndexOf('/') + 1).split(',')
    const headers = limitHeaders('fetch', '1:4:0', '12:4:60')
    if (ids.length > MOST_READ) {
      return reply(400, { error: { code: 2, message: 'Too many' } }, headers)
    }
    const result = ids.map((id) => {
      const [from, at] = id.split('-')
      const ad = kept.get(from)?.[Number(at)]
      return ad ? written(ad, id) : null
    })
    return reply(200, { result }, headers)
  }

  const fetchFn: typeof fetch = async (address, init) => {
    const { pathname } = new URL(String(address))
    if (pathname.startsWith('/api/trade2/search/poe2/') && init?.method === 'POST') {
      return search(String(init.body))
    }
    if (pathname.startsWith('/api/trade2/fetch/')) {
      return read(pathname)
    }
    return reply(404, {}, {})
  }
  return { fetchFn, queries, notKnown, reads: () => reads }
}
