import {
  attachmentKey,
  type AttachedBuildFacts,
  type KeptAttachment
} from '../../../shared/poe2/attachments'
import { plainName } from '../../../shared/poe2/build-tools'
import { MAX_PLANNER_FILE_BYTES } from '../build/build-limits'
import { isPlannerFile } from '../build/pob-file'
import { textIn } from './attachment-rules'
import { kindOf, type Held } from './held-files'

/** A phase of a guide the person handed over. */
export type AttachedPhase = {
  readonly key: string
  readonly name: string
  readonly text: string
  /** Which message brought it: a later one counts as newer. */
  readonly at: number
}

/** `at` is the message that brought it. */
export type Given = Held & { readonly at: number }

export function phaseIn(
  { uploadId, name, at }: Given,
  bytes: Uint8Array | null
): AttachedPhase | null {
  const text = bytes && isPlannerFile(name) ? textIn(bytes) : null
  return text === null || text.length > MAX_PLANNER_FILE_BYTES
    ? null
    : { key: attachmentKey(uploadId), name, text, at }
}

export const isSameName = (name: string, written: string): boolean =>
  plainName(name).toLowerCase() === plainName(written).toLowerCase()

export const factsOf = (
  { path: at, name }: Pick<Held, 'path' | 'name'>,
  bytes: Uint8Array,
  build: AttachedBuildFacts | undefined
): KeptAttachment => ({
  path: at,
  name,
  kind: build ? 'build' : kindOf(bytes),
  ...(build && { build })
})

/** Said ahead of a message that brings more than one phase. */
export const phasesNote = (held: readonly Held[]): readonly string[] =>
  held.filter(({ name }) => isPlannerFile(name)).length > 1
    ? [
        'The .build files of this message may be the phases of one build. use_build with any one of them joins them all in one, in their order, and says what stayed out: never put them in use one by one.'
      ]
    : []

export const givenAt = (held: readonly Held[], at: number): readonly Given[] =>
  held.map((one) => ({ ...one, at }))
