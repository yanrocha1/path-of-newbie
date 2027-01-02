import type { Poe2KeptBuild } from '../../../shared/poe2/build'
import { selectionAtLevel } from '../../../shared/poe2/build/phases'
import {
  headOfItem,
  levelAsked,
  type CopiedHead,
  type CopiedOther,
  type CopiedServes
} from '../../../shared/poe2/copied-item'
import { sameOne } from '../../../shared/poe2/copied-item/same-one'
import { leftAt } from '../../../shared/poe2/leveling/person-rewards'
import {
  characterOfBuild,
  classOfBuild,
  placesFor,
  type LiveOption,
  type OwnSlot
} from '../../../shared/poe2/live'
import { baseClassOf } from '../../../shared/poe2/live/game-class-names'
import { unreadableText } from '../../../shared/poe2/upgrades'
import type { SavedBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'
import { copiedResult } from '../copied-item/copied-result'
import { placesCompared } from '../copied-item/judged-place'
import { holdsKind } from '../copied-item/unidentified-known'
import type { Patience } from '../engine/pob-engine-loan'
import type { PobEngineService } from '../engine/pob-engine-service'
import type { LiveDesk } from './live-desk-type'
import { measureAside, type MeasuredAside } from './measure-aside'
import { stageOf } from './own-of-played'
import { withLent, type OwnForCopied } from './own-copied'
import type { ownPieces } from './own-pieces'
import { ownerOfBuild } from './piece-piles'
import { rivalOf } from '../leveling/marks-by-person'
import type { Played } from './played'
import type { RewardsOf } from './rewards-known'

/** Each one is a build to load: more of them would only take longer to say nothing. */
const MOST_BUILDS = 3
const NOT_TRIED: readonly CopiedHead['kind'][] = ['lifeFlask', 'manaFlask', 'charm']

export type OtherBuilds = {
  /** The builds the item may be tried in, by what is known without opening any. Empty when there is
   *  nothing to try. */
  readonly among: (text: string) => Promise<readonly CopiedOther[]>
  /** The first of them it serves. Nobody waits for it: any copied item goes before. */
  readonly find: (text: string, patience: Patience) => Promise<CopiedServes | null>
}

type Candidate = {
  readonly kept: Poe2KeptBuild
  /** The one of the game known to play it. */
  readonly character: LiveOption | null
  readonly said: CopiedOther
}

const ATTRIBUTES = ['Str', 'Dex', 'Int'] as const

/** What the item asks for and even the finished build does not reach. */
function lacksAttribute(text: string, { build }: SavedBuild): boolean {
  const asked = /^Requires: .*$/m.exec(text)?.[0] ?? ''
  const { stats } = build.savedFileStats
  return ATTRIBUTES.some((name) => {
    const needs = Number(new RegExp(`(\\d+)[^,\\d]*\\b${name}\\b`).exec(asked)?.[1] ?? 0)
    const has = stats[name]
    return has !== undefined && needs > has
  })
}

const percentOf = (was = 0, is = 0): number => (was > 0 ? Math.round((is / was - 1) * 100) : 0)

function gainIn({ judged, numbers }: MeasuredAside['piece']): CopiedServes['gain'] {
  // Of the other weapon set, the number is of a skill, and the line has no room to name one.
  if (!numbers || judged.places[0]?.otherSetSkill) {
    return null
  }
  const { before, after, minion, damageSkill = null } = numbers
  const hits = minion ? 'hits' : 'damage'
  const damage = percentOf(before[hits], after[hits])
  const life = percentOf(before.toughness, after.toughness)
  return damage >= 1 && damageSkill === null
    ? { what: 'damage', percent: damage }
    : life >= 1
      ? { what: 'effectiveLife', percent: life }
      : null
}

export function otherBuilds(of: {
  readonly store: Pick<Poe2BuildStore, 'listKept' | 'openKept'>
  readonly service: Pick<PobEngineService, 'borrowAside'>
  readonly desk: Pick<LiveDesk, 'state' | 'pointsOf' | 'campaignOf'>
  readonly played: () => Promise<Played>
  readonly pieces: Pick<ReturnType<typeof ownPieces>, 'textsOf'>
  readonly rewardsOf: RewardsOf
  /** Another build was in the engine. */
  readonly measured: () => void
}): OtherBuilds {
  const { store, service, desk, played } = of

  /** The last used that are not being played, without those whose level is too low for the item. */
  async function candidates(text: string): Promise<readonly Candidate[]> {
    const { kind } = headOfItem(text)
    if (placesFor(kind).length === 0 || NOT_TRIED.includes(kind) || unreadableText(text) !== null) {
      return []
    }
    const { who, kept: mine } = await played()
    if (who.is === 'which-character' || who.is === 'which-build') {
      return []
    }
    const all = await store.listKept()
    const { characters } = desk.state()
    const inPlay = 'character' in who ? who.character.className : mine && classOfBuild(mine)
    const asks = levelAsked(text) ?? 0
    return all
      .filter(({ id }) => id !== mine?.id)
      .toSorted((a, b) => b.usedAt - a.usedAt)
      .slice(0, MOST_BUILDS)
      .flatMap((kept): Candidate[] => {
        const whose = characterOfBuild(kept.id, all, characters)
        const character =
          (whose?.isKnown && characters.find(({ id }) => id === whose.character)) || null
        const level = character?.level ?? kept.level
        const className = classOfBuild(kept)
        const isAnother =
          className !== null && (className === inPlay || baseClassOf(className) === inPlay)
        return level !== null && asks > level
          ? []
          : [{ kept, character, said: { className, isAnother } }]
      })
  }

  /** Who plays it, as far as the app knows; the build stands in for the rest and says so. */
  async function personOf(
    { kept, character }: Candidate,
    { build, xml }: SavedBuild
  ): Promise<OwnForCopied> {
    const level = character?.level ?? null
    const points = character && desk.pointsOf(character.id)
    const campaign = character ? desk.campaignOf(character.id) : undefined
    const rewards = await of.rewardsOf(
      {
        kept,
        who: character ? { is: 'build', character, build: kept } : { is: 'open' },
        rival:
          character &&
          rivalOf(character.id, kept.id, await store.listKept(), desk.state().characters)
      },
      { character: { level }, ...(campaign && { campaign }) }
    )
    return withLent(build, {
      stage: stageOf(build, level),
      itemSetId: selectionAtLevel(build, level).itemSetId,
      level,
      points: points && { taken: points.taken, all: points.points },
      pieces: await of.pieces.textsOf(character?.id ?? ownerOfBuild(kept.id)),
      rewards: rewards(),
      xml
    })
  }

  /** Where the item would go: against a piece of theirs or, with none there, against what the build has.
   *  An empty place is left out, or anything would look good in it. */
  function placesIn({ build }: SavedBuild, own: OwnForCopied, text: string): readonly OwnSlot[] {
    const places = placesFor(headOfItem(text).kind)
    const mine = places.filter((slot) => own.pieces.some((piece) => piece.slot === slot))
    const slots = build.sets.items.find(({ id }) => id === own.itemSetId)?.slots ?? {}
    return mine.length > 0 ? mine : places.filter((slot) => slots[slot])
  }

  async function serves(
    text: string,
    one: Candidate,
    patience: Patience
  ): Promise<CopiedServes | 'no' | 'no-engine'> {
    const saved = await store.openKept(one.kept.id)
    if (!saved?.xml) {
      return 'no'
    }
    const { kind } = headOfItem(text)
    const own = await personOf(one, saved)
    const holdsIt = own.pieces.some((piece) => headOfItem(piece.text).kind === kind)
    if (
      (!holdsIt && holdsKind(kind, saved.build) === false) ||
      lacksAttribute(text, saved) ||
      own.pieces.some((piece) => sameOne(piece.text, text))
    ) {
      return 'no'
    }
    const places = placesIn(saved, own, text)
    if (places.length === 0) {
      return 'no'
    }
    const found = await measureAside(service, { text, own, places, patience })
    of.measured()
    if (!found || 'reason' in found) {
      return found?.reason === 'low-memory' || found?.reason === 'engine-disabled'
        ? 'no-engine'
        : 'no'
    }
    const { piece, isWhole } = found
    const [best] = piece.judged.places
    const { answer, needs } = copiedResult(
      { status: 'calculated', phaseKey: '', values: piece },
      saved.build,
      // What the game wrote of who can use it is of the character in play.
      { ...headOfItem(text), unusable: false },
      [],
      [],
      own.level,
      own.rewards && leftAt(own.rewards, own.level)
    )
    const unknown = piece.numbers?.unknownPlaces ?? []
    const isSure = best?.out && !placesCompared(best).some((slot) => unknown.includes(slot))
    return answer === 'better' && needs.length === 0 && isSure
      ? { ...one.said, gain: gainIn(piece), ready: own.lent === true || !isWhole }
      : 'no'
  }

  return {
    among: async (text) => (await candidates(text)).map(({ said }) => said),
    find: async (text, patience) => {
      for (const one of await candidates(text)) {
        if (patience.signal.aborted) {
          return null
        }
        const found = await serves(text, one, patience)
        if (found === 'no-engine') {
          return null
        }
        if (found !== 'no') {
          return found
        }
      }
      return null
    }
  }
}
