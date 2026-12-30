// The way back: from what an item says in the game in Portuguese to what the same item says in English.
import { itemShape, shapeOfLine } from '../../../../src/shared/poe2/copied-item/item-shape.ts'
import { plainText, shownValue } from './stat-lines.mjs'
import {
  BROKEN,
  byId,
  COMPOSED,
  handlersOf,
  holesOf,
  limitsOf,
  meets,
  pairsOf,
  phraseRuleOf,
  same,
  shownLimits,
  translatedText,
  variantsOf
} from './translation.mjs'

/** Where the mods of what a person wears are; the others are of monsters, maps and other games. */
const WORN_DOMAINS = new Set([
  'item',
  'misc',
  'flask',
  'crafted',
  'desecrated',
  'veiled',
  'reforged',
  'incursion_limb',
  'assassin_coin'
])
const isWorn = ({ domain }) => WORN_DOMAINS.has(domain)

/** A name for each gender and number: "<if:MS>{Rijo}<elif:FS>{Rija}". */
const formsOf = (name) =>
  name.includes('<if:') ? [...name.matchAll(/\{([^}]*)\}/g)].map(([, form]) => form) : [name]

/** English names by the translated one. One that stands for two of them keeps both. */
export function namesBack(sources) {
  const names = new Map()
  const letters = (text) => text.toLowerCase()
  for (const { pair, name = (record) => record.name, wanted = () => true } of sources) {
    const [english, translated] = pair.map(byId)
    for (const [id, record] of english) {
      const ours = name(record)
      const theirs = name(translated.get(id) ?? {})
      if (!ours?.trim() || !theirs || ours.includes('DNT') || !wanted(record)) {
        continue
      }
      for (const form of formsOf(theirs)) {
        const key = translatedText(plainText(form))
        // The same name in other letters is not a second one.
        const [own, found] = [plainText(ours).trim(), names.get(key) ?? []]
        if (key && !found.some((one) => letters(one) === letters(own))) {
          names.set(key, [...found, own])
        }
      }
    }
  }
  return Object.fromEntries(
    [...names].map(([said, ours]) => [said, ours.length === 1 ? ours[0] : ours])
  )
}

const LEVEL = / \((?:Level|Nível|Tier) \d+\)$/

/** The names of what comes in piles, from the public list of the trade site (`site-static-list.json`).
 *  The game may write the level of one in a line of its own, so each is also there without it. */
export function stacksBack(listed) {
  const pair = ['en', 'pt'].map((language) =>
    Object.fromEntries(
      listed.flatMap(({ group, id, [language]: name }) => [
        [`${group}/${id}`, { name }],
        [`${group}/${id}/no level`, { name: name.replace(LEVEL, '') }]
      ])
    )
  )
  return namesBack([{ pair }])
}

export const affixesBack = (mods) =>
  namesBack([
    { pair: mods, wanted: (mod) => isWorn(mod) && /^(?:prefix|suffix)$/.test(mod.generation_type) }
  ])

const RANGE = /\((-?[\d.]+)-(-?[\d.]+)\)/g

/** What the mods of the names that share a translation say, with the least and the most of each number. */
export function affixModsBack(mods, affixes) {
  const shared = new Set(Object.values(affixes).filter(Array.isArray).flat())
  const found = {}
  for (const mod of Object.values(mods)) {
    const name = plainText(mod.name ?? '').trim()
    if (!shared.has(name) || !isWorn(mod) || !mod.text) {
      continue
    }
    const text = plainText(mod.text)
    const [least, most] = [1, 2].map((end) => shapeOfLine(text.replace(RANGE, `$${end}`)))
    const ends = least.numbers.map((number, at) =>
      [number, most.numbers[at]]
        .map((one) => Math.abs(Number.parseFloat(one)))
        .sort((a, b) => a - b)
    )
    const own = (found[name] ??= [])
    const one = [least.shape.toLowerCase(), ends]
    if (!own.some((other) => JSON.stringify(other) === JSON.stringify(one))) {
      own.push(one)
    }
  }
  return found
}

/** "{0:+}" is a number the game writes with its sign, whichever it is. A sign before "{0}" is one the
 *  sentence itself has. */
const signedText = ({ string, format = [] }) =>
  translatedText(
    plainText(string).replace(/\{(\d)\}/g, (hole, at) => (format[at] === '+#' ? `{${at}:+}` : hole))
  )
const plainHoles = (text) => text.replace(/\{(\d):\+\}/g, '{$1}')

