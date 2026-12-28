/** How the texts of the Atlas are read, for whoever writes the files of resources/poe2-atlas. */

/**
 * Someone read the 191 texts of 1.0.1, and those of the options: these words name a boss, a person, a faction, a place or the
 * story. A text with one of them stays hidden while spoilers are off, in every language.
 */
const TELLS = [
  'Abyssal Depths',
  'Abyssal Wounds',
  'Adversary',
  'Ailith',
  'Amanamu',
  'Anomaly Map',
  'Apex Predators',
  'Architect',
  'Atziri',
  'Audience',
  'Azmeri',
  'Bardiyan',
  'Burning Monolith',
  'Citadel',
  'Cleansed',
  'Corrupted Nexus',
  'Deadly Map Boss',
  'Delwyn',
  'Draíocht',
  'Edict',
  'Enigma Chamber',
  'Ezomyte',
  'Fallen Knight',
  'Faridun',
  'Farrow',
  'Feeling Lucky',
  'Fractured Lake',
  'Gateway',
  'Genesis Tree',
  'Grasping Orchid',
  'Head',
  'Healing the Land',
  'Hive',
  'Incubator',
  'Kalguuran',
  'King',
  'Kurgal',
  'Lichborn',
  'Matriarch',
  'Megalith',
  'Moment of Zen',
  'Nameless',
  'Overlord',
  'Patriarch',
  'Pinnacle Boss',
  'Precursor',
  'Queen',
  'Royal',
  'Sacred',
  'Seer',
  'Sentr',
  'Serle',
  'Shape the Chains',
  'Silent Cave',
  'Simulacrum',
  'Study the Chains',
  'Swarm',
  'Temple',
  'The Lost',
  'Ulaman',
  'Undead',
  'Unseen',
  'Untainted Paradise',
  'Vaal',
  'Verisium',
  'Viridi',
  'Vruun',
  'Wildwood',
  'Xesht',
  'Xipocado',
  'Zantipi'
]
const secret = new RegExp(`\\b(${TELLS.join('|')})`, 'i')

/** By the English text, for every language: the translated names are too many forms to list. */
export const tells = (english) => secret.test(english)
export const mark = (text, safe) => (safe ? { text, safe } : { text })

export const plain = (text) =>
  text
    .replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
// Not \b, which takes the end of "Invocação" for the word "o".
const UNFINISHED = /(?<!\p{L})(a|by|for|in|nearby|of|the|to|da|de|do|em|na|no|o|por|um|uma)$/u
/** One line of the game is one effect; a line cut only to fit the game's box is put together. */
export function linesOf(texts) {
  const lines = []
  for (const line of texts
    .flatMap((text) => text.split(/\r?\n/))
    .map(plain)
    .filter(Boolean)) {
    if (lines.length > 0 && (/^\p{Ll}/u.test(line) || UNFINISHED.test(lines.at(-1)))) {
      lines.push(`${lines.pop()} ${line}`)
    } else {
      lines.push(line)
    }
  }
  return lines
}
