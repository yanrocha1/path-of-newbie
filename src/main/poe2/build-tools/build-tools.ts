import {
  onlyOwnReceipts,
  offerReceipt,
  plainName,
  type BuildTool
} from '../../../shared/poe2/build-tools'
import { treeIn, type Poe2Build } from '../../../shared/poe2/build'
import type { PiecesChange } from '../../../shared/poe2/live/character-shots'
import { buildTool } from '../../../shared/poe2/app-tools'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import { parsePob2Xml } from '../build/pob-parser'
import { PLANNER_TREE_VERSION } from '../build/planner-game-data'
import type { FileAnswer } from '../game-files/game-files'
import { statEdits } from '../swap/swap-xml'
import { applyEdits, xmlPlaces } from '../swap/xml-places'
import { AnswerTime, LAST_WORDS, MOST_TIME_MS } from './answer-time'
import type { ChangeSources } from './apply-changes'
import { numbersAskedNow } from './asked-for-numbers'
import { withStage } from './at-level'
import { checkSwapTool } from './check-swap'
import type { buildChooser, ChosenBuild, PersonNow } from './choose-build'
import type { Drafts } from './drafts'
import { findNames, type NameSources } from './engine-names'
import { measuredOr, OUT_OF_TIME, STOPPED } from './engine-says'
import { skillLeft } from './main-skill-said'
import type { BuildMeasurer } from './measure-build'
import { newBuildXml } from './new-build'
import { apartOffer, pathOffer, type Offering } from './offer-made'
import { pointsBack } from './points-back'
import { fieldsOf, isBuildWanted, isTableWanted, nameIn, numberIn, optionsIn } from './read-changes'
import { comparison, contentsOf, shortOf, verdicts, type MeasuredOption } from './told-numbers'
import { knownPerson, reviewText } from './review-items'
import { isShoppingTool, shoppingTool } from './shopping-run'
import { levelingTool, type LevelingWriter } from './leveling-tool'
import type { ShoppingParts } from './shopping-words'
import { levelNote, NAMES_ARE_DATA, NOT_MEASURED, tableTold } from './told-notes'
import { ToolRefused } from './tool-refused'
import { runUseBuild, type UseBuildParts } from '../use-build/use-build-tool'
import { rankCopied, type CopiedParts } from './rank-copied'
import { playedAt, tryOption } from './try-option'

const MAX_CALLS_A_MINUTE = 30

class Stopped extends ToolRefused {}

export type BuildToolParts = CopiedParts & {
  readonly choose: ReturnType<typeof buildChooser>
  readonly person: () => Promise<PersonNow>
  readonly drafts: Drafts
  /** Where the person finds what is offered. */
  readonly offers: Offering
  readonly measurer: BuildMeasurer
  readonly readTree: ChangeSources['readTree']
  readonly names: () => Promise<Omit<NameSources, 'tree'>>
  /** How the pieces kept last changed the person; null when nobody knows. */
  readonly change?: () => Promise<PiecesChange | null>
  /** The person's shopping list, in the build on the screens. */
  readonly shopping?: ShoppingParts
  /** The leveling of the build on the screens. */
  readonly leveling?: LevelingWriter
  /** Puts another build in use from the conversation. */
  readonly uses?: UseBuildParts
  readonly now?: () => number
}

/** What the AI's tools on a build do. One request at a time, each with its time counted since the AI
 *  asked: what it waits for the others counts too. */
export class BuildTools {
  private calls: number[] = []
  private turn: Promise<unknown> = Promise.resolve()
  /** What each conversation still waits for. */
  private readonly asked = new Map<string, Set<AbortController>>()

  constructor(
    private readonly parts: BuildToolParts,
    private readonly answerTime = new AnswerTime(parts.now)
  ) {}

