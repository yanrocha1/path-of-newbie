import type { ImproveStage, ImproveState, ImproveStep } from '../../../shared/poe2/improve'
import { stepsAtLevel } from '../../../shared/poe2/improve/steps-at-level'
import type { PlanGoal, PlanState } from '../../../shared/poe2/plan'
import type { SavedBuild } from '../build/build-files'
import type { Poe2BuildStore } from '../build/build-store'
import { fingerprintXml } from '../engine/pob-engine-xml'
import type { PlanByTheApp, PlanDesk } from '../plan/plan-desk'
import type { ImproveEngine, ImproveSubject } from './improve-engine'
import { findImprovements, NotMeasured, type ImproveSteps } from './improve-run'
import { improveShelf, type KeptImprove } from './improve-shelf'

export type ImproveDeskParts = {
  readonly store: Pick<Poe2BuildStore, 'getSaved' | 'folder' | 'subscribe'>
  readonly plans: Pick<PlanDesk, 'start' | 'cancel' | 'get' | 'settled'>
  readonly engine: ImproveEngine
  readonly onChanged: (state: ImproveState) => void
}

/** Its level says the stage too. */
type Whose = Pick<ImproveSubject, 'key' | 'who' | 'saidLevel' | 'unknown'>

type Run = {
  readonly folder: string
  readonly base: string
  readonly abort: AbortController
  readonly since: number
  /** Null until the engine says whom it is for. */
  whose: Whose | null
  levelNow: number | null
  /** Pieces copied meanwhile only leave fewer to copy. */
  toCopy: Pick<ImproveSubject, 'unknown' | 'bare'>
  plan: string | null
  stage: ImproveStage
  so: ImproveSteps
}

/** Works out one answer at a time and keeps the last one of each build, for as long as the build and
 *  the pieces are those. A step accepted from it changes the build, and does not end it. */
export class ImproveDesk {
  private run: Run | null = null
  private plansMade = 0

  constructor(private readonly parts: ImproveDeskParts) {
    parts.store.subscribe(() => this.look())
  }

  async start(): Promise<ImproveState> {
    const [saved, folder] = [await this.parts.store.getSaved(), await this.parts.store.folder()]
    if (!saved?.xml) {
      return { status: 'none' }
    }
    if (this.run) {
      return working(this.run)
    }
    const run: Run = {
      folder,
      base: fingerprintXml(saved.xml),
      abort: new AbortController(),
      since: Date.now(),
      whose: null,
      levelNow: null,
      toCopy: { unknown: [], bare: [] },
      plan: null,
      stage: 'broken',
      so: { steps: [], about: null }
    }
    this.run = run
    void this.work(run, saved)
    return working(run)
  }

  /** What was found so far stays. */
  async stop(): Promise<ImproveState> {
    const { run } = this
    if (run) {
      await this.end(run, true)
    }
    return this.get()
  }

  close(): void {
    this.run?.abort.abort()
    this.run = null
  }

  async get(): Promise<ImproveState> {
    const kept = this.run ? null : await this.kept()
    // A search may have begun while the files were read.
    return this.run ? working(this.run) : (kept ?? this.kept())
  }

  private async kept(): Promise<ImproveState> {
    const saved = await this.parts.store.getSaved()
    const kept = saved?.xml ? await improveShelf.read(await this.parts.store.folder()) : null
    if (!saved?.xml || !kept) {
      return { status: 'none' }
    }
    if (kept === 'old') {
      return { status: 'changed', isOld: true }
    }
    const subject = await this.parts.engine.who(saved)
    // Another character has nothing to do with these: they come back with the one they are of.
    if (kept.who !== subject.who) {
      return { status: 'none' }
    }
    const plan = kept.plan ? await this.parts.plans.get(kept.plan) : null
    if (!isOfBuild(kept, saved.xml, plan)) {
      return { status: 'changed' }
    }
    const wasWithout = kept.about.withoutPieces === true
    return isSamePerson({ key: kept.pieces, isWithout: wasWithout }, subject)
      ? {
          status: 'ready',
          stopped: kept.stopped,
          ...(kept.board && { pieces: kept.board }),
          about: kept.about,
          ...ofLevel(
            stillToCopy(kept.steps, subject).map((step) =>
              isDone(step, plan, subject) ? { ...step, done: true } : step
            ),
            kept.about.level,
            subject.saidLevel
          )
        }
      : wasWithout && subject.unknown.length === 0
        ? { status: 'changed', knowsPieces: true }
        : { status: 'changed' }
  }

  /** The build, the pieces or a point may be others now. */
  look(): void {
    this.lookNow().catch((error: unknown) => {
      console.error('[poe2] what to improve was not looked at again', error)
    })
  }

  private async lookNow(): Promise<void> {
    await this.parts.plans.settled()
    const { run } = this
    if (run) {
      const saved = await this.parts.store.getSaved()
      const isSame =
        (await this.parts.store.folder()) === run.folder &&
        saved?.xml &&
        fingerprintXml(saved.xml) === run.base &&
        (await this.isStill(run, saved))
      if (isSame || this.run !== run) {
        return
      }
      // A step accepted before the last ones were ready: those found are still good.
      await this.end(run, true)
    }
    this.parts.onChanged(await this.get())
  }

