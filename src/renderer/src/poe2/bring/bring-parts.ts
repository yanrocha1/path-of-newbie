import {
  groupParts,
  MOST_PARTS,
  type KeptFiles,
  type Poe2BroughtBuild,
  type Poe2KeptBuild,
  type Poe2KeptPart
} from '../../../../shared/poe2/build'
import { importBroughtBuild, joinPartsOfGuide, useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShellPlace } from '../shell/shell-place'
import { arrived, begin, readingEnds, take, tellError } from './bring-flow'
import { openGuide } from './bring-guide'
import { add, EMPTY, say, useBring, type Say } from './bring-state'
import { once } from './one-answer'
import { draftWith, isOfManyGuides, toChoose, withPart, type DraftPart } from './parts-draft'
import { targetOf } from './parts-target'

const tell = (key: Say['key'], params?: Say['params']): void =>
  add({ who: 'me', say: { key, ...(params && { params }) } })

/** What arrived waits beside the others until the person says that was all: nothing changes yet. */
export async function trayTakes({ ids, refused }: KeptFiles): Promise<void> {
  await readingEnds()
  const wasOpen = useBring.getState().open
  if (!wasOpen) {
    begin([])
  }
  useShellPlace.setState({ chatting: true })
  const brought = await window.api.poe2Build.listBrought()
  const before = useBring.getState()
  const inTray = new Set([...before.tray.map(({ id }) => id), ...ids])
  const tray = brought.filter(({ id }) => inTray.has(id)).toReversed()
  if (refused > 0) {
    add(say({ key: refused === 1 ? 'partsRefusedOne' : 'partsRefused', params: { n: refused } }))
  }
  if (tray.length === 0) {
    return
  }
  // A tray already in front only grows: no word for each file that comes.
  if (before.wait !== 'guide' || !wasOpen) {
    const hasOwn = usePoe2Preferences.getState().character === 'build'
    add(
      say({ key: 'partsCame' }, ...(!wasOpen && hasOwn ? [{ key: 'partsYoursKept' } as const] : []))
    )
  }
  useBring.setState({ tray, wait: 'guide', draft: [], groups: [] })
}

export const outOfTray = (id: string): void =>
  useBring.setState(({ tray }) => ({ tray: tray.filter((one) => one.id !== id) }))

/** The person says there is no other phase to bring. */
export const finishParts = once(async (): Promise<void> => {
  const { tray } = useBring.getState()
  if (tray.length === 0 || useBuild.getState().reading) {
    return
  }
  tell('partsDone')
  const { groups, isSure } = groupParts(tray)
  if (groups.length > 1) {
    add(say({ key: 'partsGuides', params: { n: groups.length } }), { wait: 'group', groups })
  } else if (!isSure) {
    add(say({ key: 'partsSame', params: { n: tray.length } }), { wait: 'same', groups })
  } else {
    await goOnWith(tray)
  }
})

export const sameGuide = once(async (pressed: 'partsAllSame' | 'partsSameYes'): Promise<void> => {
  tell(pressed)
  await goOnWith(useBring.getState().groups.flat())
})

export function notSameGuide(): void {
  tell('partsSameNo')
  const groups = useBring
    .getState()
    .groups.flat()
    .map((one) => [one])
  add(say({ key: 'partsGuides', params: { n: groups.length } }), { wait: 'group', groups })
}

export const chooseGroup = once(
  async (group: readonly Poe2BroughtBuild[], name: string): Promise<void> => {
    add({ who: 'me', text: name })
    await goOnWith(group)
  }
)

export const isOneClass = (parts: readonly { readonly className: string | null }[]): boolean =>
  new Set(parts.flatMap(({ className }) => className ?? [])).size < 2

async function goOnWith(parts: readonly Poe2BroughtBuild[]): Promise<void> {
  const { into } = useBring.getState()
  const target = targetOf(parts)
  if (into !== null && !target) {
    add(say({ key: 'partsOtherClass' }))
  }
  if (target && !target.isSure) {
    const key = target.isOtherGuide ? 'partsOfOther' : 'partsOfThis'
    add(say({ key, params: { build: nameOf(target.build) } }), {
      wait: 'target',
      groups: [parts],
      into: target.build.id
    })
    return
  }
  await put(parts, target?.build.id ?? null)
}

const nameOf = ({ label, name }: Poe2KeptBuild): string => label || name

export const answerTarget = once(async (isOfIt: boolean): Promise<void> => {
  tell(isOfIt ? 'partsOfThisYes' : 'partsOfThisNo')
  const { groups, into } = useBring.getState()
  await put(groups.flat(), isOfIt ? into : null)
})

type Inside = Poe2KeptPart & { readonly from: string }

async function insideOf(id: string): Promise<readonly Inside[]> {
  const parts = await window.api.poe2Build.partsOf(id)
  return parts.map((part) => ({ ...part, from: id }))
}

async function put(parts: readonly Poe2BroughtBuild[], into: string | null): Promise<void> {
  const [only] = parts
  if (into === null && only && parts.length === 1) {
    await take(() => importBroughtBuild(only.id))
    return
  }
  try {
    const { changed } = useBring.getState()
    const mine = into !== null && changed?.of === into ? changed.draft : null
    const inside = mine ?? (into === null ? [] : await insideOf(into))
    if (into !== null && inside.length === 0) {
      // An older version of the app kept too little of it to put anything beside.
      add(say({ key: 'partsTooOld' }))
      await put(parts, null)
      return
    }
    useBring.setState({ into, drop: [], changed: null, draft: draftWith(inside, parts) })
    if (mine) {
      // They left the list to bring this one: back to it, with what they had changed in it.
      add(say({ key: 'partsEdit' }), { wait: 'order' })
      return
    }
  } catch (error) {
    fail(error)
    return
  }
  await review()
}

