import { z } from 'zod'
import { LAST_LEVEL } from '../../../../shared/poe2/build'
import type { TextKey } from '../i18n/use-text'
import { linkInWords } from './build-in-text'
import type { Talk, Wait } from './bring-state'
import type { DraftPart } from './parts-draft'

export type KeptPart = Pick<DraftPart, 'id' | 'level' | 'by' | 'used' | 'isSure' | 'from'>
export type KeptTalk = Omit<
  Talk,
  'tray' | 'groups' | 'draft' | 'changed' | 'behind' | 'out' | 'placed'
> & {
  readonly tray: readonly string[]
  readonly groups: readonly (readonly string[])[]
  readonly draft: readonly KeptPart[]
  readonly changed: {
    readonly of: string | null
    readonly draft: readonly KeptPart[]
    readonly drop: readonly string[]
  } | null
  readonly behind: KeptTalk | null
}
export type Kept = { readonly written: string | null; readonly talk: KeptTalk | null }

const WAITS = {
  link: 0,
  later: 0,
  guide: 0,
  offline: 0,
  page: 0,
  choose: 0,
  level: 0,
  next: 0,
  group: 0,
  target: 0,
  order: 0,
  either: 0,
  swaps: 0,
  place: 0,
  kept: 0
} satisfies Record<Wait, 0>

const ids = z.array(z.string())
const address = z.string().startsWith('https://').nullable()
const wait = z.preprocess(
  // Up to 0.13 it was asked whether they were of one guide: the list of the phases says it now.
  (one) => (one === 'same' ? 'guide' : one),
  z.custom<Wait>((one) => typeof one === 'string' && Object.hasOwn(WAITS, one))
)
const says = z.object({
  // Whether this version has these words is looked at where they come back.
  key: z.custom<TextKey>((one) => typeof one === 'string'),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  step: z.boolean().optional()
})
const line = z.union([
  z.object({ who: z.literal('app'), says: z.array(says) }),
  z.object({ who: z.literal('me'), text: z.string() }),
  z.object({ who: z.enum(['build', 'next']) })
])
const draft = z.array(
  z.object({
    id: z.string(),
    level: z.number(),
    by: z.enum(['file', 'name', 'points', 'person']),
    used: z.boolean(),
    isSure: z.boolean(),
    from: z.string().nullable()
  })
)
const talk: z.ZodType<KeptTalk> = z.lazy(() =>
  z.object({
    open: z.boolean(),
    lines: z.array(line),
    wait,
    page: address,
    guide: address,
    noButton: z.boolean(),
    choices: z.array(z.object({ id: z.string(), name: z.string().nullable(), source: z.string() })),
    into: z.string().nullable(),
    drop: ids,
    levelOf: z.string().nullable(),
    unseen: z.boolean().default(false),
    tray: ids,
    said: z.record(z.string(), z.number().int().min(1).max(LAST_LEVEL)).default({}),
    picked: ids.default([]),
    listed: ids.default([]),
    before: z.string().nullable().default(null),
    groups: z.array(ids),
    draft,
    changed: z.object({ of: z.string().nullable(), draft, drop: ids }).nullable(),
    behind: talk.nullable()
  })
)
const whole = z.object({ written: z.unknown(), talk: z.unknown() })

function talkOf(raw: unknown): KeptTalk | null {
  const { success, data, error } = talk.nullable().safeParse(raw ?? null)
  if (!success) {
    // Never what is in it: only where it is wrong.
    console.error('[poe2] the build being brought was kept wrong', error.issues[0]?.path)
  }
  return data ?? null
}

/** What was kept, without what is not of the kind it should be: a file changed from outside, or by
 *  another version, never reaches a screen. */
export function readKept(text: string): Kept {
  const { written, talk: raw } = whole.parse(JSON.parse(text))
  return { written: typeof written === 'string' ? linkInWords(written) : null, talk: talkOf(raw) }
}
