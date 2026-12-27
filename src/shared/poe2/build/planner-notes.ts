import looks from './gem-looks.json'
import type { Poe2PlannerNote } from './planner-plan'

/** The levels of the stage on the screen, both included. */
export type NotedStage = { readonly level: number; readonly until: number }

const GEM_NAMES: ReadonlySet<string> = new Set(
  Object.values(looks).flatMap((kinds) =>
    Object.values(kinds).flatMap((names) => names.map((name: string) => name.toLowerCase()))
  )
)
const LEVEL = /(?<!\p{L})(?:lvl?|levels?|n[ií]vel|nv|quality|qualidade|[ivx]+)(?!\p{L})/giu
const ATTRIBUTE = /\b(?:strength|dexterity|intelligence|str|dex|int)\b/giu
const BETWEEN = /[\n,;/|&+]/

/** Nothing written, only numbers, or only the names of gems is no tip. */
export function isTip({
  kind,
  about,
  text
}: Pick<Poe2PlannerNote, 'kind' | 'about' | 'text'>): boolean {
  const words = text
    .split(BETWEEN)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => !GEM_NAMES.has(part))
    .join(' ')
    .replaceAll(about.toLowerCase(), ' ')
    .replace(LEVEL, ' ')
  return /\p{L}{2}/u.test(kind === 'point' ? words.replace(ATTRIBUTE, ' ') : words)
}

const sameWords = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim()

/** Says for which levels a tip is, when it stops before the stage does. */
export type LevelWords = (from: number, to: number) => string

/** Those of the stage, each text once: what counts at its end, then what stops inside it, with its
 *  levels. A stage may hold several stretches of the file, and no tip of them may be lost. */
function inStage(
  notes: readonly Poe2PlannerNote[],
  { level, until }: NotedStage,
  levels: LevelWords,
  nameOf: (note: Poe2PlannerNote) => string = () => ''
): readonly string[] {
  const inside = notes.filter((note) => note.from <= until && note.to >= level && isTip(note))
  const said = new Map<string, string>()
  const say = (note: Poe2PlannerNote, when: string): void => {
    const key = sameWords(`${nameOf(note)}${note.text}`)
    if (!said.has(key)) {
      said.set(key, `${nameOf(note)}${when}${note.text}`)
    }
  }
  inside.filter(({ to }) => to >= until).forEach((note) => say(note, ''))
  inside
    .filter(({ to }) => to < until)
    .toSorted((a, b) => a.from - b.from)
    .forEach((note) => say(note, `${levels(note.from, note.to)}: `))
  return [...said.values()]
}

/** What the author says of one thing in one stage. `skill`: the one a support is in. */
export function notesOf(
  notes: readonly Poe2PlannerNote[],
  { kind, about, skill }: { kind: Poe2PlannerNote['kind']; about: string; skill?: string },
  stage: NotedStage,
  levels: LevelWords
): readonly string[] {
  return inStage(
    notes.filter(
      (note) => note.kind === kind && note.about === about && (!note.skill || note.skill === skill)
    ),
    stage,
    levels
  )
}

/** The tips of a stage about what the screen does not have, which would otherwise be lost. */
export function looseNotes(
  notes: readonly Poe2PlannerNote[],
  isShown: (note: Poe2PlannerNote) => boolean,
  stage: NotedStage,
  levels: LevelWords,
  gemName: (name: string) => string
): readonly string[] {
  return inStage(
    notes.filter((note) => !isShown(note)),
    stage,
    levels,
    // A gem has a name to say; the other places have none on the screen.
    ({ kind, about }) => (kind === 'gem' ? `${gemName(about)}: ` : '')
  )
}
