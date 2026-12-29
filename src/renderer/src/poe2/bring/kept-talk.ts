import type { PartFacts, Poe2BroughtBuild } from '../../../../shared/poe2/build'
import { withOwnNames } from '../../../../shared/poe2/build'
import { guideOf } from '../build/guide-links'
import { useKeptBuilds } from '../build/kept-builds'
import { ptBring } from '../i18n/pt-bring'
import { holdsMore } from './bring-flow'
import { followAgain } from './bring-guide'
import { EMPTY, useBring, type Line, type Say, type Talk, type Wait } from './bring-state'
import { linkInWords } from './build-in-text'
import type { DraftPart } from './parts-draft'

const KEY = 'poe2.bring.v1'

type KeptPart = Pick<DraftPart, 'id' | 'level' | 'by' | 'used' | 'isSure' | 'from'>
type KeptTalk = Omit<Talk, 'tray' | 'groups' | 'draft' | 'changed' | 'behind'> & {
  readonly tray: readonly string[]
  readonly groups: readonly (readonly string[])[]
  readonly draft: readonly KeptPart[]
  readonly changed: {
    of: string | null
    draft: readonly KeptPart[]
    drop: readonly string[]
  } | null
  readonly behind: KeptTalk | null
}
type Kept = { readonly written: string | null; readonly talk: KeptTalk | null }

const partToKeep = ({ id, level, by, used, isSure, from }: DraftPart): KeptPart => ({
  id,
  level,
  by,
  used,
  isSure,
  from
})

/** The names the person gave to files and builds never go to the window's storage: they are read
 *  again from where they are kept. */
function lineToKeep(line: Line): Line {
  if (line.who === 'me') {
    return { who: 'me', text: '' }
  }
  return line.who === 'app'
    ? {
        ...line,
        says: line.says.map(({ params, ...one }): Say => {
          const { build: _, ...others } = params ?? {}
          return { ...one, params: others }
        })
      }
    : line
}

const toKeep = (talk: Talk): KeptTalk => ({
  open: talk.open,
  lines: talk.lines.map(lineToKeep),
  wait: talk.wait,
  page: talk.page,
  guide: talk.guide,
  noButton: talk.noButton,
  choices: talk.choices,
  into: talk.into,
  drop: talk.drop,
  levelOf: talk.levelOf,
  tray: talk.tray.map(({ id }) => id),
  groups: talk.groups.map((group) => group.map(({ id }) => id)),
  draft: talk.draft.map(partToKeep),
  changed: talk.changed && { ...talk.changed, draft: talk.changed.draft.map(partToKeep) },
  behind: talk.behind && toKeep(talk.behind)
})

function keep(): void {
  const { written, ...talk } = useBring.getState()
  const kept: Kept = {
    // Only a link: anything else in the field may be of the person alone.
    written: written && talk.wait !== 'next' && linkInWords(written) ? written : null,
    talk: holdsMore(talk) ? toKeep(talk) : talk.behind && toKeep(talk.behind)
  }
  try {
    if (kept.written || kept.talk) {
      localStorage.setItem(KEY, JSON.stringify(kept))
    } else {
      localStorage.removeItem(KEY)
    }
  } catch (error) {
    console.error('[poe2] the build being brought was not kept', error)
  }
}

type Files = {
  readonly brought: ReadonlyMap<string, Poe2BroughtBuild>
  readonly all: ReadonlyMap<string, PartFacts>
}

/** The phases by the ids kept: of the files that came, and of the builds they go into. */
async function filesOf(talk: KeptTalk): Promise<Files> {
  const talks: KeptTalk[] = []
  for (let one: KeptTalk | null = talk; one; one = one.behind) {
    talks.push(one)
  }
  const builds = new Set(
    talks
      .flatMap(({ draft, changed }) => [...draft, ...(changed?.draft ?? [])])
      .flatMap(({ from }) => from ?? [])
  )
  const [came, ...inside] = await Promise.all([
    window.api.poe2Build.listBrought(),
    ...[...builds].map((id) => window.api.poe2Build.partsOf(id).catch(() => []))
  ])
  return {
    brought: new Map(came.map((one) => [one.id, one])),
    all: new Map([...inside.flat(), ...came].map((one) => [one.id, one]))
  }
}

