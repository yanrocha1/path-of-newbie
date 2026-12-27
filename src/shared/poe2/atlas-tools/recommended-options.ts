import type { AtlasPackageTree, AtlasText } from '../atlas/atlas-types'
import { worthOfPile, type Prices } from '../prices'
import type { GearAttribute } from './gear-attribute'
import { RECOMMENDED_CHOICES, type RecommendedChoice as Choice } from './recommended-order'

// Which option the app recommends in a choice point, and why, with what it already knows of the person.

export type AppLanguage = 'pt' | 'en'
type SaidIn = Record<AppLanguage, string>

export type AboutPlayer = {
  readonly prices: Prices
  readonly now: number
  readonly attribute: GearAttribute | null
}
export const NOTHING_KNOWN: AboutPlayer = { prices: { is: 'off' }, now: 0, attribute: null }

export type PickedOption = { readonly option?: string; readonly reason: AtlasText }

const lowered = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)

function whyOf({ why, strong }: Choice): SaidIn {
  return strong
    ? {
        pt: `${why.pt} Já limpa mapas sem morrer? Pegue a ${strong.pick}: ${lowered(strong.why.pt)}`,
        en: `${why.en} Already clearing maps without dying? Take ${strong.pick}: ${lowered(strong.why.en)}`
      }
    : why
}

/** Said when the prices did not decide: the file's own reason speaks of value, and nobody checked it. */
const NO_PRICE: SaidIn = {
  pt: 'O app não tem preços de agora para comparar. Esta é a sugestão de quem já joga.',
  en: 'The app has no prices of now to compare. This is what an experienced player suggests.'
}
/** With the day: the route is kept, and the prices change. */
const byDay = (day: string): SaidIn => {
  const [year, month, date] = day.split('-')
  return {
    pt: `Pelos preços de ${date}/${month}/${year}, é a que vale mais.`,
    en: `By the prices of ${day}, it is worth the most.`
  }
}
const PT_DAY = /^Pelos preços de (\d\d)\/(\d\d)\/(\d{4}), é a que vale mais\.$/
const EN_DAY = /^By the prices of (\d{4}-\d\d-\d\d), it is worth the most\.$/

const TAKEN: SaidIn = {
  pt: 'Combina com os pontos que você já tem.',
  en: 'Goes well with the points you already have.'
}

/** What the versions up to 0.9.0 wrote, which a kept route still has. */
const BEFORE: readonly SaidIn[] = [
  { pt: 'No jogo, escolha tamanho do grupo.', en: 'In the game, choose pack size.' },
  { pt: 'No jogo, escolha raridade.', en: 'In the game, choose rarity.' }
]
export const REASONS: readonly SaidIn[] = [
  ...BEFORE,
  NO_PRICE,
  TAKEN,
  ...Object.values(RECOMMENDED_CHOICES).map(whyOf)
]

/** A reason of the prices, in this language; null when it is not one. */
export function priceReasonIn(language: AppLanguage, text: string): string | null {
  const [, date, month, year] = PT_DAY.exec(text) ?? []
  const day = year ? `${year}-${month}-${date}` : EN_DAY.exec(text)?.[1]
  return day ? byDay(day)[language] : null
}

/** The place, from 1, of the one worth more than all others. Null when any of them has no price. */
function dearest(of: NonNullable<Choice['byPrice']>['of'], about: AboutPlayer): number | null {
  const worth = of.map((names) => {
    const each = names?.map((name) => worthOfPile(about.prices, name, about.now))
    return each && (each.includes(null) ? Number.NaN : mean(each.map(Number)))
  })
  const compared = worth.filter((one) => one !== undefined)
  const best = Math.max(...compared)
  const isAlone = compared.filter((one) => one === best).length === 1
  return isAlone ? worth.indexOf(best) + 1 : null
}
const mean = (all: readonly number[]): number =>
  all.reduce((total, one) => total + one, 0) / all.length

function onlyTaken(of: readonly (readonly string[])[], has: ReadonlySet<string>): number | null {
  const taken = of.flatMap((names, at) => (names.some((name) => has.has(name)) ? [at + 1] : []))
  return taken.length === 1 ? taken[0]! : null
}

/** For each choice point of the main tree. `english`: that tree in the language of the list. */
export function optionPicker(
  english: AtlasPackageTree,
  language: AppLanguage,
  placed: readonly number[],
  about: AboutPlayer = NOTHING_KNOWN
): (point: number) => PickedOption | undefined {
  const has = new Set(placed.flatMap((id) => english.nodes[String(id)]?.name.text ?? []))
  const picked = (choice: Choice): readonly [number | null, SaidIn] => {
    const { pick, byPrice, byAttribute, byTaken, anyIsFine } = choice
    const why = whyOf(choice)
    if (anyIsFine) {
      return [null, why]
    }
    if (byAttribute) {
      return [about.attribute && byAttribute[about.attribute], why]
    }
    if (byPrice) {
      const best = dearest(byPrice.of, about)
      return best === null ? [pick, NO_PRICE] : [best, byDay(dayOf(about.prices))]
    }
    const taken = byTaken ? onlyTaken(byTaken.of, has) : null
    return [taken ?? pick, taken === null || taken === pick ? why : TAKEN]
  }
  return (point) => {
    const node = english.nodes[String(point)]
    const choice = Object.hasOwn(RECOMMENDED_CHOICES, point) ? RECOMMENDED_CHOICES[point] : null
    // Another point under the same number is of another version of the game.
    if (!choice || node?.name.text !== choice.name) {
      return undefined
    }
    const [number, why] = picked(choice)
    const option = number === null ? undefined : node.options[number - 1]?.id
    return { ...(option ? { option } : {}), reason: { text: why[language], safe: true } }
  }
}

/** Of the older of the two readings: the reason holds for both. */
const dayOf = (prices: Prices): string =>
  prices.is === 'ready'
    ? new Date(Math.min(prices.at, prices.stacks?.at ?? prices.at)).toISOString().slice(0, 10)
    : ''
