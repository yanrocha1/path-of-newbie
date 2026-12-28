/** Puts into a point of the Atlas file what options.json and log-ids.json say of it. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { linesOf, mark, tells } from './game-texts.mjs'

const read = (file) => JSON.parse(readFileSync(path.join(import.meta.dirname, file), 'utf8'))
const LISTED = read('options.json').points
const LOG_IDS = read('log-ids.json')
const SAID_AS = { en: 'en', 'pt-BR': 'pt' }
const HIDDEN_REST = {
  en: 'The rest tells of the story, and is hidden.',
  'pt-BR': 'O resto conta algo da história e está escondido.'
}

/** Each line is safe or not by the English one; with other lines in each language, all by them all. */
function markedLines(english, own) {
  const [lines, said] = [linesOf(english), linesOf(own)]
  const isMatched = lines.length === said.length
  return said.map((line, at) => mark(line, !tells(isMatched ? lines[at] : lines.join(' '))))
}

/** The number of the option in the game, from 1, is its id in every language. */
function optionsOf({ options }, own) {
  return options.en.map((english, at) => {
    const [name, ...effects] = markedLines(english, options[own][at])
    return { id: String(at + 1), name, ...(effects.length > 0 ? { effects } : {}) }
  })
}

const sentences = (lines) => lines.map(({ text }) => text.replace(/\.?$/, '.')).join(' ')

function requiresOf({ requires }, own, language) {
  const lines = markedLines(requires.en, requires[own])
  if (lines.length === 0) {
    return {}
  }
  const shown = lines.filter(({ safe }) => safe)
  const text = sentences(lines)
  if (shown.length === lines.length) {
    return { requires: { text, safe: true } }
  }
  const neutral = shown.length > 0 && `${sentences(shown)} ${HIDDEN_REST[language]}`
  return { requires: { text, ...(neutral ? { neutral } : {}) } }
}

/** `game` is the point's own name in English and, when known, the id it has in the log. */
export function withOptions(point, language, game) {
  const log = LOG_IDS[point.id]
  if (!log || (game.log && game.log !== log)) {
    throw new Error(`The point ${point.id} has another id in the log: update log-ids.json.`)
  }
  const { options: _before, requires: _was, log: _old, ...rest } = point
  const listed = LISTED[point.id]
  if (!listed) {
    if (point.kind === 'choice') {
      throw new Error(`The choice point ${point.id} is not in options.json.`)
    }
    return { ...rest, log }
  }
  const own = SAID_AS[language]
  if (listed.name !== game.name || listed.log !== log) {
    throw new Error(`The point ${point.id} of options.json is now "${game.name}".`)
  }
  if (listed.options.en.length !== listed.options[own].length) {
    throw new Error(`The point ${point.id} has not the same options in both languages.`)
  }
  const options = optionsOf(listed, own)
  if (options.length > 0 && point.kind !== 'choice') {
    throw new Error(`The point ${point.id} has options, and the game says it is no choice.`)
  }
  return {
    ...rest,
    // The list shows the game offers nothing to choose there.
    ...(point.kind === 'choice' && options.length === 0 ? { kind: 'notable' } : {}),
    log,
    ...(options.length > 0 ? { options } : {}),
    ...requiresOf(listed, own, language)
  }
}
