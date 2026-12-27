// Joins the game's English and translated files by identifier, never by what the texts look like.
import { shapeOf, shapeOfRule } from '../../../../src/shared/poe2/game-language/index.ts'
import { plainText, shownValue } from './stat-lines.mjs'
import { isWrong } from './wrong-translations.mjs'

const HOLES = /\{(\d)\}/g
const ID_FIELDS = ['id', 'hash', 'skill']

/** Records by their identifier. A place in a list is not one, so a list without ids gives nothing. */
export function byId(file) {
  const records = Object.values(file).every(Array.isArray) ? Object.values(file).flat() : file
  const isList = Array.isArray(records) || Object.keys(records).every((key) => /^\d+$/.test(key))
  return new Map(
    Object.entries(records).flatMap(([key, record]) => {
      if (!record || typeof record !== 'object') {
        return []
      }
      const field = ID_FIELDS.find((name) => record[name] !== undefined)
      return isList && field === undefined ? [] : [[String(isList ? record[field] : key), record]]
    })
  )
}

/** The texts the game shows at the same place of the same record in both languages: those under one of
 *  `fields`. The rest of a record are identifiers, which are English in every language. */
function* shownPairs(english, translated, fields, isShown = false) {
  if (typeof english === 'string') {
    if (isShown && typeof translated === 'string') {
      yield [plainText(english), translatedText(plainText(translated))]
    }
  } else if (english && translated && typeof english === 'object') {
    for (const key of Object.keys(english)) {
      yield* shownPairs(english[key], translated[key], fields, isShown || fields.includes(key))
    }
  }
}

/** The only translation there is. A record the game left in English is not a second one. */
function onlyOne(said, english) {
  const translated = [...said].filter((text) => text !== english)
  return translated.length === 1 ? translated[0] : translated.length === 0 ? english : null
}

/** `wanted` texts only, by the first of `sources` that says them: `{ pair, fields }`. One it says in
 *  two ways is left out: which is right, the name does not say. */
export function namesOf(sources, wanted) {
  const names = new Map()
  for (const { pair, fields } of sources) {
    const [english, translated] = pair.map(byId)
    const found = new Map()
    for (const [id, record] of english) {
      for (const [text, said] of shownPairs(record, translated.get(id), fields)) {
        if (wanted.has(text) && !names.has(text) && said.trim()) {
          found.set(text, (found.get(text) ?? new Set()).add(said.trim()))
        }
      }
    }
    for (const [text, said] of found) {
      names.set(text, onlyOne(said, text))
    }
  }
  return Object.fromEntries([...names].filter(([, said]) => said !== null))
}

/** The points whose English name has more than one translation, each by its own number. */
export function pointNamesOf([english, translated], names, wanted) {
  const others = byId(translated)
  return Object.fromEntries(
    [...byId(english)].flatMap(([id, { name, hash }]) => {
      const said = others.get(id)?.name?.trim()
      // `hash` is the number of the point in the trees of the app.
      return said && wanted.has(name) && !Object.hasOwn(names, name)
        ? [[`${name}#${hash}`, said]]
        : []
    })
  )
}

/** Some texts begin with a filler that shows nothing. */
export const translatedText = (text) => text.replaceAll('\u3164', '').trim()

const letters = (text) => text.replace(/\s+/g, '').toLowerCase()

const SPELLED = 'one two three four five six seven eight nine ten eleven twelve'.split(' ')

/** Whether a description can be shown: one with a mark left open, or with a number the English one
 *  does not have, is worse than none. */
function isSound(english, words) {
  const digits = new Set([
    // "a charge" is "1 charge" in other languages.
    1,
    ...digitsOf(english, ','),
    ...(english.toLowerCase().match(/[a-z]+/g) ?? []).map((word) => SPELLED.indexOf(word) + 1)
  ])
  return (
    !BROKEN.test(words) &&
    !isWrong(english, words) &&
    digitsOf(words, '.').every((digit) => digits.has(digit))
  )
}

