// The game's files as this site gives them, in English and in Portuguese.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const SITE = 'https://repoe-fork.github.io/poe2/'
const LANGUAGE = 'Portuguese/'
/** Files, each in two languages: it is somebody else's site. */
const AT_ONCE = 2

/** From the copy in `folder`, or from the site itself when there is none. */
export function filesIn(folder) {
  /** The text of a file, or null when there is none. Anything else stops the script. */
  async function readText(name) {
    if (folder) {
      const file = path.join(folder, name)
      return existsSync(file) ? readFileSync(file, 'utf8') : null
    }
    // The same without its spaces.
    const answer = await fetch(new URL(name.replace(/(?<!\.min)\.json$/, '.min.json'), SITE))
    if (answer.status === 404) {
      return null
    }
    if (!answer.ok) {
      throw new Error(`${SITE}${name} answered ${answer.status}.`)
    }
    return answer.text()
  }

  async function pairOf(name) {
    const texts = await Promise.all([readText(name), readText(LANGUAGE + name)])
    return texts.includes(null) ? null : texts.map((text) => JSON.parse(text))
  }

  async function needed(name) {
    const pair = await pairOf(name)
    if (!pair) {
      throw new Error(`${name} is not there in both languages.`)
    }
    return pair
  }

  async function pairsOf(names) {
    const pairs = []
    for (let at = 0; at < names.length; at += AT_ONCE) {
      pairs.push(...(await Promise.all(names.slice(at, at + AT_ONCE).map(pairOf))))
    }
    return pairs.filter(Boolean)
  }

  return { readText, needed, pairsOf }
}