/** The limits of the numbers as they are shown; "!" is any but that one. */
function limitsShown(variant) {
  const [limits, handlers] = [limitsOf(variant), handlersOf(variant)]
  return shownLimits(limits, handlers).map(
    (limit, at) =>
      limit ?? (limits[at][0] === '!' ? ['!', shownValue(limits[at][1], handlers[at] ?? [])] : null)
  )
}

const isAny = (limits) => limits.every((limit) => limit === null)

/** The English sentence, or null when it has a number that cannot be known from the translated one. */
function englishOf(variant, words) {
  const said = new Set(holesOf(plainHoles(words)))
  const limits = limitsShown(variant)
  let isKnown = true
  const text = signedText(variant).replace(/\{(\d)(:\+)?\}/g, (hole, at, sign) => {
    if (said.has(at)) {
      return hole
    }
    const [least, most] = limits[at] ?? []
    isKnown &&= typeof least === 'number' && least === most
    return sign && least >= 0 ? `+${least}` : String(least)
  })
  return isKnown && !BROKEN.test(plainHoles(text)) ? text : null
}

/** The classes of items that get each stat by the usual ways: `spawn_weights` of the mods, against the
 *  tags of the bases, and what the bases bring themselves. */
function placesOf(mods, bases) {
  const kinds = new Map()
  for (const { item_class: itemClass, tags, release_state: state } of Object.values(bases)) {
    if (state === 'released') {
      kinds.set(`${itemClass}|${tags}`, { itemClass, tags: new Set(tags) })
    }
  }
  const places = new Map()
  const place = (mod, classes) => {
    for (const { id } of mod?.stats ?? []) {
      const found = places.get(id) ?? new Set()
      classes.forEach((one) => found.add(one))
      places.set(id, found)
    }
  }
  for (const { item_class: itemClass, implicits = [], release_state: state } of Object.values(
    bases
  )) {
    if (state === 'released') {
      implicits.forEach((id) => place(mods[id], [itemClass]))
    }
  }
  for (const mod of Object.values(mods)) {
    if (!isWorn(mod) || mod.generation_type === 'unique') {
      continue
    }
    // Those for anything at all are of no use to tell one class from another.
    const weights = mod.spawn_weights.filter(({ tag }) => tag !== 'default')
    const classes = [...kinds.values()]
      .filter(({ tags }) => weights.find(({ tag }) => tags.has(tag))?.weight > 0)
      .map(({ itemClass }) => itemClass)
    place(mod, classes)
  }
  return places
}

/** The letters of a sentence without its numbers, which is how an item is looked up. */
const lettersOf = (text) => itemShape(text).shape.toLowerCase()

/** Every sentence an item can have, once for each English one it stands for. Without the English one
 *  the sentence exists and its number cannot be told: it still stands in the way. */
export function linesBack(files, { mods, bases, isUsed }) {
  const places = placesOf(mods, bases)
  const onItems = new Set(
    Object.values(mods).flatMap((mod) => (isWorn(mod) ? (mod.stats ?? []).map(({ id }) => id) : []))
  )
  const rules = new Map()
  for (const [english, translated] of files) {
    const key = ({ ids }) => JSON.stringify(ids)
    const others = new Map(Object.values(translated).map((entry) => [key(entry), entry]))
    for (const entry of Object.values(english)) {
      const other = entry.ids && others.get(key(entry))
      if (!other) {
        continue
      }
      const isOfItems = entry.trade_stats || entry.ids.some((id) => onItems.has(id))
      const classes = entry.ids.flatMap((id) => [...(places.get(id) ?? [])])
      for (const [variant, theirs] of pairsOf(variantsOf(entry), variantsOf(other))) {
        if (!isOfItems && !isUsed(plainHoles(signedText(variant)))) {
          continue
        }
        for (const one of theirs.filter((own) => meets(limitsOf(own), limitsOf(variant)))) {
          const words = signedText(one)
          if (!words || BROKEN.test(plainHoles(words))) {
            continue
          }
          const said = same(handlersOf(one), handlersOf(variant)) ? englishOf(variant, words) : null
          const limits = [limitsShown(variant), limitsShown(one)].filter((list) => !isAny(list))
          const shown = same(limits[0], limits[1]) ? limits.slice(1) : limits
          const id = JSON.stringify([words, said, shown])
          const rule = rules.get(id) ?? { words, said, limits: shown, classes: new Set() }
          classes.forEach((place) => rule.classes.add(place))
          rules.set(id, rule)
        }
      }
    }
  }
  return [...rules.values()]
}