/** The name and the description of each gem, joined by the skill it grants. */
export function gemTextsOf(
  { gems: [ourGems, theirGems], skills: [ourSkills, theirSkills] },
  wanted
) {
  const gemOf = new Map(
    Object.entries(ourGems).flatMap(([id, { grants_skills: skills = [] }]) =>
      skills.map((skill) => [skill, id])
    )
  )
  const [names, abouts] = [{}, {}]
  for (const [name, { skill, about }] of Object.entries(wanted)) {
    const id = gemOf.get(skill)
    const said = [
      [ourGems[id]?.base_item?.display_name, theirGems[id]?.base_item?.display_name, name],
      [ourGems[id]?.support_text, theirGems[id]?.support_text, about],
      [
        ourSkills[skill]?.active_skill?.description,
        theirSkills[skill]?.active_skill?.description,
        about
      ]
    ].map(([ours, theirs, shown]) =>
      ours && theirs && shown
        ? {
            words: translatedText(plainText(theirs)),
            isSame: letters(plainText(ours)) === letters(shown)
          }
        : null
    )
    if (said[0]?.isSame) {
      names[name] = said[0].words
    }
    // Path of Building may still have the words of an older version of this very skill.
    const descriptions = said.slice(1).filter(Boolean)
    const ofGem = descriptions.find(({ isSame }) => isSame) ?? descriptions[0]
    if (ofGem && isSound(about, ofGem.words)) {
      abouts[name] = ofGem.words
    }
  }
  return { names, abouts }
}

/** What the other effects of a gem say of themselves, by their names. */
export function aboutsOf(source, wanted) {
  const said = namesOf([source], new Set(Object.values(wanted)))
  return Object.fromEntries(
    Object.entries(wanted).flatMap(([name, about]) =>
      Object.hasOwn(said, about) && isSound(about, said[about]) ? [[name, said[about]]] : []
    )
  )
}

/** "{0} Mana per second" */
export const costRulesOf = ([english, translated]) =>
  Object.entries(english).flatMap(([id, { format_text: text }]) => {
    const said = translated[id]?.format_text
    return text && said ? [[plainText(text), translatedText(plainText(said))]] : []
  })

export const variantsOf = (entry) =>
  Object.entries(entry).find(
    ([key, value]) => key !== 'ids' && Array.isArray(value) && typeof value[0]?.string === 'string'
  )?.[1] ?? []

/** Its text, with the sign the game puts before a number of its own accord. */
const textOf = ({ string, format = [] }) =>
  plainText(string).replace(/(?<![+-])\{(\d)\}/g, (hole, at) =>
    format[at] === '+#' ? `+${hole}` : hole
  )

export const limitsOf = ({ condition = [] }) =>
  condition.map((limit) =>
    limit?.negated ? ['!', limit.min ?? limit.max] : [limit?.min ?? '#', limit?.max ?? '#']
  )
export const handlersOf = ({ index_handlers: handlers = [] }) =>
  handlers.map((list) =>
    [list ?? []].flat().filter((name) => !/^(?:reminder|canonical)/.test(name))
  )

export const same = (one, other) => JSON.stringify(one) === JSON.stringify(other)

function covers(wide, narrow) {
  return wide.every(([least, most], at) => {
    const [from, to] = narrow[at] ?? ['#', '#']
    if (least === '!' || from === '!') {
      return least === from && most === to
    }
    return (
      (least === '#' || (from !== '#' && from >= least)) &&
      (most === '#' || (to !== '#' && to <= most))
    )
  })
}

export function meets(one, other) {
  return one.every(([least, most], at) => {
    const [from, to] = other[at] ?? ['#', '#']
    if (least === '!' || from === '!') {
      const [not, range] = least === '!' ? [most, [from, to]] : [to, [least, most]]
      return !(range[0] === not && range[1] === not)
    }
    return (
      (least === '#' || to === '#' || least <= to) && (most === '#' || from === '#' || from <= most)
    )
  })
}

