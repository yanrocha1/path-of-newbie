// Every line of the game in both languages, as its name is beside the two fields.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import type { AdjustLine, AdjustNumber } from '../../../../shared/poe2/trade'
import { textsIn } from '../i18n/texts'
import { lineBesideNumber } from './line-without-number'

const ROOT = resolve(import.meta.dirname, '../../../../..')
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8')
const ENGLISH = [
  ...read('resources/pob-engine/pob/src/Data/TradeSiteStats.lua').matchAll(
    /\["text"\] = "((?:[^"\\]|\\.)*)"/g
  )
].map(([, text]) => text!.replaceAll(String.raw`\n`, '\n').replaceAll(String.raw`\"`, '"'))
const PORTUGUESE = (
  JSON.parse(read('src/main/poe2/item-language/data/portuguese.json')) as {
    lines: [string, string | null][]
  }
).lines

const VALUE = 37
const says = (text: string): string =>
  text.replaceAll(/\{\d:\+\}/g, `+${VALUE}`).replaceAll(/\{\d\}|#/g, String(VALUE))
const LINES = {
  en: [...new Set([...ENGLISH, ...PORTUGUESE.flatMap(([, english]) => english ?? [])].map(says))],
  pt: [...new Set(PORTUGUESE.map(([said]) => says(said)))]
}
const NUMBERS: Record<AdjustNumber, true> = {
  ar: true,
  ev: true,
  es: true,
  pdps: true,
  dps: true,
  resistance: true,
  map_packsize: true,
  map_magic_monsters: true,
  map_iir: true,
  map_rare_monsters: true,
  map_revives: true,
  map_bonus: true
}

const TIES =
  'to|of|by|for|from|with|at|in|on|de|do|da|dos|das|em|no|na|nos|nas|a|à|às|ao|aos|para|por|com'
const STARTS = new RegExp(`^(?:${TIES}) `, 'i')
const ENDS = new RegExp(` (?:${TIES})$`, 'i')

/** What is wrong with the name; a sentence that was whole may open with such a word. */
const wrongIn = (name: string, whole: string): string | null =>
  /(?<!\d)%/.test(name)
    ? 'loose percent'
    : name !== whole && / {2}|^ | $| [,.]/.test(name)
      ? 'space'
      : name !== whole && ((STARTS.test(name) && !STARTS.test(whole)) || ENDS.test(name))
        ? 'loose word'
        : null

it.each(['en', 'pt'] as const)(
  'no name in %s is left with a loose percent, space or word',
  (language) => {
    const texts = textsIn(language)
    const nameOf = (line: Partial<AdjustLine>): string =>
      lineBesideNumber(
        { key: '', says: [], value: VALUE, min: VALUE, counted: true, ...line },
        texts
      ).name
    const names = LINES[language].map((whole) => ({ whole, name: nameOf({ says: [whole] }) }))
    for (const number of Object.keys(NUMBERS) as AdjustNumber[]) {
      const name = nameOf({ number })
      names.push({ whole: name, name })
    }
    const wrong = names.flatMap(({ name, whole }) => {
      const why = wrongIn(name, whole)
      return why ? [`${why}: ${name}`] : []
    })
    expect(wrong).toEqual([])
    // And most of those with a single number do go without it.
    const single = names.filter(({ whole }) => whole.match(/\d+/g)?.length === 1)
    const short = single.filter(({ name, whole }) => name !== whole)
    expect(short.length / single.length).toBeGreaterThan(0.8)
  }
)
