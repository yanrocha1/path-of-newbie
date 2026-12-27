import { own } from './portuguese-data'
import {
  LABELS_BACK,
  MARKS_BACK,
  MOD_KINDS_BACK,
  MOD_ORIGINS_BACK,
  TAGS_BACK,
  USES_BACK
} from './portuguese-words'

export const HEADING = /^\{ (.*) \}$/

/** The line above a mod, when the person copies with the details. */
export function heading(line: string, affixOf: (name: string) => string | null): string | null {
  const [kind = '', ...rest] = (HEADING.exec(line)?.[1] ?? '').split(/\s+— /)
  const [, said = '', name, numbers = ''] =
    /^([^"]+?)(?:\s*"([^"]*)")?((?:\s*\([^()]*\))*)$/.exec(kind) ?? []
  const [origin, words] = Object.entries(MOD_ORIGINS_BACK)
    .filter(([start]) => said.startsWith(`${start} `))
    .map(([start, english]) => [`${english} `, said.slice(start.length + 1)])[0] ?? ['', said]
  const english = own(MOD_KINDS_BACK, words!)
  if (!english) {
    return null
  }
  const affix = name === undefined ? null : affixOf(name)
  const tiers = numbers.replace('Nível:', 'Tier:').replace('Ranque:', 'Rank:').trim()
  const tags = rest.map((part) => {
    const more = /^(\d+)% Aumentada$/.exec(part)
    return more
      ? ` — ${more[1]}% Increased`
      : `— ${part
          .split(', ')
          .map((tag) => own(TAGS_BACK, tag) ?? tag)
          .join(', ')}`
  })
  return `{ ${[`${origin}${english}`, affix && `"${affix}"`, tiers, ...tags].filter(Boolean).join(' ')} }`
}

/** The lines the game writes around the mods. */
export function property(line: string): string | null {
  const mark = own(MARKS_BACK, line)
  if (mark) {
    return mark
  }
  const tier = /^Sem Identificação \(Nível (\d+)\)$/.exec(line)
  if (tier) {
    return `Unidentified (Tier ${tier[1]})`
  }
  for (const [said, written] of USES_BACK) {
    if (said.test(line)) {
      return line.replace(said, written)
    }
  }
  const [, label = '', value = ''] = /^([^:]{1,40}):\s*(.*)$/.exec(line) ?? []
  const english = own(LABELS_BACK, label)
  return english ? `${english}: ${value}` : null
}
