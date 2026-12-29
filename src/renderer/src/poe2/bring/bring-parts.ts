import {
  groupParts,
  MOST_PARTS,
  type KeptFiles,
  type Poe2BroughtBuild,
  type Poe2KeptBuild,
  type Poe2KeptPart
} from '../../../../shared/poe2/build'
import { importBroughtBuild, joinPartsOfGuide, useBuild } from '../build/current-build'
import { usePoe2Preferences } from '../preferences/preferences-store'
import {
  arrived,
  backToBuild,
  endBring,
  goOnOrBegin,
  hasBuildCome,
  isGoingOn,
  readingEnds,
  setAside,
  take,
  tellError
} from './bring-flow'
import { add, say, useBring, type Say } from './bring-state'
import { once } from './one-answer'
import { draftWith, isOfManyGuides, toChoose, withPart, type DraftPart } from './parts-draft'
import { targetOf } from './parts-target'

export const tell = (key: Say['key'], params?: Say['params']): void =>
  add({ who: 'me', say: { key, ...(params && { params }) } })

/** What arrived waits beside the others until the person says that was all: nothing changes yet. */
export async function trayTakes({ ids, refused }: KeptFiles): Promise<void> {
  await readingEnds()
  const wasOpen = isGoingOn()
  goOnOrBegin()
  const brought = await window.api.poe2Build.listBrought()
  const inTray = new Set([...useBring.getState().tray.map(({ id }) => id), ...ids])
  const tray = brought.filter(({ id }) => inTray.has(id)).toReversed()
  if (refused > 0) {
    add(say({ key: refused === 1 ? 'partsRefusedOne' : 'partsRefused', params: { n: refused } }))
  }
  if (tray.length === 0) {
    return
  }
  if (!wasOpen && usePoe2Preferences.getState().character === 'build') {
    add(say({ key: 'partsYoursKept' }))
  }
  useBring.setState({ ...setAside(), tray, wait: 'guide' })
}

export const outOfTray = (id: string): void =>
  useBring.setState(({ tray }) => ({ tray: tray.filter((one) => one.id !== id) }))

/** The person says there is no other phase to bring. */
export const finishParts = once(async (): Promise<void> => {
  const { tray } = useBring.getState()
  if (tray.length === 0 || useBuild.getState().reading) {
    return
  }
  tell('partsArrived', { n: tray.length })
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

export async function insideOf(id: string): Promise<readonly Inside[]> {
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
    const mine = changed?.of === into ? changed : null
    const inside = mine?.draft ?? (into === null ? [] : await insideOf(into))
    if (into !== null && inside.length === 0) {
      // An older version of the app kept too little of it to put anything beside.
      add(say({ key: 'partsTooOld' }))
      await put(parts, null)
      return
    }
    const isStill = ({ id }: DraftPart): boolean =>
      into !== null || parts.some((part) => part.id === id)
    const draft = draftWith(inside, parts).filter(isStill)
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
  if (hasBuildCome()) {
    tell('partsLeave')
    backToBuild()
  } else {
    endBring()
  }
}
