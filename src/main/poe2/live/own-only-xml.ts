import { classNameId, type ClassNameId } from '../../../shared/poe2/class-names'
import rewards from '../../../shared/poe2/build/campaign-rewards.json'
import { END_RESISTANCE_PENALTY } from '../../../shared/poe2/build/campaign-rewards'
import type { Poe2PhaseSelection } from '../../../shared/poe2/engine'
import { FIRST_AT_THE_END, jewelsOf, type WornPiece } from '../../../shared/poe2/live'
import { baseClassOf } from '../../../shared/poe2/live/game-class-names'
import { gemFor, gemLevelAt, isGemAllowed } from '../build/planner-build'
import type { PlannerGameData } from '../build/planner-game-data'
import { numbersIn, one } from '../swap/swap-xml'
import {
  appendChild,
  applyEdits,
  attributeOf,
  childrenOf,
  endOf,
  setAttribute,
  xmlPlaces,
  type XmlEdit
} from '../swap/xml-places'
import { ownBuildXml, type OwnBuild } from './own-build-xml'
import { jewelledXml } from './own-jewels-xml'
import type { PassivePoints } from './passive-points'

/** Everybody past these levels is before the first penalty, or after the last one. In between the
 *  level does not tell, and nothing else in the game's log does. */
const LAST_BEFORE_PENALTY = 12

export type Progress = 'start' | 'unknown' | 'end'

export const progressAt = (level: number): Progress =>
  level <= LAST_BEFORE_PENALTY ? 'start' : level >= FIRST_AT_THE_END ? 'end' : 'unknown'

/** What the campaign gives to everybody; those that let one choose are not known. */
const { spirit, fire, cold, lightning } = rewards.marks
const REWARDS = [...spirit, ...fire, ...cold, ...lightning]

export type OwnOnly = {
  readonly level: number
  readonly taken: readonly number[]
  readonly className: ClassNameId | null
  readonly points: PassivePoints
  readonly pieces: readonly WornPiece[]
}

/** The saved text with nothing of the build but the skills the person's level allows: no piece, no
 *  jewel but theirs, no choice of its settings. */
export function ownOnlyXml(
  saved: string,
  stage: Poe2PhaseSelection,
  { level, taken, className, points, pieces }: OwnOnly,
  game: PlannerGameData,
  withSkills: boolean,
  /** When it is known and the level alone does not tell it. */
  known: number | null = null
): OwnBuild {
  const progress = progressAt(level)
  const given = progress === 'end' ? REWARDS : []
  const base = className && baseClassOf(className)
  const start = base ? points.startOf.get(base) : undefined
  const own = ownBuildXml(saved, stage, [...new Set([...taken, ...given])], points, [], {
    level,
    worn: pieces,
    ...(start !== undefined && { start })
  })
  const { xml } = own
  const root = xmlPlaces(xml)
  const tree = one(root, 'Tree')
  const spec =
    tree && childrenOf(tree, 'Spec')[Number(attributeOf(xml, tree, 'activeSpec') ?? 1) - 1]
  if (!spec) {
    throw new Error('no such tree')
  }

  const who = [...game.classes.values()].find((known) => classNameId(known.className) === base)
  const starts = new Set(points.startOf.values())
  const nodes = numbersIn(attributeOf(xml, spec, 'nodes'))
  const isElsewhere = start !== undefined && nodes.some((id) => starts.has(id) && id !== start)

  const edits: XmlEdit[] = []
  if (who) {
    edits.push(setAttribute(xml, spec, 'classInternalId', String(who.classInternalId)))
  }
  if (isElsewhere) {
    const mine = [start, ...nodes.filter((id) => !starts.has(id))]
    edits.push(setAttribute(xml, spec, 'nodes', mine.join(',')))
  }
  const drop = (tag: string, within = root): void =>
    childrenOf(within, tag).forEach((place) =>
      edits.push({ from: place.start, to: endOf(place), text: '' })
    )
  drop('Sockets', spec)
  drop('Items')
  drop('Config')
  const skills = one(root, 'Skills')
  if (!withSkills || isElsewhere) {
    drop('Skills')
  } else if (skills) {
    const groups = [skills, ...childrenOf(skills, 'SkillSet')].flatMap((set) =>
      childrenOf(set, 'Skill')
    )
    for (const place of groups.flatMap((group) => childrenOf(group, 'Gem'))) {
      const gem = gemFor(attributeOf(xml, place, 'gemId') ?? '', game)
      if (!gem || !isGemAllowed(gem, level)) {
        edits.push({ from: place.start, to: endOf(place), text: '' })
      } else {
        const said = Number(attributeOf(xml, place, 'level')) || 1
        const most = gemLevelAt(gem, level)
        edits.push(setAttribute(xml, place, 'level', String(Math.min(said, most))))
      }
    }
  }
  const lost = progress === 'unknown' && known !== null ? known : END_RESISTANCE_PENALTY
  const penalty = progress === 'start' ? 0 : -lost
  edits.push(
    appendChild(
      xml,
      root,
      `<Items activeItemSet="1"><ItemSet id="1"/></Items><Config activeConfigSet="1"><ConfigSet id="1" title="Default"><Input name="resistancePenalty" number="${penalty}"/></ConfigSet></Config>${
        !withSkills || isElsewhere ? '<Skills activeSkillSet="1"><SkillSet id="1"/></Skills>' : ''
      }`
    )
  )
  const bare = applyEdits(xml, edits)
  const jewels = jewelsOf(pieces)
  return { ...own, xml: jewels.length > 0 ? jewelledXml(bare, jewels) : bare }
}
