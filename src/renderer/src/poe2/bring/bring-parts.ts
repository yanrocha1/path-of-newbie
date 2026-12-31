import {
  byGuide,
  groupParts,
  isSameContent,
  layOut,
  ONE_GUIDE,
  MOST_PARTS,
  pickOfNow,
  toJoin,
  withSaid,
  type KeptFiles,
  type Poe2BroughtBuild,
  type Poe2KeptPart
} from '../../../../shared/poe2/build'
import { importBroughtBuild, joinPartsOfGuide, useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import {
  arrived,
  backToBuild,
  inUseNow,
  endBring,
  goOnOrBegin,
  hasBuildCome,
  isGoingOn,
  nameOf,
  readingEnds,
  setAside,
  take,
  tellError
} from './bring-flow'
import { add, say, useBring, type Say } from './bring-state'
import { once } from './one-answer'
import {
  draftWith,
  isOfManyGuides,
  toChoose,
  withPart,
  withUnused,
  type DraftPart
} from './parts-draft'
import { targetOf } from './parts-target'

export const tell = (key: Say['key'], params?: Say['params']): void =>
  add({ who: 'me', say: { key, ...(params && { params }) } })

/** What arrived waits beside the others until the person says that was all: nothing changes yet. What is no
 *  phase is said by its name, and stops none of the others. */
export async function trayTakes({ ids, out }: KeptFiles): Promise<void> {
  await readingEnds()
  const wasOpen = isGoingOn()
  goOnOrBegin()
  const brought = await window.api.poe2Build.listBrought()
  const { tray: before, said, picked } = useBring.getState()
  const inTray = new Set([...before.map(({ id }) => id), ...ids])
  const tray = brought.filter(({ id }) => inTray.has(id)).toReversed()
  const again = cameAgain(before, tray)
  const nowOf = (id: string): string => again.get(id)?.id ?? id
  useBring.setState({
    out: [
      ...out,
      ...[...again.values()].map(({ file }) => ({ name: file, why: 'again' as const }))
    ],
    said: Object.fromEntries(Object.entries(said).map(([id, level]) => [nowOf(id), level])),
    picked: picked.map((one) => pickOfNow(one, nowOf))
  })
  if (tray.length === 0) {
    return
  }
  if (!wasOpen && usePoe2Preferences.getState().character === 'build') {
    add(say({ key: 'partsYoursKept' }))
  }
  useBring.setState({ ...setAside(), tray, wait: 'guide' })
}

/** The same file brought once more takes the place of the one before it, with what the person said of it. */
function cameAgain(
  before: readonly Poe2BroughtBuild[],
  now: readonly Poe2BroughtBuild[]
): ReadonlyMap<string, Poe2BroughtBuild> {
  const isIn = (all: readonly Poe2BroughtBuild[], id: string): boolean =>
    all.some((one) => one.id === id)
  return new Map(
    before.flatMap((old) => {
      const same = isIn(now, old.id)
        ? undefined
        : now.find(
            (one) => !isIn(before, one.id) && one.file === old.file && isSameContent(one, old)
          )
      return same ? [[old.id, same] as const] : []
    })
  )
}

/** The level a phase begins at, by the person. */
export const sayLevel = (id: string, level: number): void =>
  useBring.setState(({ said }) => ({ said: { ...said, [id]: level } }))

/** This one of two for the same level, or all of a class or of a guide. */
export const pickPart = (id: string): void =>
  useBring.setState(({ picked }) => ({ picked: [...picked.filter((one) => one !== id), id] }))

export const outOfTray = (id: string): void =>
  useBring.setState(({ tray }) => ({ tray: tray.filter((one) => one.id !== id) }))

/** The person says there is no other phase to bring. What the list shows is what is joined. */
export const finishParts = once(async (): Promise<void> => {
  const { tray, said, picked } = useBring.getState()
  if (tray.length === 0 || useBuild.getState().reading) {
    return
  }
  tell('partsArrived', { n: tray.length })
  const { others, apart } = layOut(tray, { said, picked })
  const own = tray.filter((one) => !others.includes(one) && !apart.includes(one))
  const { groups } = groupParts(own)
  if (groups.length > 1) {
    add(say({ key: 'partsGuides', params: { n: groups.length } }), { wait: 'group', groups })
  } else {
    await goOnWith(own)
  }
})

/** Two guides in one build, because the person asked: in the question, or from the list of what came. */
export const joinGuides = once(async (): Promise<void> => {
  tell('partsAllSame')
  const { groups, tray, said, picked } = useBring.getState()
  const all = groups.length > 0 ? groups : layOut(tray, { said, picked }).guides
  await goOnWith(all.flat())
})

/** Files whose names seem of two guides are all of one: the list shows them together. */
export const sayOneGuide = (): void => pickPart(ONE_GUIDE)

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

/** Another phase of that build, or a build of its own: in the place of the one in use, or only kept. */
export const answerTarget = once(async (as: 'phase' | 'use' | 'keep'): Promise<void> => {
  tell(TARGET_ANSWERS[as])
  const { groups, into } = useBring.getState()
  useBring.setState({ placed: as === 'phase' ? null : as })
  await put(groups.flat(), as === 'phase' ? into : null, as !== 'phase')
})

export const TARGET_ANSWERS = {
  phase: 'partsOfThisYes',
  use: 'placeUse',
  keep: 'placeKeep'
} as const

type Inside = Poe2KeptPart & { readonly from: string }

export async function insideOf(id: string): Promise<readonly Inside[]> {
  const parts = await window.api.poe2Build.partsOf(id)
  return parts.map((part) => ({ ...part, from: id }))
}

/** `isAnother`: they were told it stays apart, so it takes the place of none. */
async function put(
  parts: readonly Poe2BroughtBuild[],
  into: string | null,
  isAnother = false
): Promise<void> {
  const [only] = parts
  if (into === null && only && parts.length === 1) {
    await take(() => importBroughtBuild(only.id, isAnother))
    return
  }
  try {
    const { changed } = useBring.getState()
    const mine = changed?.of === into ? changed : null
    const inside = mine?.draft ?? (into === null ? [] : await insideOf(into))
    if (into !== null && inside.length === 0) {
      // An older version of the app kept too little of it to put anything beside.
      add(say({ key: 'partsTooOld' }))
      await put(parts, null, true)
      return
    }
    const isStill = ({ id }: DraftPart): boolean =>
      into !== null || parts.some((part) => part.id === id)
    const { said, picked } = useBring.getState()
    // Each guide by itself: what is beside a file is only of its own guide.
    const asOne = { said, picked: [...picked, ONE_GUIDE] }
    const laid = byGuide(parts).flatMap((all) => toJoin(layOut(all, asOne).parts))
    const inUse = new Set(laid.flatMap(({ id, used }) => (used ? [id] : [])))
    const mayStay = parts.filter(({ id }) => inUse.has(id))
    // They saw the list as it is now, with every level that was only a guess.
    const draft =
      into === null && !mine && !isOfManyGuides(parts)
        ? laid.map((part) => ({ ...part, isSure: true }))
        : withUnused(draftWith(inside, withSaid(mayStay, said)).filter(isStill), laid)
    const wasUnused = new Set([...inside, ...laid].flatMap(({ id, used }) => (used ? [] : [id])))
    const isNewVersion = draft.some(({ id, used }) => !used && !wasUnused.has(id))
    if (isNewVersion) {
      add(say({ key: 'partsVersionKept' }))
    }
    useBring.setState({ into, drop: mine?.drop ?? [], changed: null, draft })
    if (mine && into !== null) {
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

export function fail(error: unknown): void {
  console.error('[poe2] the phases of the build were not read', error)
  add(say({ key: 'partsFailed' }))
}

export async function review(): Promise<void> {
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
  useBring.setState(({ draft, tray }) => ({
    draft: draft.filter((part) => part.id !== id),
    tray: tray.filter((one) => one.id !== id)
  }))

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
  const before = inUseNow()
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
    await arrived(target !== null, target === null ? before : null)
  } else if (!tellError()) {
    add(say({ key: 'partsFailed' }))
  }
}

/** Leaves the build as it was. */
export function leaveParts(): void {
  if (hasBuildCome()) {
    tell('partsLeave')
    backToBuild()
  } else {
    endBring()
  }
}