function partsAgain(kept: readonly KeptPart[], { all }: Files): readonly DraftPart[] {
  const here = kept.flatMap((one) => {
    const facts = all.get(one.id)
    return facts ? [{ facts, one }] : []
  })
  const named = new Map(withOwnNames(here.map(({ facts }) => facts)).map((one) => [one.id, one]))
  return here.map(({ facts, one }) => ({ ...facts, ...named.get(one.id), ...one }))
}

const OF_GROUPS: ReadonlySet<Wait> = new Set<Wait>(['group', 'same', 'target'])
const OF_DRAFT: ReadonlySet<Wait> = new Set<Wait>(['order', 'either', 'swaps'])

function talkAgain(kept: KeptTalk | null, files: Files): Talk | null {
  if (!kept) {
    return null
  }
  const behind = talkAgain(kept.behind, files)
  const { kept: builds } = useKeptBuilds.getState()
  const target = builds.find(({ id }) => id === kept.into)
  const isGone = kept.into !== null && !target
  const came = (ids: readonly string[]): readonly Poe2BroughtBuild[] =>
    ids.flatMap((id) => files.brought.get(id) ?? [])
  const tray = came(kept.tray)
  const groups = kept.groups.map(came).filter(({ length }) => length > 0)
  const draft = isGone ? [] : partsAgain(kept.draft, files)
  const isShort =
    (OF_GROUPS.has(kept.wait) &&
      (groups.flat().length < kept.groups.flat().length || (kept.wait === 'target' && isGone))) ||
    (OF_DRAFT.has(kept.wait) && draft.length === 0)
  if (isShort && tray.length === 0) {
    return behind
  }
  const wait = isShort
    ? 'guide'
    : OF_DRAFT.has(kept.wait) && draft.length < kept.draft.length
      ? 'order'
      : kept.wait
  const name = target ? target.label || target.name : ''
  return {
    ...EMPTY,
    ...kept,
    lines: kept.lines.map((line) =>
      line.who === 'app'
        ? {
            ...line,
            says: line.says
              // Another version of the app may not have the words any more.
              .filter(({ key }) => Object.hasOwn(ptBring, key))
              .map((one) => ({ ...one, params: { ...one.params, build: name } }))
          }
        : line
    ),
    wait,
    into: isGone ? null : kept.into,
    guide: kept.guide && guideOf(kept.guide) ? kept.guide : null,
    tray,
    groups: isShort ? [] : groups,
    draft: isShort ? [] : draft,
    changed:
      kept.changed && !(isGone && kept.changed.of !== null)
        ? { ...kept.changed, draft: partsAgain(kept.changed.draft, files) }
        : null,
    behind
  }
}

async function bringBack(): Promise<void> {
  const text = localStorage.getItem(KEY)
  if (!text) {
    return
  }
  const { written, talk } = JSON.parse(text) as Kept
  const again = talk && talkAgain(talk, await filesOf(talk))
  // What the person began meanwhile is newer.
  const now = useBring.getState()
  if (!now.open) {
    useBring.setState({ ...(again ?? EMPTY), written: now.written ?? written })
    followAgain()
  }
}

/** What was being brought when the app closed comes back, and is kept from then on. */
export function watchTalk(): () => void {
  let stop: (() => void) | null = null
  let isOver = false
  void bringBack()
    .catch((error: unknown) => {
      console.error('[poe2] the build being brought did not come back', error)
    })
    .then(() => {
      if (!isOver) {
        keep()
        stop = useBring.subscribe(keep)
      }
    })
  return () => {
    isOver = true
    stop?.()
  }
}
