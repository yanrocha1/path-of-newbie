import pieces from '../build/game-names.json'
import names from './spoiler-names.json'

const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)

/** `portuguese`: those the app's own texts of the game have in it. */
const ALL = [...names.areas, ...names.people, ...names.quests, ...names.portuguese]
/** Common words are among the short ones, as "una": those only count written as the game does. */
const longOnes = ALL.filter((name) => name.includes(' ')).map((name) => {
  const rest = name.replace(/^(?:The|O) /, '')
  return rest.includes(' ') ? rest : name
})
const SURE_LENGTH = 6
const [sureOnes, shortOnes] = [true, false].map((isSure) =>
  ALL.filter((name) => !name.includes(' ') && name.length >= SURE_LENGTH === isSure)
) as [string[], string[]]

const among = (some: readonly string[], flags: string): RegExp =>
  new RegExp(
    String.raw`(?<![\p{L}\p{N}])(?:${some
      .toSorted((a, b) => b.length - a.length)
      .map(escaped)
      .join('|')})(?![\p{L}\p{N}])`,
    flags
  )
const LONG = among([...longOnes, ...sureOnes], 'iu')
const SHORT = among(shortOnes, 'u')

/** The first name of an area, boss or quest of the campaign in a text, or null. `allowed`: names of
 *  gems and pieces, some of which have one of those inside. */
export function campaignNameIn(text: string, allowed: readonly string[] = []): string | null {
  const plain = allowed
    .toSorted((a, b) => b.length - a.length)
    .reduce((left, name) => left.replaceAll(name, ' '), text.replaceAll('’', "'"))
  return LONG.exec(plain)?.[0] ?? SHORT.exec(plain)?.[0] ?? null
}

/** Of the game's pieces, gems and points: one of those names inside them gives nothing away. */
const KEPT = [
  ...pieces.uniques,
  ...pieces.bases,
  ...pieces.gems,
  ...names.keptInPortuguese,
  "Renly's Training",
  'Boon of the Beast'
]
  .filter((name) => campaignNameIn(name) !== null)
  .toSorted((a, b) => b.length - a.length)
const HIDDEN = '[spoiler]'

/** Each of those names in a text, as `mark` says it. */
export function markCampaignNames(text: string, mark: (name: string) => string): string {
  if (campaignNameIn(text) === null) {
    return text
  }
  const kept = among(KEPT, 'giu')
  // Both in one: a second look would find what the first one has just marked.
  const hide = (part: string): string =>
    part
      .replaceAll(new RegExp(LONG.source, 'giu'), (name) => `\0${name}\0`)
      .split('\0')
      .map((one, at) =>
        at % 2 === 1 ? mark(one) : one.replaceAll(new RegExp(SHORT.source, 'gu'), mark)
      )
      .join('')
  const whole = text.replaceAll('’', "'").replaceAll('\0', '')
  let from = 0
  let shown = ''
  for (const { 0: name, index } of whole.matchAll(kept)) {
    shown += hide(whole.slice(from, index)) + name
    from = index + name.length
  }
  return shown + hide(whole.slice(from))
}

/** What somebody else wrote, with those names hidden. */
export const withoutCampaignNames = (text: string): string => markCampaignNames(text, () => HIDDEN)
