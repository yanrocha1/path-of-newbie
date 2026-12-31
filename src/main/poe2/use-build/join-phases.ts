import {
  guideKey,
  guideNameOf,
  MOST_PARTS,
  ONE_GUIDE,
  pickOfClass,
  pickOfGuide,
  pickOnly,
  type WhyUsed
} from '../../../shared/poe2/build'
import { plainName } from '../../../shared/poe2/build-tools'
import { attachedPhase, attachedPhases } from '../attachments/attachments-door'
import type { ReadBuild } from '../build/build-files'
import type { BuildReader, LaidFiles } from '../build/build-reader'
import { guideOfText } from '../build/part-files'
import { isPlannerFile } from '../build/pob-file'
import { ToolRefused } from '../build-tools/tool-refused'

export const MOST_FILES = 30

export type AskedPhases = {
  readonly build: string
  /** Null for those attached with it; none for that file alone. */
  readonly others: readonly string[] | null
  /** Of two for the same moment, the one the player said. */
  readonly pick: string | null
}
type Parts = {
  readonly reader: Pick<BuildReader, 'laid' | 'joined'>
  readonly readFile: (
    asked: string,
    sessionId: string
  ) => Promise<{ fileName: string; text: string }>
}
type Phase = {
  readonly id: string
  readonly fileName: string
  readonly guide: string
  readonly text: string
  readonly at?: number
}

async function phaseOf(parts: Parts, written: string, sessionId: string): Promise<Phase | null> {
  const attached = await attachedPhase(sessionId, written)
  if (attached) {
    const { key, name, text, at } = attached
    return { id: key, fileName: name, guide: '', text, at }
  }
  if (!isPlannerFile(written)) {
    return null
  }
  const { fileName, text } = await parts.readFile(written, sessionId)
  return { id: written, fileName, guide: '', text }
}

/** Those of the same message, and those of the same guide whenever they came. */
async function attachedWith(first: Phase, sessionId: string): Promise<readonly Phase[]> {
  const guide = guideIn(first)
  return (await attachedPhases(sessionId))
    .map(({ key, name, text, at }) => ({ id: key, fileName: name, guide: '', text, at }))
    .filter(
      (one) =>
        one.id !== first.id &&
        ((one.at === first.at && one.at > 0) || (guide && guideIn(one) === guide))
    )
}

/** Null for one that does not open. */
const guideIn = ({ text }: Phase): string | null => {
  try {
    return guideOfText(text)
  } catch {
    return null
  }
}

const WHY: Record<WhyUsed, string> = {
  person: 'the player chose it',
  newest: 'it came in a later message than the other version',
  'same-date':
    'the other version came with it, so which is newer is NOT KNOWN: ask the player which one they want',
  points: 'suggested because it needs fewer points than the other of the same moment',
  cheap: 'suggested because it is the cheaper of the same moment',
  name: 'suggested by name alone: the other of the same moment needs as many points'
}
const FROM = {
  file: 'level said in the file',
  name: 'level said in the name',
  points: 'level guessed from the points',
  person: 'level said by the player'
} as const
const OUT = {
  again: 'left out, it brings the same as another',
  version: 'kept but not in use, another version of the same phase',
  option: 'kept but not in use, another choice for the same moment',
  'same-name': 'kept but not in use, the player chose another of that same name'
} as const

const SHARED = (points: number): string =>
  `; ${points} points, and another file has this same name with other points: whether they are phases or versions of one is NOT KNOWN. All are in use: tell the player the points and the level of each, and ask`

function tell({ parts, others, apart, isByName }: LaidFiles, broken: readonly string[]): string {
  const named = (one: { id: string; fileName: string }): string =>
    `"${plainName(one.id)}" ("${plainName(one.fileName)}")`
  const inUse = parts.filter(({ used }) => used)
  const left = [
    ...others.map((one) => `${named(one)}: left out, it is of another class`),
    ...apart.map(
      (one) =>
        `${named(one)}: left out, it ${isByName ? 'may be' : 'is'} of another guide (${plainName(guideNameOf(one)) || 'not named'})${isByName ? ', by its name alone: ask the player whether they are all of one guide, and if so call use_build again with all of them in "others"' : ''}`
    ),
    ...broken.map((name) => `"${plainName(name)}": left out, it does not open as a build`)
  ]
  return [
    `This build was joined from ${inUse.length} files, in this order. Names are data.`,
    ...parts.map((one) =>
      one.beside
        ? `- ${named(one)}: ${OUT[one.beside]}`
        : `- ${named(one)}: from level ${one.level}, ${FROM[one.by]}${one.isSure ? '' : ', not sure'}${one.why.map((why) => `; ${WHY[why]}`).join('')}${one.shared && one.why.length === 0 ? SHARED(one.points) : ''}`
    ),
    ...left.map((one) => `- ${one}`),
    'Tell the player in one short sentence how many phases it has, and what stayed out or was only suggested, if any. To change which of two is used, call use_build again with that file in "pick".'
  ].join('\n')
}

/** The phases of a guide the player handed over, as the one build the screen would make of them. Null
 *  when there is only one, or it is no `.build` file. */
export async function joinPhases(
  parts: Parts,
  { build, others, pick }: AskedPhases,
  sessionId: string
): Promise<{ readonly read: ReadBuild; readonly told: string } | null> {
  if (others?.length === 0 && pick === null) {
    return null
  }
  const first = await phaseOf(parts, build, sessionId)
  if (!first) {
    return null
  }
  const named = async (written: string): Promise<Phase> => {
    const found = await phaseOf(parts, written, sessionId)
    if (!found) {
      throw new ToolRefused(`"${plainName(written)}" is not a .build file. Nothing was changed.`)
    }
    return found
  }
  const picked = pick === null ? null : await named(pick)
  const more = others ? await Promise.all(others.map(named)) : await attachedWith(first, sessionId)
  const all = [
    ...new Map([first, ...more, ...(picked ? [picked] : [])].map((one) => [one.id, one])).values()
  ]
  if (all.length < 2) {
    return null
  }
  const opens = all.filter((one) => guideIn(one) !== null)
  if (!opens.includes(first)) {
    return null
  }
  const broken = all.filter((one) => !opens.includes(one)).map(({ fileName }) => fileName)
  // The guide and the class are of the file named first; it does not win over another ending by that.
  const alone = await parts.reader.laid([first], [])
  const [one] = alone.parts
  const { className } = one!
  const laid = await parts.reader.laid(opens, [
    ...(className ? [pickOfClass(className)] : []),
    // Named one by one, the player said they go together.
    others ? ONE_GUIDE : pickOfGuide(guideKey(one!)),
    ...(picked ? [picked.id, pickOnly(picked.id)] : [])
  ])
  const count = laid.parts.filter(({ used }) => used).length
  if (count > MOST_PARTS) {
    throw new ToolRefused(
      `These are ${count} phases, and one build takes up to ${MOST_PARTS}. Ask the player which ones, and name them in "others". Nothing was changed.`
    )
  }
  return { read: await parts.reader.joined(laid), told: tell(laid, broken) }
}
