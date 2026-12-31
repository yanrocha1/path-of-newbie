import {
  differ,
  guideKey,
  MOST_PARTS,
  ONE_GUIDE,
  pickOfClass,
  pickOfGuide,
  pickOnly
} from '../../../shared/poe2/build'
import { plainName } from '../../../shared/poe2/build-tools'
import { attachedPhase } from '../attachments/attachments-door'
import type { ReadBuild } from '../build/build-files'
import type { BuildReader } from '../build/build-reader'
import { isPlannerFile } from '../build/pob-file'
import { ToolRefused } from '../build-tools/tool-refused'
import { givenWith, opensIn, phaseFrom, type Phase, type ReadPhase } from './given-phases'
import { tell, tellAlone } from './joined-words'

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
async function phaseOf(parts: Parts, written: string, sessionId: string): Promise<Phase | null> {
  const attached = await attachedPhase(sessionId, written)
  if (attached) {
    return phaseFrom(attached)
  }
  if (!isPlannerFile(written)) {
    return null
  }
  const { fileName, text } = await parts.readFile(written, sessionId)
  return { id: written, fileName, guide: '', text }
}

/** Without those of another class, which are never of one build. */
async function ofClassOf(
  { reader }: Parts,
  first: ReadPhase,
  all: readonly Phase[]
): Promise<readonly Phase[]> {
  const classOf = async (one: Phase): Promise<string | null> =>
    opensIn(one) ? ((await reader.laid([one], [])).parts[0]?.className ?? null) : null
  const own = all.length > 0 ? await classOf(first) : null
  const classes = await Promise.all(all.map(classOf))
  return all.filter((_, at) => !differ(own, classes[at]!))
}

/** The phases of a guide the player handed over, as the one build the screen would make of them. Null
 *  when there is only one, or it is no `.build` file. `read` is null for one alone of which there is
 *  something to say. */
export async function joinPhases(
  parts: Parts,
  { build, others, pick }: AskedPhases,
  sessionId: string
): Promise<{ readonly read: ReadBuild | null; readonly told: string } | null> {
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
  const { more, apart } = others
    ? { more: await Promise.all(others.map(named)), apart: [] }
    : await givenWith(first, sessionId)
  const all = [
    ...new Map([first, ...more, ...(picked ? [picked] : [])].map((one) => [one.id, one])).values()
  ]
  if (!opensIn(first)) {
    return null
  }
  const opens = all.filter(opensIn)
  const broken = all.filter((one) => !opensIn(one))
  const waiting = await ofClassOf(
    parts,
    first,
    apart.filter(({ id }) => id !== picked?.id)
  )
  if (opens.length < 2) {
    const told = tellAlone(broken, waiting)
    return told === null ? null : { read: null, told }
  }
  // The guide and the class are of the file named first; it does not win over another ending by that.
  const alone = await parts.reader.laid([first], [])
  const [one] = alone.parts
  const { className } = one!
  const laid = await parts.reader.laid(opens, [
    ...(className ? [pickOfClass(className)] : []),
    pickOfGuide(guideKey(one!)),
    // Named one by one, the player said they go together.
    ...(others ? [ONE_GUIDE] : []),
    ...(picked ? [picked.id, pickOnly(picked.id)] : [])
  ])
  const count = laid.parts.filter(({ used }) => used).length
  if (count > MOST_PARTS) {
    throw new ToolRefused(
      `These are ${count} phases, and one build takes up to ${MOST_PARTS}. Ask the player which ones, and name them in "others". Nothing was changed.`
    )
  }
  return { read: await parts.reader.joined(laid), told: tell(laid, broken, waiting) }
}
