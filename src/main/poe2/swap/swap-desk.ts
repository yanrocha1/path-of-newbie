import {
  savedSelection,
  treeIn,
  type Poe2Build,
  type Poe2TreeVersion
} from '../../../shared/poe2/build'
import { uncountedRewards } from '../../../shared/poe2/build/campaign-rewards'
import type { Poe2EnginePhaseSnapshot } from '../../../shared/poe2/engine'
import type { SwapAnswer, SwapCard, SwapRefusal, SwapRequest } from '../../../shared/poe2/swap'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { Poe2BuildStore } from '../build/build-store'
import { parsePob2Xml } from '../build/pob-parser'
import { defaultPhaseFromBuild } from '../engine/pob-engine-summary-sync'
import { fingerprintXml } from '../engine/pob-engine-xml'
import { feelOf } from '../plan/plan-feel'
import { stoppersAmong, type SupportGems } from './support-gems'
import type { SwapEngine } from './swap-engine'
import { SwapHistory } from './swap-history'
import { summariseBuild } from '../../../shared/poe2/build/build-summary'
import { comparedNumbers, feltGain, sameReading } from './swap-numbers'
import { alsoLeaving, planSwap, type Refused } from './swap-plan'
import { inOrder, worseNumbers } from './swap-watch'
import { swappedXml } from './swap-xml'

const MOST_WAITING = 20

export type NextBuild = {
  readonly card: SwapCard
  /** The build it was calculated on, and the one it makes. */
  readonly xml: string
  readonly next: { readonly xml: string; readonly build: Poe2Build }
  readonly reading: Poe2EnginePhaseSnapshot
}

export type SwapDeskParts = {
  readonly store: Poe2BuildStore
  readonly engine: SwapEngine
  readonly readSupports: () => Promise<SupportGems>
  readonly readTree: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
}

const keyOf = (build: Poe2Build): string | null => summariseBuild(build)?.key ?? null

const refuse = (reason: SwapRefusal): SwapAnswer => ({ status: 'refused', reason })
const refusedAs = ({ reason, name }: Refused): SwapAnswer => ({
  status: 'refused',
  reason,
  ...(name === undefined ? {} : { name })
})

/** Calculates, saves and takes back the swaps the conversation suggests. A name in a suggestion is
 *  only looked for: what is written comes from the engine's lists and from the person's own item. */
export class SwapDesk {
  private readonly parts: SwapDeskParts
  private readonly history: SwapHistory
  private readonly waiting = new Map<string, NextBuild>()
  private lastTurn: Promise<unknown> = Promise.resolve()

  constructor(parts: SwapDeskParts) {
    this.parts = parts
    this.history = new SwapHistory(() => parts.store.folder())
    parts.store.subscribe((build) => {
      if (!build) {
        this.waiting.clear()
        void this.inTurn(() => this.history.clear()).catch((error: unknown) => {
          console.error('[poe2] the earlier builds were not removed', error)
        })
      }
    })
  }

  check(request: SwapRequest): Promise<SwapAnswer> {
    return this.inTurn(async () => {
      const current = await this.current()
      if (!current) {
        return refuse('no-build')
      }
      return (
        (await this.accepted(request.id, current)) ??
        (request.calculate ? this.calculate(request, current) : refuse('not-kept'))
      )
    })
  }

  accept(id: string): Promise<SwapAnswer> {
    return this.inTurn(async () => {
      const waiting = this.waiting.get(id)
      if (!waiting) {
        return refuse('stale')
      }
      const { points } = waiting.card
      return points && points.attributes > 0 && !points.attribute
        ? refuse('attribute-missing')
        : this.save(id, waiting)
    })
  }

  /** The same for a build made elsewhere: read once more from its text, and only then saved. */
  take(id: string, made: NextBuild): Promise<SwapAnswer> {
    return this.inTurn(() => this.save(id, made))
  }

  /** The swaps that made the build with this text, newest first. `folder`: of another build. */
  async behind(
    xml: string,
    folder?: string
  ): Promise<readonly { readonly id: string; readonly canUndo: boolean }[]> {
    return (await this.history.behind(xml, folder)).map(({ id, earlier }) => ({
      id,
      canUndo: earlier !== null
    }))
  }

  /** The swaps in the build as it is now, newest first. */
  async acceptedNow(): Promise<readonly { readonly id: string; readonly card: SwapCard }[]> {
    const xml = await this.parts.store.getCurrentXml()
    return xml ? this.history.behind(xml) : []
  }

  private async save(id: string, { card, xml, next, reading }: NextBuild): Promise<SwapAnswer> {
    const current = await this.current()
    if (current?.xml !== xml) {
      return refuse('stale')
    }
    const again = await this.parts.engine.read(xml, next.xml, defaultPhaseFromBuild(next.build))
    if ('reason' in again) {
      return refuse(again.reason)
    }
    if (!sameReading(reading.stats, again.stats)) {
      return refuse('numbers-differ')
    }
    const kept = { id, card, after: fingerprintXml(next.xml) }
    try {
      const written = await this.parts.store.saveOver(xml, next.build, next.xml, () =>
        this.history.keep(kept, { xml, build: current.build })
      )
      return written
        ? { status: 'accepted', card, undo: 'ready', build: keyOf(next.build) }
        : refuse('stale')
    } catch {
      return refuse('not-saved')
    }
  }

