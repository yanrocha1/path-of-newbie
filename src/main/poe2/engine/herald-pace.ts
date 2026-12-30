import type { HeraldPace } from '../../../shared/poe2/engine'

const OURS = /<Input\b[^>]*\bname="poe2Herald[^>]*\/>/g

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

/** Who knows how the person plays, which the text of no build says. */
export type PaceSource = { readonly heraldPace?: () => HeraldPace | null | undefined }

/** The build's text with how the person plays in it, where the harness reads it. Only for the engine:
 *  the build itself is never written with this. */
export function withHeraldPace(xml: string, pace: HeraldPace | null | undefined): string {
  const clean = xml.replace(OURS, '')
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
