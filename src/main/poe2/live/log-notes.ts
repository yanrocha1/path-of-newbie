/** What the game notes of where the person is and of what the campaign gave them. Never a name, and never
 *  what anybody wrote. */
export type LogNote = { readonly at: string } & (
  | {
      readonly is: 'place'
      /** The game's own code, the same in any language, and with the seed the same place made again. */
      readonly code: string
      readonly level: number
      readonly seed: string
    }
  | { readonly is: 'points' }
  /** An achievement: of the account, so it only says something at the moment it comes. */
  | { readonly is: 'act' | 'trial'; readonly n: number }
  /** It signed in or, `launched`, the program itself began. */
  | { readonly is: 'opened' | 'launched' }
)

/** As in `log-lines`: only the whole line counts, and what people write begins with their name or with
 *  the mark of a channel. "Achivement" is how the game writes it. */
const WANTED = new RegExp(
  [
    String.raw`(?:^\uFEFF?|\n)(\d{4}/\d\d/\d\d \d\d:\d\d:\d\d) (?:\d+ [0-9a-f]+ \[\w+ Client \d+\] (?:`,
    String.raw`Generating level (\d{1,3}) area "(\w{1,60})" with seed (\d{1,20})`,
    // Only in English. The points of the tree, right after it, are of the same reward.
    String.raw`|(?:: )?(You have received 2 Weapon Set Passive Skill Points)\.`,
    String.raw`|Achivement stored: FR(?:Act([1-6])Complete|Ascend([12]))`,
    String.raw`|Async connecting to [^\n]*`,
    String.raw`)|\*+ (LOG FILE OPENING) \*+)(?=\r?\n)`
  ].join(''),
  'gu'
)

export function readLogNotes(text: string): LogNote[] {
  return Array.from(text.matchAll(WANTED), (line): LogNote => {
    const [, at = '', level, code, seed = '', points, act, trial, launched] = line
    if (code) {
      return { at, is: 'place', code, level: Number(level), seed }
    }
    if (points) {
      return { at, is: 'points' }
    }
    return act || trial
      ? { at, is: act ? 'act' : 'trial', n: Number(act ?? trial) }
      : { at, is: launched ? 'launched' : 'opened' }
  })
}

/** When the text begins; null without a line of the game in it. */
export const beginningOf = (text: string): string | null =>
  /(?:^\uFEFF?|\n)(\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) /u.exec(text)?.[1] ?? null
