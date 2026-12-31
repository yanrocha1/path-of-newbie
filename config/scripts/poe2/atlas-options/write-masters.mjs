/** Writes the options of the three Atlas masters: ours are the names, rows and numbers of masters.json,
 *  and the words of each effect are the game's, in both languages. */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { linesOf, mark, plain, tells } from './game-texts.mjs'

const OUT = path.resolve(import.meta.dirname, '../../../../src/shared/poe2/atlas-masters')
const FILE = 'stat_translations/atlas_stat_descriptions.json'
const KEYS = { en: 'English', 'pt-BR': 'Portuguese' }

const isWithin = ({ min, max }, value) =>
  (min === null || value >= min) && (max === null || value <= max)

/** The wording the game has for this number. */
function said(texts, id, value, language) {
  const words = texts
    .get(id)
    ?.find(({ condition }) => condition.length === 1 && isWithin(condition[0], value))
  if (!words) {
    throw new Error(`RePoE has no text in ${language} for ${id} with ${value}.`)
  }
  const number = String(words.index_handlers[0].includes('negate') ? -value : value)
  return (
    words.string
      .replaceAll('{0}', language === 'en' ? number : number.replace('.', ','))
      // The game puts an invisible letter before a sign.
      .replaceAll('\u3164', '')
  )
}

export function writeMasters(read, folders) {
  const { masters } = JSON.parse(
    readFileSync(path.join(import.meta.dirname, 'masters.json'), 'utf8')
  )
  const texts = Object.fromEntries(
    Object.entries(folders).map(([language, folder]) => [
      language,
      new Map(read(folder, FILE).map((one) => [one.ids[0], one[KEYS[language]]]))
    ])
  )
  const keywords = Object.fromEntries(
    Object.entries(folders).map(([language, folder]) => [language, read(folder, 'keywords.json')])
  )
  const linesIn = ({ stats, keyword }, language) => [
    ...stats.map(([id, value]) => linesOf([said(texts[language], id, value, language)])),
    // What the effect only names, as the game's own box says it.
    ...(keyword ? [[plain(keywords[language][keyword].definition)]] : [])
  ]
  const made = masters.map(({ options, ...master }) => ({
    ...master,
    options: options.map((option, at) => {
      const { row, name } = option
      const english = linesIn(option, 'en')
      const own = linesIn(option, 'pt-BR')
      const marked = (all) =>
        all.flatMap((lines, index) =>
          lines.map((line) => mark(line, option.tells !== true && !tells(english[index].join(' '))))
        )
      return {
        number: at + 1,
        row,
        name: mark(name, !tells(name)),
        effects: { en: marked(english), pt: marked(own) }
      }
    })
  }))
  writeFileSync(path.join(OUT, 'masters.json'), `${JSON.stringify({ masters: made }, null, 2)}\n`)
  console.log(`masters: ${made.flatMap(({ options }) => options).length} options`)
}