  undo(id: string): Promise<SwapAnswer> {
    return this.inTurn(async () => {
      const xml = await this.parts.store.getCurrentXml()
      const [newest] = xml ? await this.history.behind(xml) : []
      if (!xml || newest?.id !== id) {
        return refuse('changed-since')
      }
      const { earlier, card } = newest
      if (!earlier) {
        return refuse('too-old')
      }
      try {
        const written = await this.parts.store.saveOver(xml, earlier.build, earlier.xml)
        return written
          ? { status: 'undone', card, build: keyOf(earlier.build) }
          : refuse('changed-since')
      } catch {
        return refuse('not-saved')
      }
    })
  }

  private async current(): Promise<{ readonly xml: string; readonly build: Poe2Build } | null> {
    const saved = await this.parts.store.getSaved()
    return saved?.xml ? { build: saved.build, xml: saved.xml } : null
  }

  private async accepted(
    id: string,
    { xml, build }: { readonly xml: string; readonly build: Poe2Build }
  ): Promise<SwapAnswer | null> {
    const behind = await this.history.behind(xml)
    const at = behind.findIndex((kept) => kept.id === id)
    const kept = behind[at]
    return kept
      ? {
          status: 'accepted',
          card: kept.card,
          build: keyOf(build),
          undo: !kept.earlier ? 'too-old' : at === 0 ? 'ready' : 'newer-first'
        }
      : null
  }

  private async calculate(
    request: SwapRequest,
    { xml, build }: { readonly xml: string; readonly build: Poe2Build }
  ): Promise<SwapAnswer> {
    this.waiting.delete(request.id)
    const { engine } = this.parts
    const spec = treeIn(build, savedSelection(build).treeIndex)
    const supports: SupportGems =
      request.suggestion.kind === 'support' ? await this.parts.readSupports() : new Map()
    const plan = planSwap(
      {
        xml,
        build,
        supports,
        tree:
          request.suggestion.kind === 'point' && spec
            ? await this.parts.readTree(spec.treeVersion)
            : null
      },
      request
    )
    if ('reason' in plan) {
      return refusedAs(plan)
    }
    const phase = defaultPhaseFromBuild(build)
    const measured = await engine.measure(xml, phase, plan)
    if ('reason' in measured) {
      return refuse(measured.reason)
    }
    const { before, unseen } = measured
    const edit = plan.edit(before, measured.after)
    if (!edit) {
      return refuse('wrong-place')
    }
    const swapped = (reading: Poe2EnginePhaseSnapshot): NextBuild['next'] => {
      const text = swappedXml(xml, edit, reading.stats)
      return { xml: text, build: parsePob2Xml(text, build.source) }
    }
    let after = measured.after
    let watchedAfter = measured.watched?.after ?? null
    let next: NextBuild['next']
    try {
      next = swapped(after)
      const { points } = plan.card
      if (points?.attribute && points.attribute !== 'str') {
        // The engine's swap gives every attribute point Strength; another choice is read from the text.
        const chosen = await engine.readWatched(xml, next.xml, phase)
        if ('reason' in chosen) {
          return refuse(chosen.reason)
        }
        after = chosen.reading
        watchedAfter = chosen.watched
        next = swapped(after)
      }
    } catch {
      return refuse('build-not-supported')
    }
    const watchedBefore = measured.watched?.before ?? null
    // The same signs as in a step of a plan.
    const feel = feelOf(
      {
        supports: plan.supports ?? [],
        pieces: [],
        changes: { gems: [] },
        gain: feltGain(
          { stats: before.stats, watched: watchedBefore },
          { stats: after.stats, watched: watchedAfter }
        )
      },
      {
        gainBefore: null,
        before: watchedBefore?.now ?? {},
        after: watchedAfter?.now ?? {},
        mainGroup: before.stats.phase.mainSocketGroup,
        stoppers: stoppersAmong(supports.values())
      }
    )
    const card: SwapCard = {
      ...plan.card,
      out: [...plan.card.out, ...alsoLeaving(build, edit)],
      ...comparedNumbers(before.stats, after.stats, plan.counts),
      manaCost: unseen.manaCost,
      worse:
        watchedBefore && watchedAfter
          ? inOrder([
              ...worseNumbers(watchedBefore, watchedAfter, before.stats.phase.mainSkill),
              ...measured.own
            ])
          : null,
      feel: [...feel].map(([sign, by]) => ({ sign, by })),
      rewardsUncounted: uncountedRewards(next.build, savedSelection(next.build)),
      chaosImmune: watchedAfter?.chaosImmune ?? false,
      unread: unseen.unread.flatMap((side) => plan.card[side].map(({ name }) => name))
    }
    this.waiting.set(request.id, { card, xml, next, reading: after })
    const [oldest] = this.waiting.keys()
    if (this.waiting.size > MOST_WAITING && oldest !== undefined) {
      this.waiting.delete(oldest)
    }
    return { status: 'ready', card, build: keyOf(build) }
  }

  /** One at a time, whole: two answers must not write over each other. */
  private inTurn<T>(task: () => Promise<T>): Promise<T> {
    const turn = this.lastTurn.then(task, task)
    this.lastTurn = turn
    return turn
  }
}