/** The limits of the hidden numbers as limits of the shown ones; null when a name takes their place. */
export function shownLimits(limits, handlers) {
  const shown = limits.map(([least, most], at) => {
    if (least === '!') {
      return null
    }
    const ends = [least, most].map((end) =>
      end === '#' ? null : shownValue(end, handlers[at] ?? [])
    )
    const turns = shownValue(2, handlers[at] ?? []) < shownValue(1, handlers[at] ?? [])
    const [from, to] = turns ? ends.toReversed() : ends
    return from === null && to === null ? null : [from, to]
  })
  return shown
}

export const holesOf = (text) => [...text.matchAll(HOLES)].map(([, hole]) => hole).sort()

/** Marks of the game's own files that were left open or closed wrongly. */
export const BROKEN = /[[\]|]|\{(?!\d\})/

/** The numbers a sentence itself writes. `mark` is what goes between thousands: "2,000" is "2.000". */
const digitsOf = (text, mark) =>
  (text.replace(HOLES, '').match(/\d+(?:[.,]\d+)*/g) ?? []).map((digits) =>
    Number(digits.replace(new RegExp(`[${mark}](?=\\d{3}(?!\\d))`, 'g'), '').replace(',', '.'))
  )

/** Numbers a language may spell where the other writes digits. */
const isSpelled = (digit) => Number.isInteger(digit) && digit <= 12

/** "20% more" is "+20%" in other languages, and "20% less" is "-20%". */
const isTurned = (english, words, hole) =>
  (english.includes(`{${hole}}% more`) && words.includes(`-{${hole}}`)) ||
  (english.includes(`{${hole}}% less`) && words.includes(`+{${hole}}`))

/** Whether a translation says the numbers of the English sentence: some of the game's are of an older
 *  version of it. It may leave out one that can only have one value, or spell a small one. */
function saysTheSame(english, words, limits) {
  const [ours, theirs] = [english, words].map((text) => new Set(holesOf(text)))
  const [digits, others] = [digitsOf(english, ','), digitsOf(words, '.')]
  const isOnly = ([least, most] = ['#', '#']) => least !== '#' && least === most
  return (
    [...theirs].every((hole) => ours.has(hole)) &&
    [...ours].every((hole) => theirs.has(hole) || isOnly(limits[hole])) &&
    ![...ours].some((hole) => isTurned(english, words, hole)) &&
    digits.every((digit) => others.includes(digit) || isSpelled(digit)) &&
    others.every(
      (digit) => digits.includes(digit) || isSpelled(digit) || /hundred|thousand/.test(english)
    ) &&
    (digits.every((digit) => others.includes(digit)) ||
      others.every((digit) => digits.includes(digit)))
  )
}

/** The rule for one English variant, or null when the two languages do not say the same numbers. */
function ruleOf(english, translations) {
  const limits = limitsOf(english)
  const text = textOf(english)
  const said = []
  for (const variant of translations) {
    const own = limitsOf(variant)
    if (!meets(own, limits)) {
      continue
    }
    const words = translatedText(textOf(variant))
    if (
      !words ||
      BROKEN.test(words) ||
      isWrong(text, words) ||
      !saysTheSame(text, words, own) ||
      !same(handlersOf(variant), handlersOf(english))
    ) {
      return null
    }
    said.push([shownLimits(own, handlersOf(variant)), words])
    if (covers(own, limits)) {
      break
    }
  }
  if (said.length === 0) {
    return null
  }
  return [text, said.length === 1 ? said[0][1] : said]
}

/** What these say instead of a number is the name of something. */
const NAMED = {
  passive_hash: ['points'],
  specific_skill: ['gems'],
  display_indexable_support: ['gems']
}

