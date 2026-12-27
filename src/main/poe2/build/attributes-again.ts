import {
  attributeOfPoint,
  POINT_ATTRIBUTES,
  type Poe2Build,
  type PointAttribute
} from '../../../shared/poe2/build'
import { numbersIn, one, OVERRIDES } from '../swap/swap-xml'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  setAttribute,
  xmlPlaces,
  type XmlEdit
} from '../swap/xml-places'
import { joinedParts, type PartFile } from './part-files'
import { buildOfPlanner } from './planner-build'
import { readPlannerFile, type PlannerFile } from './planner-file'
import type { PlannerGameData } from './planner-game-data'
import { pointsOf } from './planner-points'
import { isAt, levelsHeld } from './planner-stages'
import { parsePob2Xml } from './pob-parser'

type Span = { readonly from: number; readonly to: number }
type Given = Span & { readonly node: number; readonly attribute: PointAttribute | null }

const OLD_COLOURS: Readonly<Record<string, PointAttribute>> = {
  '200,103,110': 'str',
  '134,189,163': 'dex',
  '162,207,251': 'int'
}
const OLD_WORDS = { str: /\bstrength\b/i, dex: /\bdexterity\b/i, int: /\bintelligence\b/i }

/** How the app read a note until 0.6.0. Only to tell what that reading put in a kept build from what the
 *  person chose there: never change it. */
function attributeBefore(note: string): PointAttribute | null {
  const colours = [...note.matchAll(/<rgb\(([\d, ]{5,20})\)>/g)].map(([, rgb = '']) =>
    rgb.replaceAll(' ', '')
  )
  const [colour, ...others] = new Set(colours)
  if (colour && others.length === 0 && Object.hasOwn(OLD_COLOURS, colour)) {
    return OLD_COLOURS[colour] ?? null
  }
  const said = POINT_ATTRIBUTES.filter((name) => OLD_WORDS[name].test(note))
  return said.length === 1 ? (said[0] ?? null) : null
}

function givenBefore({ passives }: PlannerFile, game: PlannerGameData): Given[] {
  const byPlace = new Map<string, Given[]>()
  for (const passive of passives.toSorted((a, b) => a.from - b.from)) {
    const node = game.nodes.get(passive.id)
    if (!node?.isAttribute) {
      continue
    }
    const key = `${node.id}:${passive.weaponSet}`
    const stays = byPlace.get(key) ?? []
    const last = stays.at(-1)
    const attribute = attributeBefore(passive.note)
    const isChanged =
      attribute !== null &&
      last?.attribute != null &&
      last.attribute !== attribute &&
      passive.from > last.to
    if (last && passive.from <= last.to + 1 && !isChanged) {
      stays[stays.length - 1] = {
        ...last,
        to: Math.max(last.to, passive.to),
        attribute: attribute ?? last.attribute
      }
    } else {
      stays.push({ node: node.id, from: passive.from, to: passive.to, attribute })
    }
    byPlace.set(key, stays)
  }
  return [...byPlace.values()].flat()
}

const choicesAt = (given: readonly Given[], level: number) => {
  const there = given.filter((stay) => isAt(stay, level))
  return (node: number): PointAttribute | null =>
    POINT_ATTRIBUTES.find((name) =>
      there.some((stay) => stay.node === node && stay.attribute === name)
    ) ?? null
}

export type KeptText = { readonly xml: string; readonly build: Poe2Build | null }

const STAGE = /^Level \d+-(\d+)$/

/** Puts the right attribute in a text made of these files, by an older reading of their notes. A choice
 *  that is not the one of that reading is the person's own, and stays. The rest is not touched, and
 *  neither is a text that is already right. */
export function attributesAgain(
  files: readonly PartFile[],
  game: PlannerGameData
): (kept: KeptText) => KeptText {
  const { file } = joinedParts(files)
  const { points } = pointsOf(file, game)
  const before = givenBefore(file, game)
  const attributesUnsaid = points.filter((point) => point.isAttribute && !point.attribute).length
  return (kept) => {
    const { xml, build } = kept
    const tree = one(xmlPlaces(xml), 'Tree')
    const edits = (tree ? childrenOf(tree, 'Spec') : []).flatMap((spec): XmlEdit[] => {
      const until = Number(STAGE.exec(attributeOf(xml, spec, 'title') ?? '')?.[1])
      if (!until) {
        return []
      }
      const { points: level } = levelsHeld(file, until)
      const [was, is] = [before, points].map((given) => choicesAt(given, level)) as [
        ReturnType<typeof choicesAt>,
        ReturnType<typeof choicesAt>
      ]
      const overrides = one(spec, 'Overrides')
      const override = overrides && one(overrides, 'AttributeOverride')
      const listed = (name: PointAttribute): number[] =>
        numbersIn(override ? attributeOf(xml, override, OVERRIDES[name]) : null)
      const today = { str: listed('str'), dex: listed('dex'), int: listed('int') }
      const right = new Map<number, PointAttribute | null>()
      let isRight = true
      const nodes = numbersIn(attributeOf(xml, spec, 'nodes'))
      for (const node of new Set([...nodes, ...Object.values(today).flat()])) {
        const now = attributeOfPoint(today, node)
        const isOurs = nodes.includes(node) && now === was(node)
        right.set(node, isOurs ? is(node) : now)
        isRight &&= right.get(node) === now
      }
      if (isRight) {
        return []
      }
      const lists = POINT_ATTRIBUTES.map((name) => {
        const ids = [...right].flatMap(([node, attribute]) => (attribute === name ? [node] : []))
        return [OVERRIDES[name], ids.join(',')] as const
      })
      if (override) {
        return lists.map(([name, ids]) => setAttribute(xml, override, name, ids))
      }
      const element = `<AttributeOverride ${lists.map(([name, ids]) => `${name}="${ids}"`).join(' ')}/>`
      return [
        overrides
          ? appendChild(xml, overrides, element)
          : appendChild(xml, spec, `<Overrides>${element}</Overrides>`)
      ]
    })
    if (edits.length === 0) {
      return kept
    }
    const next = applyEdits(xml, edits)
    if (!build) {
      return { xml: next, build }
    }
    const read = parsePob2Xml(next, build.source).sets.trees
    const { source, sets } = build
    return {
      xml: next,
      build: {
        ...build,
        source:
          source.kind === 'planner'
            ? { ...source, plan: { ...source.plan, attributesUnsaid } }
            : source,
        sets: {
          ...sets,
          trees: sets.trees.map((one, at) => ({
            ...one,
            attributeOverrides: read[at]?.attributeOverrides ?? one.attributeOverrides
          }))
        }
      }
    }
  }
}

const withoutChoices = (xml: string): string => xml.replace(/<AttributeOverride\b[^>]*>/g, '')

/** Tells whether a kept text was made of this file, by whichever reading of its notes. */
export function madeOfText(text: string, game: PlannerGameData): (xml: string) => boolean {
  try {
    const made = withoutChoices(buildOfPlanner(readPlannerFile(text), game).xml)
    return (xml) => withoutChoices(xml) === made
  } catch {
    return () => false
  }
}
