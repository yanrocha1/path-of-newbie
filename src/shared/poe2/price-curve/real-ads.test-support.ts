import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CurvePoint } from './curve'
import { kindOfSiteName, pointOf, type KeptAd } from './kept-ads'

const FILE = 'docs/path-of-newbie/dados/anuncios/2026-12-29.json'
type RealAd = {
  readonly visto: number
  readonly tp: string
  readonly base: string
  readonly ex: number
  readonly preco: number
  readonly moeda: string
  readonly pr: Readonly<Record<string, string>>
  readonly mods: readonly (readonly [string, string])[]
  readonly enc: number
  readonly cor: boolean
  readonly horas_no_ar_quando_vi: number
}
const MS = 1000
const HOUR = 60 * 60 * MS
const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10)

/** The real ads of the study, as the app would have kept them. `isAt20`: also those with more quality, as if
 *  they had 20. */
export function realAds(isAt20 = false): readonly KeptAd[] {
  const ads: readonly RealAd[] = JSON.parse(readFileSync(join(process.cwd(), FILE), 'utf8'))
  const divineOf = new Map(
    ads
      .filter(({ moeda }) => moeda === 'divine')
      .map(({ visto, ex, preco }) => [dayOf(visto * MS), ex / preco] as const)
  )
  return ads.flatMap((ad): readonly KeptAd[] => {
    const at = ad.visto * MS
    const kind = kindOfSiteName(ad.tp)
    const divine = divineOf.get(dayOf(at))
    if (!kind || !divine) {
      return []
    }
    const shown = (name: string): number => Number.parseFloat(ad.pr[name] ?? '') || 0
    const quality = Math.abs(shown('Quality'))
    const fair = (100 + (isAt20 ? 20 : Math.max(20, quality))) / (100 + quality)
    const perSecond = shown('Attacks per Second')
    const damage = (name: string, by = 1): number =>
      [...(ad.pr[name] ?? '').matchAll(/(\d+)-(\d+)/g)].reduce(
        (sum, [, least, most]) => sum + ((Number(least) + Number(most)) / 2) * perSecond * by,
        0
      )
    const pdps = damage('Physical Damage', fair)
    const others = ['Elemental', 'Fire', 'Cold', 'Lightning', 'Chaos'].map((one) =>
      damage(`${one} Damage`)
    )
    return [
      {
        at,
        posted: at - ad.horas_no_ar_quando_vi * HOUR,
        amount: ad.preco,
        currency: ad.moeda,
        rate: ad.ex / ad.preco,
        divine,
        kind,
        base: ad.base,
        itemLevel: null,
        lines: ad.mods,
        ar: shown('Armour') * fair,
        ev: shown('Evasion Rating') * fair,
        es: shown('Energy Shield') * fair,
        pdps,
        dps: others.reduce((sum, one) => sum + one, pdps),
        sockets: ad.enc,
        corrupted: ad.cor
      }
    ]
  })
}

export const realPoints = (ads: readonly KeptAd[] = realAds()): readonly CurvePoint[] =>
  ads.flatMap((ad) => pointOf(ad) ?? [])
