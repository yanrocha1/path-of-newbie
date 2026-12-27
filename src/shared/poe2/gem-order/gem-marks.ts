/** The supports the person marked as in place, of each character that plays one build. */
type OfBuild = {
  readonly by: Readonly<Record<string, readonly string[]>>
  /** Whose were marked last: theirs are shown while nobody knows who plays. */
  readonly last: string
}
/** By the moment each kept build came. */
export type GemMarks = Readonly<Record<string, OfBuild>>

/** Marked while the app did not know which character it was. */
const NOBODY = ''
const MOST_BUILDS = 40
const MOST_MARKS = 400
const LONGEST = 200
const NONE: readonly string[] = []

const isObject = (raw: unknown): raw is Record<string, unknown> =>
  typeof raw === 'object' && raw !== null && !Array.isArray(raw)

/** Rebuilt field by field; what is damaged is left out. */
export function readGemMarks(raw: string | null): GemMarks {
  let kept: unknown = null
  try {
    kept = JSON.parse(raw ?? 'null')
  } catch {
    // Nothing of it can be read.
  }
  if (!isObject(kept)) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(kept).flatMap(([build, of]) => {
      if (!isObject(of) || !isObject(of.by)) {
        return []
      }
      const by = Object.fromEntries(
        Object.entries(of.by).flatMap(([who, marks]) =>
          Array.isArray(marks)
            ? [
                [
                  who,
                  marks
                    .filter((one) => typeof one === 'string' && one.length <= LONGEST)
                    .slice(-MOST_MARKS)
                ]
              ]
            : []
        )
      )
      const last = typeof of.last === 'string' ? of.last : NOBODY
      return [[build, { by, last }]]
    })
  )
}

/** Null `who`: the app does not know which character plays. */
export function marksOf(marks: GemMarks, build: string, who: string | null): readonly string[] {
  const of = Object.hasOwn(marks, build) ? marks[build] : undefined
  if (!of) {
    return NONE
  }
  if (who === null) {
    return of.by[of.last] ?? NONE
  }
  const isFirstKnown = Object.keys(of.by).every((one) => one === NOBODY)
  return of.by[who] ?? (isFirstKnown ? of.by[NOBODY] : undefined) ?? NONE
}

/** The same with one mark more, or without it when it was there. */
export function withMark(
  marks: GemMarks,
  { build, who, key }: { readonly build: string; readonly who: string | null; readonly key: string }
): GemMarks {
  const before = marksOf(marks, build, who)
  const next = before.includes(key)
    ? before.filter((one) => one !== key)
    : [...before, key].slice(-MOST_MARKS)
  const { [build]: of, ...others } = marks
  const last = who ?? of?.last ?? NOBODY
  // The build marked last goes last, so the ones left behind are the oldest.
  return Object.fromEntries([
    ...Object.entries(others).slice(1 - MOST_BUILDS),
    [build, { by: { ...of?.by, [last]: next }, last }]
  ])
}
