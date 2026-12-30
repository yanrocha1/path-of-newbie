import type { HeraldPace } from '../../../shared/poe2/engine'

const INPUT = /<Input\b(?:[^>"']|"[^"]*"|'[^']*')*>(?:\s*<\/Input\s*>)?/g
const plain = (text: string): string =>
  text
    .replaceAll(/&#x([\da-f]{1,6});/gi, (_, code: string) => letter(Number.parseInt(code, 16)))
    .replaceAll(/&#(\d{1,7});/g, (_, code: string) => letter(Number(code)))
const letter = (code: number): string => (code <= 0x10_ffff ? String.fromCodePoint(code) : '')

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

/** Who knows how the person plays, which the text of no build says. */
export type PaceSource = { readonly heraldPace?: () => HeraldPace | null | undefined }

/** The build's text with how the person plays in it, where the harness reads it. Only for the engine:
 *  the build itself is never written with this. */
export function withHeraldPace(xml: string, pace: HeraldPace | null | undefined): string {
  // However it is written: only the person says how they play, never the file.
  const clean = xml.replace(INPUT, (input) => (plain(input).includes('poe2Herald') ? '' : input))
  if (!pace) {
    return clean
  }
  const said = [
    `<Input name="poe2HeraldSkill" string="${escaped(pace.skill)}"/>`,
    ...(pace.cycle === null ? [] : [`<Input name="poe2HeraldCycle" number="${pace.cycle}"/>`]),
    ...(pace.hits === null ? [] : [`<Input name="poe2HeraldHits" number="${pace.hits}"/>`])
  ].join('')
  const inside = (tag: string) => (_: string, attributes: string, closed: string) =>
    closed ? `<${tag}${attributes}>${said}</${tag}>` : `<${tag}${attributes}>${said}`
  for (const [tag, found] of [
    ['ConfigSet', /<ConfigSet\b((?:[^>"/]|"[^"]*")*)(\/?)>/g],
    ['Config', /<Config\b((?:[^>"/]|"[^"]*")*)(\/?)>/g]
  ] as const) {
    if (clean.search(found) !== -1) {
      return clean.replace(found, inside(tag))
    }
  }
  return clean.replace('</PathOfBuilding2>', `<Config>${said}</Config></PathOfBuilding2>`)
}
