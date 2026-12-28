/** As much as the window's own storage took, where the points were before they had a file. */
export const ATLAS_POINTS_MAX = 5_000_000

type Check = (value: unknown) => boolean

const isFields: Check = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText: Check = (value) => typeof value === 'string'
const isNumber: Check = (value) => typeof value === 'number'
const isList: Check = (value) => Array.isArray(value) && value.every(isFields)
const isTexts: Check = (value) => Array.isArray(value) && value.every(isText)
const isYesOrNo: Check = (value) => typeof value === 'boolean'
const each =
  (check: Check): Check =>
  (value) =>
    isFields(value) && Object.values(value as object).every(check)
/** Nothing by any other name; the last ones may be missing. */
const only =
  (needed: Readonly<Record<string, Check>>, others: Readonly<Record<string, Check>> = {}): Check =>
  (value) =>
    isFields(value) &&
    Object.keys(needed).every((name) => Object.hasOwn(value as object, name)) &&
    Object.entries(value as object).every(
      ([name, own]) => (Object.hasOwn(needed, name) ? needed : others)[name]?.(own) === true
    )

const isPoints = only(
  {
    atlases: each(
      only(
        { label: isText, trees: each(isFields), answers: isFields },
        {
          level: isNumber,
          at: isText,
          isApart: isYesOrNo,
          isOtherLeague: isYesOrNo,
          players: isTexts,
          routes: isList,
          route: isText,
          before: isText,
          routeAt: isText
        }
      )
    ),
    of: each(isText),
    guessed: each(isNumber),
    untold: isYesOrNo
  },
  { lossSeen: isYesOrNo, apart: each(isTexts) }
)

/** Whether a file with this text still opens. One of another version may have more, or less. */
export function isAtlasPointsWhole(text: string): boolean {
  try {
    const read: unknown = JSON.parse(text)
    return isFields(read) && isFields((read as { atlases?: unknown }).atlases)
  } catch {
    return false
  }
}

/** What of a damaged file holds no answer of the person: names, marked points and points of routes.
 *  Its fields cannot be told apart for sure, so nothing else is taken. */
const NOT_AN_ANSWER = /"label":"[^"\\]{0,200}"|"placed":\[[\d,]*\]|"point":\d+/g

export function withoutAnswers(damaged: string): string {
  return (damaged.match(NOT_AN_ANSWER) ?? []).join('\n')
}

/** The Atlas of each build as the screen writes it. Whoever reads it takes field by field what it
 *  knows; here anything of another shape does not reach the disk. */
export function readAtlasPointsText(raw: unknown): string {
  let read: unknown = null
  if (typeof raw === 'string' && raw.length <= ATLAS_POINTS_MAX) {
    try {
      read = JSON.parse(raw)
    } catch {
      // Refused below.
    }
  }
  if (!isPoints(read)) {
    throw new Error('Blocked by Path of Newbie: these are not the points of the Atlas')
  }
  return raw as string
}
