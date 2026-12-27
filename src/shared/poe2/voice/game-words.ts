import { ASCENDANCIES_BY_CLASS } from '../class-names'
import { GEM_NAMES } from './gem-names'

/** Said in English in the middle of a Portuguese sentence, where the voice model writes what it
 *  hears. One word only when no everyday word sounds like it. */
const OTHER_TERMS: readonly string[] = [
  'Path of Exile',
  'Path of Building',
  'Energy Shield',
  'Skill Gem',
  'Support Gem',
  'Mind Over Matter',
  'Chaos Inoculation',
  'Eldritch Battery',
  'Contagion',
  'Fireball',
  'Frostbolt',
  'Archmage',
  'Waystone',
  'Exalted Orb',
  'Divine Orb',
  'Chaos Orb',
  'Regal Orb',
  'Vaal Orb',
  'Orb of Annulment',
  'Orb of Alchemy',
  'Orb of Chance',
  'Orb of Augmentation',
  'Orb of Transmutation',
  'Mirror of Kalandra'
]

/** What the model wrote for "Lich", too short to compare by sound. The first ones are no other word. */
const HEARD_AS_LICH: ReadonlySet<string> = new Set(['liche', 'litch', 'litche'])
/** These are also ordinary words: only as "my Lich", in a sentence about the game. */
const MAYBE_LICH: ReadonlySet<string> = new Set(['led', 'ledge', 'lichi', 'lish'])
const MINE = /^(minha|sua|nossa|sou|my|your|our)$/i
const ABOUT_THE_GAME =
  /(?<!\p{L})(poe|path of exile|bruxa|witch|ascend[eê]ncia|ascendancy|gemas?|gems?|mana|passivas?|passives?)(?!\p{L})/iu

/** Letters by how they sound to both languages, so two spellings of a word meet. */
function soundOf(word: string): string {
  return word
    .toLowerCase()
    .replace('chaos', 'kaos')
    .replace(/[^a-z]/g, '')
    .replace(/tch|sh|ch/g, 'x')
    .replace(/th/g, 't')
    .replace(/ph/g, 'f')
    .replace(/ck|qu|c(?![eiy])/g, 'k')
    .replace(/[cz]/g, 's')
    .replace(/g(?=[eiy])/g, 'j')
    .replace(/y/g, 'i')
    .replace(/w/g, 'u')
    .replace(/h/g, '')
    .replace(/(.)\1+/g, '$1')
}

type Term = { name: string; words: number; plain: string; sound: string }

const titled = (id: string): string =>
  id
    .replace(
      /(^|-)(\w)/g,
      (_, dash: string, first: string) => `${dash ? ' ' : ''}${first.toUpperCase()}`
    )
    .replace(/ (Of|At) /g, (small) => small.toLowerCase())

const TERMS: readonly Term[] = [
  ...OTHER_TERMS,
  ...Object.values(ASCENDANCIES_BY_CLASS).flat().map(titled),
  ...GEM_NAMES
].map((name) => ({
  name,
  words: name.split(' ').length,
  plain: name.toLowerCase(),
  sound: name.split(' ').map(soundOf).join('')
}))

const LONGEST = Math.max(...TERMS.map((term) => term.words)) + 1

/** How many letters to change to turn one into the other, or `limit + 1` when it is more. */
function lettersApart(from: string, to: string, limit: number): number {
  if (Math.abs(from.length - to.length) > limit) {
    return limit + 1
  }
  let row = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (let i = 1; i <= from.length; i++) {
    const next = [i]
    for (let j = 1; j <= to.length; j++) {
      const swap = row[j - 1] + (from[i - 1] === to[j - 1] ? 0 : 1)
      next.push(Math.min(swap, row[j] + 1, next[j - 1] + 1))
    }
    row = next
  }
  return row[to.length]
}

type Match = { name: string; apart: number }

function termFor(words: readonly string[]): Match | null {
  const said = words.join(' ').toLowerCase()
  const exact = TERMS.find((term) => term.plain === said)
  if (exact) {
    return { name: exact.name, apart: 0 }
  }
  const sound = words.map(soundOf).join('')
  let best: Match | null = null
  for (const term of TERMS) {
    if (Math.abs(term.words - words.length) > 1 || term.sound[0] !== sound[0]) {
      continue
    }
    // A lone word must sound the same: "infiltrador" is Portuguese, not a wrong "Infiltrator".
    const limit = term.words > 1 && term.sound.length >= 8 ? Math.floor(term.sound.length * 0.2) : 0
    const apart = term.sound.length < 6 ? 1 : lettersApart(sound, term.sound, limit)
    if (apart <= limit && (!best || apart < best.apart)) {
      best = { name: term.name, apart }
    }
  }
  return best
}

/** Writes the game's names as the game does in what a person said, and nothing else. */
export function correctGameWords(text: string): string {
  const plain = correct(text, false)
  return plain !== text || ABOUT_THE_GAME.test(text) ? correct(text, true) : plain
}

function correct(text: string, aboutTheGame: boolean): string {
  const words = [...text.matchAll(/[\p{L}\p{N}]+(?:'\p{L}+)*/gu)]
  /** The closest name starting at this word, over one word or several. */
  const nameAt = (at: number): (Match & { count: number }) | null => {
    let best: (Match & { count: number }) | null = null
    const group: string[] = []
    for (let next = at; next < words.length && group.length < LONGEST; next++) {
      const [word] = words[next]
      const before = words[next - 1]
      const gap = next === at ? ' ' : text.slice(before.index + before[0].length, words[next].index)
      // The model writes accents only in words it knows, so those are no name misheard.
      if (!/^[ -]$/.test(gap) || !/^[a-z']+$/i.test(word)) {
        break
      }
      group.push(word)
      const match = termFor(group)
      if (match && (!best || match.apart <= best.apart)) {
        best = { ...match, count: group.length }
      }
    }
    const word = words[at]?.[0].toLowerCase()
    const lich =
      HEARD_AS_LICH.has(word) ||
      (aboutTheGame && MAYBE_LICH.has(word) && MINE.test(words[at - 1]?.[0] ?? ''))
    return best ?? (lich ? { name: 'Lich', apart: 0, count: 1 } : null)
  }
  let result = ''
  let done = 0
  let at = 0
  while (at < words.length) {
    const match = nameAt(at)
    // "e exalted orb": the name starts at the next word, and this one is the person's.
    const later = match && match.count > 1 ? nameAt(at + 1) : null
    if (!match || (later && later.apart <= match.apart)) {
      at += 1
      continue
    }
    const last = words[at + match.count - 1]
    result += text.slice(done, words[at].index) + match.name
    done = last.index + last[0].length
    at += match.count
  }
  return result + text.slice(done)
}
