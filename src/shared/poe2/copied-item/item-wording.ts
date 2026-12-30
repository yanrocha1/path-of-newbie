import { grantedSkill } from '../trade/base-facts'
import type { CopiedWorth } from '../trade/copied-worth'
import { withoutRange, type NotCompared } from '../trade/not-compared'

/** Each line of an item in English, as the person sees it in the game. */
export type ItemWording = Readonly<Record<string, string>>

const AROUND = /(?: — [^—]+)?(?: \([a-z]+\))*$/
const bare = (line: string): string => withoutRange(line).replace(AROUND, '').trim()
const SKILL = /^Grants Skill:/
const SKILL_BACK = /^Concede Habilidade: (.*?)(?: nível \S+)?$/

/** `said` and `shown` are the same sentence, which the two languages may break in other places. */
export function wordingOf(said: readonly string[], shown: readonly string[]): ItemWording {
  const isSame = said.length === shown.length
  const whole = shown.map(bare).join(' ')
  return Object.fromEntries(
    said.map((line, at) => {
      const own = isSame ? bare(shown[at]!) : whole
      return SKILL.test(line)
        ? [bare(grantedSkill(line)), SKILL_BACK.exec(own)?.[1] ?? own]
        : [bare(line), own]
    })
  )
}

/** The same of lines on their own. */
export const linesInItsWords = (
  lines: readonly string[],
  wording: ItemWording = {}
): readonly string[] =>
  lines.map((line) => (Object.hasOwn(wording, bare(line)) ? wording[bare(line)]! : line))

/** What the value says of the item's lines, in the language the item was copied in. */
export function inItsWords<T extends CopiedWorth>(worth: T, wording: ItemWording = {}): T {
  if ((worth.is !== 'range' && worth.is !== 'unsure') || !worth.lacks) {
    return worth
  }
  const lacks = worth.lacks.map((one): NotCompared =>
    (one.is === 'line' || one.is === 'skill') && Object.hasOwn(wording, one.text)
      ? { ...one, text: wording[one.text]! }
      : one
  )
  return { ...worth, lacks }
}