/** The translations that may be of an English variant: the one at its place when both languages have
 *  the same variants, or else all. "Label@{0}" is for a table of the game, never for a line. */
export function pairsOf(ours, theirs) {
  const isAligned =
    ours.length === theirs.length &&
    ours.every((variant, at) => same(limitsOf(variant), limitsOf(theirs[at])))
  const isTable = ({ string }) => string.includes('@') || string.includes('#ERROR')
  return ours.flatMap((variant, at) =>
    isTable(variant)
      ? []
      : [[variant, (isAligned ? [theirs[at]] : theirs).filter((one) => !isTable(one))]]
  )
}

/** The same for a sentence with one name in it, like "Allocates {0}". */
export function phraseRuleOf(english, other) {
  const handlers = handlersOf(english)
  const at = handlers.findIndex((list) => list.some((name) => NAMED[name]))
  if (at === -1 || !other || !same(handlersOf(other), handlers)) {
    return null
  }
  const [ours, theirs] = [english, other].map(textOf)
  return same(holesOf(ours), holesOf(theirs))
    ? [
        ...[ours, theirs].map((text) => translatedText(text).replaceAll(`{${at}}`, '{name}')),
        NAMED[handlers[at].find((name) => NAMED[name])]
      ]
    : null
}

/** Sentences the game puts together while it runs, so its files do not have them whole. As its
 *  official site in Portuguese writes them: br.pathofexile.com/api/trade2/data/stats, 24/12/2026. */
export const COMPOSED = [
  ['Grants Skill: Level {0} {name}', 'Concede Habilidade: {name} nível {0}', ['gems', 'words']],
  // Its two parts as the site has them; the whole without a level is nowhere to be seen.
  ['Grants Skill: {name}', 'Concede Habilidade: {name}', ['gems', 'words']],
  ['Bonded: {name}', 'Vinculado: {name}', 'line'],
  [
    'Small Passive Skills in Radius also grant {name}',
    'Habilidades passivas pequenas ao alcance também concedem {name}',
    'line'
  ],
  [
    'Notable Passive Skills in Radius also grant {name}',
    'Habilidades passivas notáveis ao alcance também concedem {name}',
    'line'
  ]
]

/** Rules for the lines the app can show; the first file to say a sentence decides it. `english` are
 *  the sentences the game itself did not translate. */
export function rulesOf(files, usedLines) {
  const used = new Set([...usedLines].map((line) => shapeOf(line).shape))
  const isUsed = (text) =>
    [text, ...text.split('\n')].some((line) => used.has(shapeOfRule(line).shape))
  const rules = new Map()
  const phrases = new Map()
  const untranslated = new Set()
  for (const [english, translated] of files) {
    const key = ({ ids }) => JSON.stringify(ids)
    const others = new Map(Object.values(translated).map((entry) => [key(entry), entry]))
    for (const entry of Object.values(english)) {
      const other = entry.ids && others.get(key(entry))
      if (!other) {
        continue
      }
      for (const [variant, theirs] of pairsOf(variantsOf(entry), variantsOf(other))) {
        const phrase = phraseRuleOf(
          variant,
          theirs.find((one) => same(limitsOf(one), limitsOf(variant)))
        )
        if (phrase && phrase[0] !== '{name}' && phrase[0] !== phrase[1]) {
          phrases.set(phrase[0], phrase)
          continue
        }
        const rule = ruleOf(variant, theirs)
        // Items of others are also shown, so what can be traded counts as used.
        if (!rule || rules.has(rule[0]) || !(entry.trade_stats || isUsed(rule[0]))) {
          continue
        }
        if (rule[0] === rule[1]) {
          untranslated.add(shapeOfRule(rule[0]).shape)
        } else {
          rules.set(rule[0], rule)
        }
      }
    }
  }
  return { lines: [...rules.values()], phrases: [...phrases.values(), ...COMPOSED], untranslated }
}