function fail(error: unknown): void {
  console.error('[poe2] the phases of the build were not read', error)
  add(say({ key: 'partsFailed' }))
}

async function review(): Promise<void> {
  const { draft } = useBring.getState()
  if (draft.length > MOST_PARTS) {
    add(say({ key: 'partsTooMany', params: { n: MOST_PARTS } }), { wait: 'order' })
  } else if (isOfManyGuides(draft)) {
    add(say({ key: 'partsMixed' }), { wait: 'order' })
  } else if (draft.some(({ isSure }) => !isSure)) {
    add(say({ key: 'partsUnsure' }), { wait: 'order' })
  } else {
    await settle()
  }
}

export function changePart(id: string, change: Partial<DraftPart>): void {
  useBring.setState(({ draft }) => ({ draft: withPart(draft, id, change) }))
}

/** Another option of the same moment takes the place of the one in use. */
export const takeInstead = (id: string): void =>
  useBring.setState(({ draft }) => {
    const level = draft.find((part) => part.id === id)?.level
    return {
      draft: draft.map((part) =>
        part.level === level ? { ...part, used: part.id === id, isSure: true } : part
      )
    }
  })

export const outOfDraft = (id: string): void =>
  useBring.setState(({ draft }) => ({ draft: draft.filter((part) => part.id !== id) }))

export const confirmOrder = once(async (): Promise<void> => {
  const { draft } = useBring.getState()
  if (draft.length > MOST_PARTS || useBuild.getState().reading) {
    return
  }
  tell('partsOrderYes')
  useBring.setState({
    draft: draft
      .map((part) => ({ ...part, isSure: true }))
      .toSorted((one, other) => one.level - other.level)
  })
  await settle()
})

async function settle(): Promise<void> {
  const [first] = toChoose(useBring.getState().draft)
  if (first) {
    add(say({ key: 'partsEither', params: { n: first.level } }), { wait: 'either' })
  } else {
    await join(false)
  }
}

export const chooseEither = once(async (part: DraftPart): Promise<void> => {
  add({ who: 'me', text: part.name })
  takeInstead(part.id)
  await settle()
})

export const loseSwaps = once(async (): Promise<void> => {
  tell('partsSwapsYes')
  await join(true)
})

async function join(withoutSwaps: boolean): Promise<void> {
  const { draft, drop, into } = useBring.getState()
  const isInside = (id: string): boolean => draft.some(({ from }) => from === id)
  // A build whose phase the person took out of the list is not of this one: it stays as it is.
  const inside = drop.filter(isInside)
  const isKeptApart = into !== null && drop.length > 0 && !isInside(into)
  const target = isKeptApart ? (inside[0] ?? null) : into
  const result = await joinPartsOfGuide({
    into: target,
    parts: draft.map(({ id, level, by, used }) => ({ id, level, by, used })),
    drop: inside.filter((id) => id !== target),
    withoutSwaps
  })
  if (typeof result === 'number') {
    add(say({ key: result === 1 ? 'partsSwapsOne' : 'partsSwaps', params: { n: result } }), {
      wait: 'swaps'
    })
  } else if (result) {
    arrived(target !== null)
  } else if (!tellError()) {
    add(say({ key: 'partsFailed' }))
  }
}

/** Leaves the build as it was. */
export function leaveParts(): void {
  useBring.setState(EMPTY)
}

function open(): void {
  if (!useBring.getState().open) {
    begin([])
    return
  }
  useShellPlace.setState({ chatting: true })
}

const current = (): Poe2KeptBuild | undefined =>
  useKeptBuilds.getState().kept.find((one) => one.current && one.isPlanner)

/** Back to the guide of the build in use, for the phases it does not have yet. */
export function moreParts(): void {
  const build = current()
  if (!build) {
    return
  }
  open()
  useBring.setState({ into: build.id, tray: [], draft: [], changed: null, drop: [], groups: [] })
  if (!build.guide || !openGuide(`https://${build.guide}`, false)) {
    add(say({ key: 'partsLink' }), { wait: 'link', page: null })
  }
}

/** The same from the list of its phases: what the person changed there waits for the new one. */
export function morePartsOfList(): void {
  const { into, draft } = useBring.getState()
  moreParts()
  if (into !== null && useBring.getState().into === into) {
    useBring.setState({ changed: { of: into, draft } })
  }
}

/** The phases of the build in use, to change. */
export async function editParts(): Promise<void> {
  const build = current()
  if (!build) {
    return
  }
  open()
  try {
    const inside = await insideOf(build.id)
    add(say({ key: 'partsEdit' }), {
      wait: 'order',
      into: build.id,
      drop: [],
      tray: [],
      draft: draftWith(inside, [])
    })
  } catch (error) {
    fail(error)
  }
}

/** Builds brought one by one, by an older version of the app or by the person, become one. */
export async function joinKept(builds: readonly Poe2KeptBuild[]): Promise<void> {
  const into = builds.find((one) => one.current) ?? builds[0]
  if (!into || useBuild.getState().reading) {
    return
  }
  open()
  tell('partsJoinYes')
  try {
    const each = await Promise.all(builds.map(({ id }) => insideOf(id)))
    const inside = each.flat()
    useBring.setState({
      into: into.id,
      drop: builds.map(({ id }) => id).filter((id) => id !== into.id),
      tray: [],
      // The level of one that was a build by itself was never looked at beside the others.
      draft: draftWith(
        each.filter(({ length }) => length > 1).flat(),
        each.filter(({ length }) => length === 1).flat()
      ).map((part) => ({
        ...part,
        from: inside.find(({ id }) => id === part.id)?.from ?? null
      }))
    })
  } catch (error) {
    fail(error)
    return
  }
  await review()
}