/** `[translated, english, what the name is of]` of each sentence with a name, or another one, in it. */
export function phrasesBack(files) {
  const phrases = new Map()
  const add = ([english, said, kinds]) => {
    const inside =
      kinds === 'line' || kinds.includes('points')
        ? [kinds].flat()[0]
        : english.includes('Supported by')
          ? 'supports'
          : 'skills'
    phrases.set(said, [said, english, inside])
  }
  COMPOSED.forEach(add)
  for (const [english, translated] of files) {
    const key = ({ ids }) => JSON.stringify(ids)
    const others = new Map(Object.values(translated).map((entry) => [key(entry), entry]))
    for (const entry of Object.values(english)) {
      const other = entry.ids && others.get(key(entry))
      for (const [variant, theirs] of other ? pairsOf(variantsOf(entry), variantsOf(other)) : []) {
        const phrase = phraseRuleOf(
          variant,
          theirs.find((one) => same(limitsOf(one), limitsOf(variant)))
        )
        if (phrase && phrase[1] !== '{name}') {
          add(phrase)
        }
      }
    }
  }
  return [...phrases.values()]
}

/** The sentences of the official lists that name something, such as "Legacy of Ruby": the files say only
 *  "Legacy of {0}". Joined by identifier, and only when nothing else says the same. */
export function namedLines([english, translated], { lines, phrases }) {
  const known = new Set(lines.map(({ words }) => lettersOf(words)))
  const starts = phrases.map(([said]) => said.split(/[+-]?\{/)[0]).filter(Boolean)
  const all = ({ result }) => result.flatMap(({ entries }) => entries)
  const others = new Map(all(translated).map(({ id, text }) => [id, translatedText(text)]))
  const found = new Map()
  for (const { id, text } of all(english)) {
    const words = others.get(id)
    if (
      words &&
      words !== text.trim() &&
      !/[#\d\n]/.test(words + text) &&
      !BROKEN.test(words) &&
      !known.has(lettersOf(words)) &&
      !starts.some((start) => words.startsWith(start))
    ) {
      found.set(`${words}|${text}`, { words, said: text.trim(), limits: [], classes: new Set() })
    }
  }
  return [...found.values()]
}

/** Without its sign on the site, and with it on the item. */
const SIGNED = /^#(?=%? to )/
/** Where it is from, which the site adds to the name and no item says. */
const LIST = / \((?:Global|Local|Tablets|Charm|Flask|Jewel|Gold Piles)\)$/
const withoutList = ([english, words]) =>
  LIST.test(english)
    ? [english.replace(LIST, ''), words.replace(/ \([^)]*\)$/, '')]
    : [english, words]

/** The sentences the files and the phrases do not have, from the list of the site in both languages
 *  (`site-stats-pt.json`). One with two numbers is left out: nothing says which is which in the other.
 *  `pseudo`: the sums the site makes by itself, which are on no item. */
export function siteLines(pairs, known, pseudo) {
  const { lines, phrases } = known
  const letters = new Set(lines.map(([words]) => lettersOf(words)))
  const isPhrase = (words) =>
    phrases.some(([said, , inside]) => {
      const [start, end = null] = said.replace(/\{\d\}/g, '#').split('{name}')
      const isIn = end !== null && words.startsWith(start) && words.endsWith(end)
      const name = words.slice(start.length, end ? -end.length : undefined)
      return isIn && (inside === 'line' || Object.hasOwn(known[inside], name))
    })
  const holes = (text) => text.split('#').length - 1
  const found = new Map()
  for (const [english, listed] of pairs.map(withoutList)) {
    const words = translatedText(listed)
    if (
      holes(english) !== holes(words) ||
      holes(english) > 1 ||
      pseudo.has(english) ||
      english.includes('DNT') ||
      !words.includes(' ') ||
      BROKEN.test(words) ||
      isPhrase(words)
    ) {
      continue
    }
    const hole = SIGNED.test(english) ? '{0:+}' : '{0}'
    const [said, own] = [english, words].map((text) => text.trim().replace('#', hole))
    const key = lettersOf(own)
    const others = found.get(key) ?? []
    if (!letters.has(key) && !others.some(([, other]) => other === said)) {
      found.set(key, [...others, [own, said]])
    }
  }
  return [...found.values()].flatMap((same) => (same.length === 1 ? same : []))
}

/** Path of Building's uniques: their names, the lines of each and the tags of its mods. */
export function* uniquesOf(written) {
  for (const [, block] of written.matchAll(/\[\[\r?\n(.*?)\]\]/gs)) {
    const [name, ...lines] = block.trim().split(/\r?\n/)
    yield {
      name,
      tags: [...block.matchAll(/\{tags:([^}]*)\}/g)].flatMap(([, tags]) => tags.split(',')),
      // "(6-15)%" is one number there, still to be rolled.
      lines: lines.map((line) =>
        line.replace(/^(?:\{[^}]*\})+/, '').replace(/\((\d[\d.]*)-{1,2}[\d.]+\)/g, '$1')
      )
    }
  }
}

