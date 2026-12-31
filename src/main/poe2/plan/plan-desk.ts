import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2PlanGem } from '../../../shared/poe2/engine'
import { summariseBuild } from '../../../shared/poe2/build/build-summary'
import {
  planOfStep,
  planStepId,
  type PlanDecision,
  type PlanNews,
  type PlanPlace,
  type PlanRequest,
  type PlanStage,
  type PlanState,
  type PlanStop
} from '../../../shared/poe2/plan'
import type { SwapAnswer, SwapRefusal } from '../../../shared/poe2/swap'
import type { Poe2BuildStore } from '../build/build-store'
import { parsePob2Xml } from '../build/pob-parser'
import { defaultPhaseFromBuild } from '../engine/pob-engine-summary-sync'
import { fingerprintXml } from '../engine/pob-engine-xml'
import type { SwapDesk } from '../swap/swap-desk'
import type { PlanEngine, PlanWanted } from './plan-engine'
import { makePlan, PlanStopped } from './plan-making'
import { PlanShelf, type KeptPlan } from './plan-shelf'

export type PlanDeskParts = {
  readonly store: Poe2BuildStore
  readonly swaps: Pick<SwapDesk, 'take' | 'undo' | 'behind'>
  readonly engine: PlanEngine
  readonly onChanged?: (news: PlanNews) => void
}

type Run = {
  readonly id: string
  readonly base: string
  readonly since: number
  readonly abort: AbortController
  /** Where the build it is for keeps its plans, and that build. */
  readonly folder: string
  readonly xml: string
  readonly ended?: (state: PlanState) => void
  stage: PlanStage
}

/** What only the app itself says of a plan: never the AI, nor the window. */
export type PlanByTheApp = Pick<PlanWanted, 'sparePoints' | 'extraSeconds'> & {
  readonly gems?: readonly Poe2PlanGem[]
  readonly ownFirst?: boolean
  /** The points the person has: no step changes one they do not have yet. */
  readonly held?: readonly number[]
  /** Told once, however it ends. */
  readonly ended?: (state: PlanState) => void
}

type Current = { readonly xml: string; readonly build: Poe2Build }

/** Works out one plan at a time and takes its steps one by one. A step is an accepted swap like any
 *  other: the same history says how many are in the build, and gives each one back. */
export class PlanDesk {
  private readonly parts: PlanDeskParts
  /** The plans of each build, by its folder. */
  private readonly shelves = new Map<string, PlanShelf>()
  private run: Run | null = null
  /** Being accepted or undone right now, so not yet, or still, in the build. */
  private deciding: readonly string[] = []
  private decided: Promise<unknown> = Promise.resolve()

  constructor(parts: PlanDeskParts) {
    this.parts = parts
    parts.store.subscribe((build) => {
      this.stop('build-changed')
      void parts.store.folders().then((folders) => {
        // The plans of a build taken out go with it.
        for (const folder of this.shelves.keys()) {
          if (build && !folders.includes(folder)) {
            this.shelves.delete(folder)
          }
        }
      })
      if (!build) {
        const cleared = parts.store.folder().then((folder) => this.shelfOf(folder).clear())
        cleared.catch((error: unknown) => {
          console.error('[poe2] the plans were not removed', error)
        })
      }
    })
  }

  private shelfOf(folder: string): PlanShelf {
    const shelf = this.shelves.get(folder) ?? new PlanShelf(folder)
    this.shelves.set(folder, shelf)
    return shelf
  }

  /** The build on the screens first: a conversation of another one may still be open to read. */
  private async find(id: string): Promise<KeptPlan | null> {
    for (const folder of await this.parts.store.folders()) {
      const kept = await this.shelfOf(folder).find(id)
      if (kept) {
        return kept
      }
    }
    return null
  }

  /** Answers at once; the rest comes as news. Another plan being worked out gives place to it. */
  async start(
    { id, wanted }: PlanRequest,
    { gems, ownFirst, held, ended, ...more }: PlanByTheApp = {}
  ): Promise<PlanState> {
    const [current, folder] = [await this.current(), await this.parts.store.folder()]
    if (!current) {
      const nothing: PlanState = { status: 'stopped', reason: 'no-build' }
      ended?.(nothing)
      return nothing
    }
    if (this.run?.id === id) {
      return this.working(this.run)
    }
    this.stop('cancelled')
    const run: Run = {
      id,
      base: fingerprintXml(current.xml),
      since: Date.now(),
      abort: new AbortController(),
      folder,
      xml: current.xml,
      ended,
      stage: 'searching'
    }
    this.run = run
    this.keep(run, { stopped: null })
    const phase = defaultPhaseFromBuild(current.build)
    void makePlan(
      this.parts.engine,
      current,
      phase,
      { ...wanted, ...more },
      {
        signal: run.abort.signal,
        gems,
        ownFirst,
        held,
        onStage: (stage) => {
          run.stage = stage
          if (this.run === run) {
            this.tell(id, this.working(run))
          }
        }
      }
    ).then(
      (plan) => this.finish(run, { stopped: null, ...plan }),
      (error: unknown) => {
        if (!(error instanceof PlanStopped)) {
          console.error('[poe2] the plan was not worked out', error)
        }
        this.finish(run, { stopped: error instanceof PlanStopped ? error.reason : 'engine-error' })
      }
    )
    return this.working(run)
  }

  /** The build is written before the history of what was accepted: whoever compares them waits. */
  async settled(): Promise<void> {
    await this.decided
  }

  /** The app is closing: what is on the disk already says the search stopped in the middle, and the
   *  error of an engine that closes first must not take its place. */
  close(): void {
    const { run } = this
    this.run = null
    run?.abort.abort()
  }