  async run(tool: string, args: unknown, sessionId: string): Promise<FileAnswer> {
    const call = new AbortController()
    const { signal } = call
    const mine = this.asked.get(sessionId) ?? new Set()
    this.asked.set(sessionId, mine.add(call))
    const most = this.parts.mostTimeMs ?? MOST_TIME_MS
    const timers = [setTimeout(() => call.abort(new ToolRefused(OUT_OF_TIME)), most)]
    const ended = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => {
        const { reason } = signal
        const wait = reason instanceof Stopped ? 0 : most * LAST_WORDS
        timers.push(setTimeout(() => reject(reason), wait))
      })
    })
    try {
      this.countCall()
      // The card of what was found comes last, however long finding it took; the list waits for the site.
      const name = buildTool(tool)
      const calculates =
        !['offer_build', 'set_leveling', 'list_builds', 'use_build'].includes(name ?? '') &&
        !isShoppingTool(name)
      if (calculates) {
        this.answerTime.check(sessionId)
      }
      const before = this.turn
      const work = before.then(() => {
        signal.throwIfAborted()
        return this.work(name, args, sessionId, signal)
      })
      // Whatever does not listen to the signal, as a site that does not answer, never holds the AI.
      const done = Promise.race([work, ended])
      this.turn = Promise.allSettled([before, done])
      const text = onlyOwnReceipts(await done)
      const hurry = calculates ? this.answerTime.hurry(sessionId) : []
      return { text: [text, ...hurry].join('\n'), ok: true }
    } catch (thrown) {
      // What was under way may end with words of its own first.
      const error = signal.reason instanceof Stopped ? signal.reason : thrown
      if (error instanceof ToolRefused) {
        return { text: onlyOwnReceipts(error.message), ok: false }
      }
      // Only our own sentences reach the AI.
      console.error('[poe2] a tool on a build failed', error)
      return { text: 'The app could not do this now. Nothing was changed.', ok: false }
    } finally {
      timers.forEach(clearTimeout)
      mine.delete(call)
      if (mine.size === 0 && this.asked.get(sessionId) === mine) {
        this.asked.delete(sessionId)
      }
    }
  }

  /** The person sent a message: another answer begins. */
  asks(sessionId: string): void {
    this.answerTime.restart(sessionId)
  }

  /** The person pressed Stop: nothing of that conversation goes on. */
  stop(sessionId: string): void {
    this.answerTime.restart(sessionId)
    this.asked.get(sessionId)?.forEach((call) => call.abort(new Stopped(STOPPED)))
  }

  private countCall(): void {
    const now = Date.now()
    this.calls = this.calls.filter((at) => now - at < 60_000)
    if (this.calls.length >= MAX_CALLS_A_MINUTE) {
      throw new ToolRefused('Too many calculations in a row. Answer with what you already have.')
    }
    this.calls.push(now)
  }

  private async work(
    tool: BuildTool | null,
    args: unknown,
    sessionId: string,
    signal: AbortSignal
  ): Promise<string> {
    switch (tool) {
      case 'see_build':
        return this.see(fieldsOf(args), sessionId, signal)
      case 'try_changes':
        return this.tryChanges(fieldsOf(args), sessionId, signal)
      case 'check_swap':
        return checkSwapTool(fieldsOf(args), sessionId)
      case 'new_build':
        return this.begin(args, sessionId, signal)
      case 'find_names':
        return findNames(args, {
          ...(await this.parts.names()),
          tree: await this.parts.readTree(PLANNER_TREE_VERSION)
        })
      case 'offer_build':
        return this.offer(fieldsOf(args), sessionId, signal)
      case 'list_builds':
      case 'use_build':
        return runUseBuild(tool, this.parts.uses, fieldsOf(args), sessionId, signal)
      case 'review_items':
        return this.review(sessionId, signal)
      case 'rank_copied_items':
        return rankCopied(this.parts, signal)
      case 'see_shopping':
      case 'plan_shopping':
      case 'pick_piece':
      case 'choose_set':
      case 'mark_piece':
        return shoppingTool(tool, this.parts.shopping, fieldsOf(args), signal)
      case 'set_leveling':
        return levelingTool(this.parts, fieldsOf(args), sessionId, signal)
      case null:
        throw new ToolRefused('There is no such tool.')
    }
  }

  private async measured(chosen: ChosenBuild, signal: AbortSignal, mainGroup?: number) {
    return measuredOr(await this.parts.measurer.measure(chosen, signal, mainGroup))
  }

  private async from(
    { build, level }: Record<string, unknown>,
    sessionId: string,
    signal: AbortSignal
  ): Promise<{ readonly chosen: ChosenBuild; readonly level: number | null }> {
    const at = level === undefined || level === null ? null : numberIn(level, 'level', 1, 100)
    return { chosen: playedAt(await this.parts.choose(sessionId, build, signal), at), level: at }
  }

  private async see(
    fields: Record<string, unknown>,
    sessionId: string,
    signal: AbortSignal
  ): Promise<string> {
    const { chosen } = await this.from(fields, sessionId, signal)
    const measured = await this.measured(chosen, signal)
    const tree = await this.treeOf(chosen.build)
    const words = numbersAskedNow(sessionId)
    return [
      ...tableTold(comparison(chosen, measured, []), isBuildWanted(fields, words)),
      ...levelNote(chosen.build, tree),
      ...chosen.notes,
      ...shortOf(measured),
      NAMES_ARE_DATA,
      contentsOf(chosen, tree)
    ].join('\n')
  }

  private async review(sessionId: string, signal: AbortSignal): Promise<string> {
    const chosen = await this.parts.choose(sessionId, 'person', signal)
    const person = knownPerson(await this.parts.person())
    const measured = await this.measured(chosen, signal)
    const change = (await this.parts.change?.().catch(() => null)) ?? null
    return reviewText({ person, chosen, measured, change })
  }

  private async begin(args: unknown, sessionId: string, signal: AbortSignal): Promise<string> {
    const { xml, name, notes } = newBuildXml(await this.parts.names(), args)
    const build = parsePob2Xml(xml, { kind: 'code', importedAt: new Date().toISOString() })
    const draft = this.parts.drafts.add(sessionId, {
      of: 'new',
      name,
      xml,
      build,
      made: [],
      notes: []
    })
    return [
      ...tableTold(comparison(draft, await this.measured(draft, signal), []), false),
      `This is ${draft.key}. ${notes.join(' ')}`,
      `Go on with try_changes and "build": "${draft.key}".`
    ].join('\n')
  }

  private async tryChanges(
    fields: Record<string, unknown>,
    sessionId: string,
    signal: AbortSignal
  ): Promise<string> {
    const options = optionsIn(fields)
    const { chosen: from, level } = await this.from(fields, sessionId, signal)
    const before = await this.measured(from, signal)
    // Only one line of the answer is about them.
    const person = await this.parts.person().catch((): PersonNow => 'not-known')
    const done: MeasuredOption[] = []
    const told: string[] = []
    for (const option of options) {
      try {
        const one = await tryOption(this.parts, { option, from, level, before, sessionId }, signal)
        done.push(one)
        const tree = await this.treeOf(one.chosen.build)
        const notes = [
          ...one.chosen.notes.filter((note) => !from.notes.includes(note)),
          ...pointsBack(from.build, one.chosen.build, person, tree),
          ...skillLeft({ from, before }, one),
          ...shortOf(one.measured)
        ]
        told.push(`${one.draft} is "${option.name}". ${notes.join(' ')}`.trim())
      } catch (error) {
        if (!(error instanceof ToolRefused)) {
          throw error
        }
        told.push(`"${option.name}" was not calculated: ${error.message}`)
      }
    }
    if (done.length === 0) {
      throw new ToolRefused(told.join('\n'))
    }
    const table = comparison(from, before, done)
    const words = numbersAskedNow(sessionId)
    const [numbers, note] = tableTold(table, isTableWanted(fields, options, words))
    return [
      numbers,
      ...verdicts(table),
      NOT_MEASURED,
      ...levelNote(from.build, await this.treeOf(from.build)),
      ...from.notes,
      ...told,
      note,
      NAMES_ARE_DATA,
      'Nothing was changed in the build of the player. To let them keep one, use offer_build.'
    ].join('\n')
  }

  private async offer(
    fields: Record<string, unknown>,
    sessionId: string,
    signal: AbortSignal
  ): Promise<string> {
    const written = nameIn(fields.build, 'build')
    if (!written) {
      throw new ToolRefused('Say in "build" which draft to offer, such as "draft-2".')
    }
    const chosen = await this.parts.choose(sessionId, written, signal)
    const measure = (one: ChosenBuild, mainGroup?: number) => this.measured(one, signal, mainGroup)
    // Back to the stage it was saved with: the level was only to measure.
    const whole = chosen.saved ? withStage(chosen, chosen.saved) : chosen
    const { stats } = await measure({ ...chosen, ...whole })
    const xml = applyEdits(whole.xml, statEdits(whole.xml, xmlPlaces(whole.xml), stats))
    const made = { chosen, xml, name: plainName(nameIn(fields.name, 'name')) }
    const { id, isApart } =
      (await pathOffer(this.parts.offers, made, measure)) ??
      (await apartOffer(this.parts.offers, made, measure))
    return [
      offerReceipt(id),
      isApart
        ? 'NOT SAVED YET. The player now sees a card of this build: only their click on it keeps the build (in My builds, "Minhas builds" in Portuguese).'
        : 'NOT SAVED YET. The player now sees a card of this path of their build: what changes, before and now, and the buttons to use it or to keep it for later. Only their click does either, and the build of the guide stays whole as the original.',
      'The card also copies the Path of Building code. Never say that you kept, saved or put it in use, even if they asked you to. Answer in one short sentence that it is ready and that they choose on the card.'
    ].join('\n')
  }

  private treeOf(build: Poe2Build): Promise<Poe2CompactTree | null> {
    const version = treeIn(build, build.sets.activeTreeIndex)?.treeVersion
    return version ? this.parts.readTree(version) : Promise.resolve(null)
  }
}