  /** Whether the search is still for who plays. Another level does not end it: the steps say so. */
  private async isStill(run: Run, saved: SavedBuild): Promise<boolean> {
    if (!run.whose) {
      return true
    }
    const { whose } = run
    const now = await this.parts.engine.who(saved)
    const isWithout = whose.unknown.length > 0
    if (now.who !== whose.who || !isSamePerson({ key: whose.key, isWithout }, now)) {
      return false
    }
    const isNews =
      run.levelNow !== now.saidLevel ||
      run.toCopy.unknown.join() !== now.unknown.join() ||
      run.toCopy.bare.join() !== now.bare.join()
    if (this.run === run && isNews) {
      run.levelNow = now.saidLevel
      run.toCopy = now
      this.parts.onChanged(working(run))
    }
    return true
  }

  private async work(run: Run, saved: SavedBuild): Promise<void> {
    try {
      const subject = await this.parts.engine.who(saved)
      run.whose = subject
      run.levelNow = subject.saidLevel
      run.toCopy = subject
      run.abort.signal.throwIfAborted()
      run.so = await findImprovements({
        engine: this.parts.engine,
        subject,
        signal: run.abort.signal,
        plan: (goal, more) => this.plan(run, goal, more),
        tell: (stage, so) => {
          if (this.run === run) {
            run.stage = stage
            run.so = so
            this.parts.onChanged(working(run))
          }
        }
      })
      if (this.run === run) {
        await this.end(run, false)
        this.parts.onChanged(await this.get())
      }
    } catch (error) {
      if (this.run !== run) {
        return
      }
      this.run = null
      if (!(error instanceof NotMeasured)) {
        console.error('[poe2] what to improve was not worked out', error)
      }
      const reason = error instanceof NotMeasured ? error.reason : 'engine-error'
      this.parts.onChanged({ status: 'failed', reason })
    }
  }

  private plan(
    run: Run,
    goal: PlanGoal,
    more: PlanByTheApp
  ): Promise<{ id: string; state: PlanState }> {
    this.plansMade += 1
    const id = `improve/${run.since}-${this.plansMade}`
    run.plan = id
    return new Promise((resolve, reject) => {
      this.parts.plans
        .start(
          { id, wanted: { kind: 'plan', goal, anoint: false } },
          { ...more, ended: (state) => resolve({ id, state }) }
        )
        .catch(reject)
    })
  }

  private async end(run: Run, stopped: boolean): Promise<void> {
    const { folder, base, whose, so } = run
    const plan = so.steps.some(({ kind }) => kind === 'plan') ? run.plan : null
    const kept: KeptImprove | null =
      so.about && whose
        ? {
            version: 2,
            base,
            pieces: whose.key,
            who: whose.who,
            plan,
            stopped,
            steps: so.steps,
            about: so.about,
            ...(so.pieces && { board: so.pieces })
          }
        : null
    if (kept) {
      await improveShelf.keep(folder, kept)
    }
    if (this.run === run) {
      this.run = null
    }
    run.abort.abort()
    if (stopped && run.plan) {
      await this.parts.plans.cancel(run.plan)
    }
  }
}

/** While the app does not know them all, one piece more only leaves fewer to copy. */
const isSamePerson = (
  was: { readonly key: string; readonly isWithout: boolean },
  { key, unknown }: ImproveSubject
): boolean => was.isWithout === unknown.length > 0 && (was.isWithout || was.key === key)

/** With the body known, the flasks said to be empty since then are not asked for either. */
const stillToCopy = (
  steps: readonly ImproveStep[],
  { unknown, bare }: Pick<ImproveSubject, 'unknown' | 'bare'>
): readonly ImproveStep[] =>
  steps.map((step) => {
    if (step.kind !== 'copy') {
      return step
    }
    const slots = unknown.length > 0 ? unknown : step.slots.filter((slot) => !bare.includes(slot))
    return slots.length > 0 ? { ...step, slots } : { ...step, done: true }
  })

/** A step shows once it is whole: its table coming later would push the buttons away from the click. */
const working = ({ stage, since, so, whose, levelNow, toCopy }: Run): ImproveState => ({
  status: 'working',
  stage,
  since,
  about: so.whole === 0 ? null : so.about,
  ...(so.pieces && { pieces: so.pieces }),
  ...ofLevel(stillToCopy(so.steps.slice(0, so.whole), toCopy), whose?.saidLevel ?? null, levelNow)
})

const ofLevel = (
  steps: readonly ImproveStep[],
  foundAt: number | null,
  levelNow: number | null
): Pick<ImproveState & { status: 'ready' }, 'steps' | 'levelNow'> =>
  foundAt === levelNow ? { steps } : { steps: stepsAtLevel(steps, levelNow), levelNow }

const isOfBuild = (kept: KeptImprove, xml: string, plan: PlanState | null): boolean => {
  const hasPlan = kept.plan === null || plan?.status === 'ready'
  const isTaken = plan?.status === 'ready' && plan.place === 'here' && plan.taken > 0
  return hasPlan && (isTaken || fingerprintXml(xml) === kept.base)
}

const isDone = (step: ImproveStep, plan: PlanState | null, subject: ImproveSubject): boolean =>
  step.kind === 'plan'
    ? plan?.status === 'ready' && plan.taken >= step.step
    : step.kind === 'point' && subject.point?.taken.has(step.point) === true