  cancel(id: string): Promise<PlanState> {
    if (this.run?.id === id) {
      this.stop('cancelled')
    }
    return this.get(id)
  }

  async get(id: string): Promise<PlanState> {
    if (this.run?.id === id) {
      return this.working(this.run)
    }
    const kept = await this.find(id)
    if (!kept) {
      return { status: 'none' }
    }
    if (kept.steps.length === 0) {
      return { status: 'stopped', reason: kept.stopped ?? 'interrupted' }
    }
    const current = await this.current()
    return current ? this.readyState(kept, current) : { status: 'stopped', reason: 'no-build' }
  }

  accept(id: string, step: number): Promise<PlanDecision> {
    return this.decide(id, async (kept, state, current) => {
      const next = kept.steps[step - 1]
      if (state.place !== 'here' || step !== state.taken + 1 || !next) {
        return null
      }
      return this.parts.swaps.take(planStepId(id, step), {
        card: next.card,
        xml: current.xml,
        next: { xml: next.xml, build: parsePob2Xml(next.xml, current.build.source) },
        reading: next.reading
      })
    })
  }

  /** Gives back the last step taken, and only that one. */
  undo(id: string, step: number): Promise<PlanDecision> {
    return this.decide(id, async (_kept, state) =>
      state.place === 'here' && step === state.taken
        ? this.parts.swaps.undo(planStepId(id, step))
        : null
    )
  }

  /** The newest plan of a conversation, for the AI to explain. */
  async newestOf(isOfChat: (id: string) => boolean): Promise<PlanState | null> {
    const shelf = this.shelfOf(await this.parts.store.folder())
    const kept = (await shelf.all()).find(({ id }) => isOfChat(id))
    return kept ? this.get(kept.id) : null
  }

  private async decide(
    id: string,
    act: (
      kept: KeptPlan,
      state: PlanState & { status: 'ready' },
      current: Current
    ) => Promise<SwapAnswer | null>
  ): Promise<PlanDecision> {
    this.deciding = [...this.deciding, id]
    const decision = this.decideNow(id, act)
    this.decided = Promise.allSettled([this.decided, decision])
    try {
      return await decision
    } finally {
      this.deciding = this.deciding.toSpliced(this.deciding.indexOf(id), 1)
    }
  }

  private async decideNow(
    id: string,
    act: (
      kept: KeptPlan,
      state: PlanState & { status: 'ready' },
      current: Current
    ) => Promise<SwapAnswer | null>
  ): Promise<PlanDecision> {
    const [kept, state, current] = [await this.find(id), await this.get(id), await this.current()]
    let refused: SwapRefusal | null = 'not-kept'
    let build: string | null = null
    if (kept && current && state.status === 'ready') {
      const answer = await act(kept, state, current)
      refused = answer === null ? 'stale' : answer.status === 'refused' ? answer.reason : null
      build = answer && 'build' in answer ? answer.build : null
    }
    return { state: await this.get(id), refused, build }
  }

  private async readyState(kept: KeptPlan, { xml, build }: Current): Promise<PlanState> {
    const behind = await this.parts.swaps.behind(xml)
    const ids = kept.steps.map((_, at) => planStepId(kept.id, at + 1))
    const at = behind.findIndex((swap) => ids.includes(swap.id))
    const taken = at === -1 ? 0 : ids.indexOf(behind[at]!.id) + 1
    const isBase = at === -1 && fingerprintXml(xml) === kept.base
    const place: PlanPlace = at === 0 || isBase ? 'here' : at > 0 ? 'newer-first' : 'other-build'
    return {
      status: 'ready',
      steps: kept.steps.map(({ card }) => card),
      taken,
      place,
      canUndo: at === 0 && behind[0]!.canUndo,
      hidden: kept.hidden,
      build: summariseBuild(build)?.key ?? null
    }
  }

  private readonly working = ({ stage, since }: Run): PlanState => ({
    status: 'working',
    stage,
    since
  })

  private stop(reason: PlanStop): void {
    const { run } = this
    if (run) {
      run.abort.abort()
      this.finish(run, { stopped: reason })
    }
  }

  private finish(run: Run, end: Partial<KeptPlan> & Pick<KeptPlan, 'stopped'>): void {
    // The first end counts: a search that was cancelled may still answer.
    if (this.run === run) {
      this.run = null
      this.keep(run, end)
      void this.get(run.id).then((state) => {
        this.tell(run.id, state)
        run.ended?.(state)
      })
    }
  }

  private keep(run: Run, plan: Partial<KeptPlan> & Pick<KeptPlan, 'stopped'>): void {
    this.shelfOf(run.folder)
      .keep({ id: run.id, base: run.base, steps: [], hidden: 0, ...plan }, () =>
        this.readInUse(run)
      )
      .catch((error: unknown) => {
        console.error('[poe2] the plan was not kept on the disk', error)
      })
  }

  /** By the build of the plan, also when another one took its place on the screens meanwhile. */
  private async readInUse({ folder, xml }: Run): Promise<(id: string) => boolean> {
    const current = await this.current()
    const isHere = (await this.parts.store.folder()) === folder
    const behind = await this.parts.swaps.behind((isHere && current?.xml) || xml, folder)
    const plans = new Set(behind.map((swap) => planOfStep(swap.id)))
    return (id) => plans.has(id) || this.deciding.includes(id)
  }

  private tell(id: string, state: PlanState): void {
    this.parts.onChanged?.({ id, state })
  }

  private async current(): Promise<Current | null> {
    const saved = await this.parts.store.getSaved()
    return saved?.xml ? { build: saved.build, xml: saved.xml } : null
  }
}
