import type { TradeAd } from './trade-ad'

const RULE = '--------'
const OWN: readonly string[] = ['implicit', 'rune', 'enchant']

/** The item as the game copies it, for the engine to read. Never who sells it. */
export function adText(ad: TradeAd): string {
  const { requires, lines } = ad
  const asks = [
    ...(requires.level === undefined ? [] : [`Level ${requires.level}`]),
    ...(['str', 'dex', 'int'] as const).flatMap((one) =>
      requires[one] === undefined
        ? []
        : [`${requires[one]} ${one[0]!.toUpperCase()}${one.slice(1)}`]
    )
  ]
  const of = (kind: string): readonly string[] =>
    lines.flatMap((line) =>
      line.kind === kind ? line.text.split('\n').map((one) => `${one} (${kind})`) : []
    )
  const parts = [
    [
      `Rarity: ${ad.rarity[0]!.toUpperCase()}${ad.rarity.slice(1)}`,
      ...(ad.name === null || ad.name === ad.base ? [] : [ad.name]),
      ad.base
    ],
    ad.shows,
    asks.length > 0 ? [`Requires: ${asks.join(', ')}`] : [],
    ad.runeSockets > 0 ? [`Sockets: ${Array(ad.runeSockets).fill('S').join(' ')}`] : [],
    ad.itemLevel === null ? [] : [`Item Level: ${ad.itemLevel}`],
    ...OWN.map(of),
    lines
      .filter(({ kind }) => !OWN.includes(kind))
      .flatMap(({ text, kind }) =>
        text.split('\n').map((one) => (kind === 'explicit' ? one : `${one} (${kind})`))
      ),
    ad.corrupted ? ['Corrupted'] : []
  ]
  return parts
    .filter((part) => part.length > 0)
    .map((part) => part.join('\n'))
    .join(`\n${RULE}\n`)
}
