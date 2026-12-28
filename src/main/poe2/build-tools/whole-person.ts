import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2PhaseSelection } from '../../../shared/poe2/engine'
import { plainName } from '../../../shared/poe2/build-tools'
import { jewelsOf, onBody } from '../../../shared/poe2/live'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import type { PlannerGameData } from '../build/planner-game-data'
import { parsePob2Xml } from '../build/pob-parser'
import { buildHasSets } from '../../../shared/poe2/live/weapon-sets'
import { treePointsOf } from '../live/said-count'
import { withSets } from '../live/set-costs'
import type { OwnCharacter } from '../live/own-numbers'
import { ownOnlyXml, progressAt } from '../live/own-only-xml'
import { steppedXml } from '../swap/step-xml'
import { plainItemText } from '../swap/swap-plan'
import { one } from '../swap/swap-xml'
import { applyEdits, setAttribute, xmlPlaces } from '../swap/xml-places'

/** The person as the app knows them, with the build they play, which lends its skills. */
export type PersonToMeasure = {
  readonly own: OwnCharacter
  readonly saved: { readonly build: Poe2Build; readonly xml: string }
  readonly stage: Poe2PhaseSelection
  readonly buildName: string
}

export type WholePerson = {
  readonly xml: string
  readonly build: Poe2Build
  readonly isPenaltyUnknown: boolean
  readonly notes: readonly string[]
}

/** One text with their level, their points and the pieces they kept, as "Your numbers" measures them. */
export function wholePerson(
  { own, saved, stage, buildName }: PersonToMeasure,
  game: PlannerGameData,
  withSkills: boolean
): WholePerson {
  const { xml: bare, withoutAscendancy } = ownOnlyXml(
    saved.xml,
    stage,
    own,
    game,
    withSkills,
    own.penalty
  )
  const root = xmlPlaces(bare)
  const place = one(root, 'Build')
  const skills = one(root, 'Skills')
  const levelled = applyEdits(bare, [
    ...(place
      ? [
          setAttribute(bare, place, 'level', String(own.level)),
          setAttribute(bare, place, 'characterLevelAutoMode', 'false')
        ]
      : []),
    ...(withSkills && skills && stage.skillSet
      ? [setAttribute(bare, skills, 'activeSkillSet', String(stage.skillSet))]
      : [])
  ])
  const items = onBody(own.pieces).map(({ slot, text }) => ({ slot, raw: plainItemText(text) }))
  const xml = steppedXml(levelled, UNCHANGED_PLAN, { items, weaponSet: 1 }, [], null)
  const isBetween = progressAt(own.level) === 'unknown'
  const isKnown = own.penalty !== null && own.penalty !== undefined
  const places = onBody(own.pieces).map(({ slot }) => slot)
  const jewels = jewelsOf(own.pieces).length
  return {
    xml,
    build: parsePob2Xml(xml, saved.build.source),
    isPenaltyUnknown: isBetween && !isKnown,
    notes: [
      `Of the player: level ${own.level}, ${buildHasSets(saved.build) ? treePointsOf(own, withSets(own.points, saved.build, own.level, own.enteredAt)) : own.taken.length} passive points and the items kept in ${places.join(', ')}. Every other place counts as empty. ${jewels > 0 ? `Jewels of theirs counted: ${jewels}.` : 'No jewel is counted: they told of none.'}`,
      withSkills
        ? `The skills are those of the build "${plainName(buildName)}" their level allows, not necessarily theirs.`
        : 'The skills of their build would need more Spirit than they have, so no skill is counted.',
      ...(isBetween && isKnown
        ? [
            `By the game's log their elemental resistances lose ${own.penalty} where they are. No reward of the campaign is counted, so the real ones may be a little higher.`
          ]
        : []),
      ...(withoutAscendancy ? ['The points of their ascendancy are not counted.'] : [])
    ]
  }
}