/** The mods with a line less in Portuguese than in English: the shape of the last one there is, and the
 *  uniques that may have it. Such an item would read as if it had only that. */
export function halvesBack([english, translated], uniques) {
  const halves = []
  for (const [id, mod] of Object.entries(english)) {
    const [ours, theirs] = [mod.text, translated[id]?.text].map((text) =>
      // "(40-60)" is one number, still to be rolled.
      plainText(text ?? '')
        .replace(/\((\d[\d.]*)[-–—][\d.]+\)/g, '$1')
        .split('\n')
    )
    const missing = ours.slice(theirs.length)
    if (!isWorn(mod) || !theirs[0] || !missing.some((line) => /\d/.test(line))) {
      continue
    }
    // A sentence the other language writes in fewer lines says the same numbers.
    const numbers = (lines) => lines.join(' ').match(/\d[\d.,]*/g)?.length ?? 0
    if (numbers(ours) <= numbers(theirs)) {
      continue
    }
    const tags = mod.spawn_weights.filter(({ weight }) => weight > 0).map(({ tag }) => tag)
    const names = uniques.filter((one) => tags.some((tag) => one.tags.includes(tag)))
    if (names.length === 0) {
      throw new Error(`${id} says less in Portuguese, and no item is known to have it.`)
    }
    halves.push([itemShape(translatedText(theirs.at(-1))).shape, names.map(({ name }) => name)])
  }
  return halves
}

/** Only a sentence that stands for two English ones needs its limits, and where each of them is. */
export function rulesBack(lines, { uniques, runes, classNames }) {
  const shared = new Map()
  for (const line of lines) {
    const key = lettersOf(line.words)
    shared.set(key, [...(shared.get(key) ?? []), line])
  }
  const shapesOf = (texts) =>
    new Set(texts.flatMap((text) => [text, ...text.split('\n')]).map(lettersOf))
  const onRunes = shapesOf(runes)
  const onUniques = uniques.map(({ name, lines: own }) => ({
    name,
    shapes: shapesOf([...own, ...own.map((line, at) => `${line}\n${own[at + 1] ?? ''}`)])
  }))
  return lines.map(({ words, said, limits, classes }) => {
    if (said === null) {
      return [words, null, limits]
    }
    const rivals = shared.get(lettersOf(words))
    if (rivals.every((one) => one.said === said)) {
      return [words, said]
    }
    const shape = lettersOf(said)
    const isSplit = new Set(rivals.map((one) => lettersOf(one.said ?? ''))).size > 1
    return isSplit
      ? [
          words,
          said,
          limits,
          {
            classes: [...classes].map((id) => classNames[id]).filter(Boolean),
            uniques: onUniques.filter(({ shapes }) => shapes.has(shape)).map(({ name }) => name),
            rune: onRunes.has(shape)
          }
        ]
      : [words, said, limits]
  })
}

/** The bases a person can wear. Two with one translated name are told apart by what each asks. */
export function basesBack([english, translated], classNames) {
  const names = new Map()
  for (const [id, { name, item_class: kind, requirements, release_state: state }] of Object.entries(
    english
  )) {
    const said = translated[id]?.name?.trim()
    if (!said || !classNames[kind] || name.includes('[DNT') || state === 'unreleased') {
      continue
    }
    const { level = 0, strength = 0, dexterity = 0, intelligence = 0 } = requirements ?? {}
    const base = [name, classNames[kind], level, strength, dexterity, intelligence]
    const found = names.get(said) ?? []
    if (!found.some(([other]) => other === name)) {
      names.set(said, [...found, base])
    }
  }
  return Object.fromEntries(
    [...names].map(([said, found]) => [said, found.length === 1 ? found[0][0] : found])
  )
}
