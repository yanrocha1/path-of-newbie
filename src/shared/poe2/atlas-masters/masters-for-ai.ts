import { textWithin } from '../atlas/atlas-spoilers'
import { plainText } from '../atlas-tools/atlas-words'
import {
  masters,
  nextOption,
  orderOf,
  REFUSED,
  type Master,
  type MasterMarks,
  type MasterOption
} from './atlas-masters'
import { MASTER_LINE, OPTION_WHY } from './masters-words'

const ALL = /\b(?:masters?|mestres?)\b/

const RULES = [
  'Three Atlas masters, each with 12 options in four rows of three and up to 4 points. Each step of their missions gives one point and opens the next row. Only one master counts per map, chosen before opening it; changing the master or an option is free.',
  "The order below comes from guides of version 1.0, not from measuring: say so. Hilda is the fastest to free; Doryani's Stitch the Flesh helps who dies a lot. Guides disagree on which master is the best and on whether two options of the same row can be taken: never claim either.",
  "Doryani's order changes for who hardly dies and runs Waystones with 6 modifiers: Evolutionary Pressure and Improved Calibration before Stitch the Flesh. Who dies leaves Improved Calibration and Disengaged Safeties for later. Waystones with few modifiers give more with Hilda.",
  `The game's log does not save these choices: the marks are the player's own, made in the Atlas tab, under "Mestres" ("Masters"). You cannot mark them. Never tell what happens in the missions.`
]

/** Which masters a search is about; none when it is about the trees. Hidden names never match. */
function mastersAsked(asked: string, spoilers: boolean): readonly Master[] {
  const words = plainText(asked)
  const isNamed = ({ name, options }: Master): boolean =>
    new RegExp(`\\b${plainText(name)}\\b`).test(words) ||
    options.some((option) => {
      const own = plainText(textWithin(option.name, spoilers))
      return own !== '' && words.includes(own)
    })
  const named = masters.filter(isNamed)
  return named.length > 0 ? named : ALL.test(words) ? masters : []
}

function lineOf(option: MasterOption, marks: MasterMarks, spoilers: boolean): string {
  const effects = option.effects.en.map((one) => textWithin(one, spoilers)).filter(Boolean)
  return [
    textWithin(option.name, spoilers) || '(hidden by spoilers)',
    `row ${option.row}`,
    effects.join(' / ') || 'effect hidden from the player too',
    ...(OPTION_WHY[option.id] ? [OPTION_WHY[option.id]!.en] : []),
    ...(marks.placed.includes(option.id) ? ['MARKED'] : []),
    ...(marks.options[option.id] === REFUSED ? ['the player could not take it'] : [])
  ].join(' | ')
}

/** What `find_atlas_points` answers of the masters; null when the search is not about them. */
export function mastersTold(asked: string, marks: MasterMarks, spoilers: boolean): string | null {
  const about = mastersAsked(asked, spoilers)
  if (about.length === 0) {
    return null
  }
  return [
    ...RULES,
    ...about.flatMap((master) => {
      const order = orderOf(master, marks)
      const next = nextOption(master, marks)
      const others = master.options.filter((one) => !order.includes(one))
      return [
        `${master.name} (panel "${master.panel}"). ${MASTER_LINE[master.id].en}`,
        ...order.map((one, at) => `${at + 1}. ${lineOf(one, marks, spoilers)}`),
        next
          ? `Next: ${next.option.name.text}${next.instead ? `. If the game takes only one of row ${next.option.row}: ${next.instead.option?.name.text ?? 'nothing else of the list'}` : ''}`
          : 'Nothing left of these four.',
        // The others only for who asks for one master: they are not recommended.
        ...(about.length === 1
          ? [
              'The other eight, outside the list:',
              ...others.map((one) => `- ${lineOf(one, marks, spoilers)}`)
            ]
          : [])
      ]
    })
  ].join('\n')
}
