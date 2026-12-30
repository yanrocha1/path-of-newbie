import {
  LEVELING_ACTS,
  NO_EDITS,
  type ActGem,
  type LevelingActId,
  type LevelingEdits
} from '../../../shared/poe2/leveling'
import type { LevelingDesk } from '../leveling/leveling-desk'
import type { ChangeSources } from './apply-changes'
import type { buildChooser } from './choose-build'
import { Drafts } from './drafts'
import type { NameSources } from './engine-names'
import { measuredOr } from './engine-says'
import { levelingChangesIn } from './leveling-changes'
import { planSaid } from './leveling-words'
import type { BuildMeasurer } from './measure-build'
import { tableValues } from './told-numbers'
import { ToolRefused } from './tool-refused'
import { playedAt, tryOption } from './try-option'

export type LevelingWriter = Pick<LevelingDesk, 'get' | 'write'>

type Parts = {
  readonly leveling?: LevelingWriter
  readonly names: () => Promise<Omit<NameSources, 'tree'>>
  readonly choose: ReturnType<typeof buildChooser>
  readonly readTree: ChangeSources['readTree']
  readonly measurer: BuildMeasurer
}
type Swap = { readonly act: LevelingActId; readonly skill: string; readonly support: ActGem }

/** How `tryOption` says that a support does not go in a skill. */
const MISFIT = 'The game does not accept'
const NO_BUILD = 'There is no build in use, so there is no leveling to set up.'
/** The rest stays without a number: the person waits for the answer. */
const MOST_MEASURED = 4
const TIME_TO_MEASURE_MS = 12_000

const swapsOf = (acts: LevelingEdits['acts']): readonly Swap[] =>
  LEVELING_ACTS.flatMap((act) =>
    (acts[act]?.skills ?? []).flatMap(({ gem, supports }) =>
      supports.flatMap((support) => (support.instead ? [{ act, skill: gem, support }] : []))
    )
  )

/** What a swap gives in the build at that level, by the engine; null when it does not say. */
async function damageOf(
  parts: Parts,
  { skill, support }: Swap,
  sessionId: string,
  signal: AbortSignal
): Promise<number | null> {
  const from = playedAt(await parts.choose(sessionId, 'current', signal), support.level)
  const before = measuredOr(await parts.measurer.measure(from, signal))
  const change = { kind: 'support', skill, add: support.gem, remove: support.instead! } as const
  const { measured } = await tryOption(
    // Only to measure: no draft of the conversation comes from it.
    { ...parts, drafts: new Drafts() },
    {
      option: { name: support.gem, build: '', changes: [change] },
      from,
      level: support.level,
      before,
      sessionId
    },
    signal
  )
  const damage = (one: typeof before): number | null => {
    const { total_dps: total, main_skill_dps: main, explosion_dps } = tableValues(one.stats)
    const attack = total ?? main
    return attack === null && explosion_dps === null ? null : (attack ?? 0) + (explosion_dps ?? 0)
  }
  const [was, is] = [damage(before), damage(measured)]
  return was && is !== null ? Math.round((is / was - 1) * 100) : null
}

/** Puts in the plan what the engine says of its swaps. Without the engine they stay as they were. */
async function measure(
  parts: Parts,
  writer: LevelingWriter,
  swaps: readonly Swap[],
  sessionId: string,
  signal: AbortSignal
): Promise<{ readonly count: number; readonly misfits: readonly string[] }> {
  const misfits: string[] = []
  const inTime = AbortSignal.any([signal, AbortSignal.timeout(TIME_TO_MEASURE_MS)])
  const found = new Map<ActGem, number>()
  for (const swap of swaps.slice(0, MOST_MEASURED)) {
    if (inTime.aborted) {
      break
    }
    const damage = await damageOf(parts, swap, sessionId, inTime).catch((error: unknown) => {
      if (error instanceof ToolRefused && error.message.startsWith(MISFIT)) {
        misfits.push(error.message)
      } else if (!(error instanceof ToolRefused) && !inTime.aborted) {
        console.error('[poe2] a swap of the leveling was not measured', error)
      }
      return null
    })
    if (damage !== null) {
      found.set(swap.support, damage)
    }
  }
  if (found.size === 0) {
    return { count: 0, misfits }
  }
  const isSame = (a: ActGem, b: ActGem): boolean =>
    a.gem === b.gem && a.instead === b.instead && a.level === b.level
  await writer.write(async (edits) => {
    const acts = { ...edits.acts }
    for (const { act, skill, support } of swaps) {
      const damage = found.get(support)
      const part = acts[act]
      if (damage !== undefined && part?.skills) {
        const skills = part.skills.map((one) =>
          one.gem === skill
            ? {
                ...one,
                supports: one.supports.map((gem) =>
                  isSame(gem, support) ? { ...gem, damage } : gem
                )
              }
            : one
        )
        acts[act] = { ...part, skills }
      }
    }
    return { ...edits, acts }
  })
  return { count: found.size, misfits }
}

/** Reads the leveling of the build in use, and writes in it only what depends on the build. */
export async function levelingTool(
  parts: Parts,
  args: Record<string, unknown>,
  sessionId: string,
  signal: AbortSignal
): Promise<string> {
  const { leveling } = parts
  if (!leveling) {
    throw new ToolRefused('The leveling is not in this copy of the app.')
  }
  const { acts, choices } = levelingChangesIn(args, await parts.names())
  const isFromGuide = args.from_guide === true
  const isWriting = isFromGuide || Object.keys(acts).length + Object.keys(choices).length > 0
  if (!isWriting) {
    const plan = await leveling.get()
    return plan ? planSaid(plan) : NO_BUILD
  }
  signal.throwIfAborted()
  const written = await leveling.write(async (edits) => {
    const from = isFromGuide ? NO_EDITS : edits
    const merged = Object.entries(acts).map(([act, part]) => [
      act,
      { ...from.acts[Number(act) as LevelingActId], ...part }
    ])
    return {
      ...from,
      acts: { ...from.acts, ...Object.fromEntries(merged) },
      choices: { ...from.choices, ...choices }
    }
  })
  if (!written) {
    throw new ToolRefused(NO_BUILD)
  }
  const swaps = swapsOf(acts)
  const { count: measured, misfits } =
    swaps.length > 0
      ? await measure(parts, leveling, swaps, sessionId, signal)
      : { count: 0, misfits: [] }
  const plan = (measured > 0 ? await leveling.get() : null) ?? written
  return [
    'Written in the Leveling tab, which the player already sees. The build itself did not change.',
    ...(swaps.length > measured
      ? [`${swaps.length - measured} of the swaps were not measured: give no number for them.`]
      : []),
    ...misfits.map((words) => `${words} Correct it with set_leveling.`),
    planSaid(plan),
    'Say in one or two sentences what you completed and what is still not known. Never name an area, a boss or a quest.'
  ].join('\n')
}
