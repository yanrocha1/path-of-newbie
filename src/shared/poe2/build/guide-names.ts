import { cutAtWord } from '../cut-at-word'
import { compareText, LONGEST_TITLE, titleOfGuide, type PartFacts } from './build-parts'
import { areAlike } from './same-name'

/** The person's word that files of different names are all of one guide. */
export const ONE_GUIDE = 'one guide'

/** Where the name of a phase begins, after the name of the guide, as in "Some Guide - Campaign". */
const PHASE_BEGINS =
  /(?<!\p{L})(?:(?:early|mid|late|end)(?:[\s-]?game)?|first|primeir[oa]s?|acts?|atos?|akte?|actos?|actes?|after|post|depois|ap[oó]s|campaign|campanha|level?ling|level\s*up|upando|maps?|mapping|mapas?|mapeamento|atlas|aspirational|aspiracional|min[\s-]?max(?:ed)?|starter|budget|cheap|final|finais|in[ií]cio|come[cç]o|fim|meio|n[ií]vel|levels?|nv|lvl?|tier|t\d{1,2}|phases?|fases?|parts?|partes?|\d{1,3}\s*(?:-|–|to|a|até)\s*\d{1,3}|\d{1,3}\s*\+)(?!\p{L})/iu
/** Words a name may have and that say nothing of which guide it is. */
const SAYS_NOTHING =
  /^(?:builds?|guides?|guias?|poe\s?2?|export(?:ed)?|planner|download|untitled|setup|version|vers[aã]o|the|of|de|da|do|e|and|v?\d+)$/iu

const wordsOf = (title: string): readonly string[] =>
  title
    .toLowerCase()
    .split(/[^\p{L}\d]+/u)
    .filter((word) => word !== '' && !SAYS_NOTHING.test(word))

/** What comes before the phase; null for a name that says no phase. */
function beforePhase(name: string): string | null {
  const at = PHASE_BEGINS.exec(name)?.index
  return at === undefined ? null : name.slice(0, at).replace(/[^\p{L}\d)]+$/u, '')
}

type Named = { readonly title: string; readonly isSure: boolean }

/** The guide a file names: before its phase, or the whole of a name that says no phase. */
function namedIn({ name, file, guide }: PartFacts): Named {
  const [ofFile, ofName] = [beforePhase(file), beforePhase(name)]
  const sure = [ofFile, ofName, ofFile !== null && ofName === null ? name : '', titleOfGuide(guide)]
  const title = sure.find((one) => one && wordsOf(one).length > 0)
  if (title) {
    return { title, isSure: true }
  }
  // Of no phase at all: it may be the guide's name, or the author's word for a phase.
  const whole = ofFile === null && ofName === null && wordsOf(name).length > 0 ? name : ''
  return { title: whole, isSure: false }
}

/** The page a file is of, or else the guide its name says: what `pickOfGuide` takes. */
export const guideKey = (part: PartFacts): string =>
  part.guide || wordsOf(namedIn(part).title).join(' ')

export const guideNameOf = (part: PartFacts): string =>
  titleOfGuide(part.guide) || cutAtWord(namedIn(part).title, LONGEST_TITLE)

/** One author may write a name longer in one file than in another. */
const isSameTitle = (one: readonly string[], other: readonly string[]): boolean =>
  one.every((word) => other.includes(word)) || other.every((word) => one.includes(word))

/** Files with no page to tell their guide, by the names of guides they say; a single group when nothing
 *  says there are two. Those that name none are apart from the others. */
export function byName<T extends PartFacts>(parts: readonly T[]): readonly (readonly T[])[] {
  // A phase downloaded twice also has one name, with much the same points.
  const isShared = (part: T): boolean =>
    parts.some((one) => one.name === part.name && !areAlike(one, part))
  const named = parts.map((part) => ({ part, ...namedIn(part) }))
  const hasTitle = named.some(({ isSure, part, title }) => title && (isSure || isShared(part)))
  let groups: { readonly titles: readonly (readonly string[])[]; readonly parts: readonly T[] }[] =
    []
  const nameless: T[] = []
  for (const { part, title } of named.toSorted((a, b) => compareText(a.title, b.title))) {
    if (!hasTitle || !title) {
      nameless.push(part)
      continue
    }
    const words = wordsOf(title)
    const isIn = (group: (typeof groups)[number]): boolean =>
      group.titles.some((one) => isSameTitle(one, words)) ||
      (part.guide !== '' && group.parts.some(({ guide }) => guide === part.guide))
    const same = groups.filter(isIn)
    groups = [
      ...groups.filter((group) => !same.includes(group)),
      {
        titles: [...same.flatMap(({ titles }) => titles), words],
        parts: [...same.flatMap((group) => group.parts), part]
      }
    ]
  }
  return groups.length < 2
    ? [parts]
    : [...groups.map((group) => group.parts), ...(nameless.length > 0 ? [nameless] : [])]
        .toSorted((a, b) => b.length - a.length || compareText(guideKey(a[0]!), guideKey(b[0]!)))
        .map((group) => parts.filter((part) => group.includes(part)))
}
