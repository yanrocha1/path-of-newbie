import type { BuildPhase } from '../../../shared/poe2/build/phases'
import type { Poe2Build } from '../../../shared/poe2/build'
import type { PathNumbers, PathSince } from '../../../shared/poe2/paths'
import type { ReadBuild } from '../build/build-files'

/**
 * A path somebody worked out, for the person to look at. `xml` is the whole build, in Path of
 * Building's own format; the numbers are of what it is compared with and of it, measured alike.
 */
export type NewPath = {
  /** Short, in the person's language. */
  readonly name: string
  readonly xml: string
  /** The original it is a path of; null for a build apart, which is no path of the one in use. */
  readonly over: Pick<ReadBuild, 'xml'> | null
  /** Of a build apart: what it began from, when it was not from nothing. */
  readonly from?: Poe2Build | null
  /** The key of the stage it begins at, as `phasesOf` names it; null for the whole build. */
  readonly since: string | null
  readonly before: PathNumbers | null
  readonly after: PathNumbers | null
}

export type NewPathRefusal =
  /** The build in use is not the one it was made over. */
  | 'no-build'
  | 'no-name'
  | 'unreadable'
  /** It is the original itself. */
  | 'no-change'
  /** A path is always of the same class. */
  | 'other-class'
  /** It says it begins at a stage, and changes one before it. */
  | 'changes-earlier'
  | 'not-saved'

export type NewPathAnswer =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly reason: NewPathRefusal }

export const sinceOf = ({ key, level, until, final, title }: BuildPhase): PathSince => ({
  key,
  level,
  until,
  final,
  title
})
