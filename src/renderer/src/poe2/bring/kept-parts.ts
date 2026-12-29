import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useShellPlace } from '../shell/shell-place'
import { beginBeside, isWaiting, showBring } from './bring-flow'
import { openGuide, reopenGuide } from './bring-guide'
import { fail, insideOf, review, tell } from './bring-parts'
import { add, say, useBring, type Talk } from './bring-state'
import { draftWith } from './parts-draft'

/** What the person left in the middle, when it is this: pressed again, it goes on as it was. */
function goesOn(isThis: (talk: Talk) => boolean): boolean {
  const talk = useBring.getState()
  const isLeft = !useShellPlace.getState().bringing && isWaiting(talk) && isThis(talk)
  if (isLeft) {
    showBring()
  }
  return isLeft
}

const current = (): Poe2KeptBuild | undefined =>
  useKeptBuilds.getState().kept.find((one) => one.current && one.isPlanner)

/** Back to the guide of the build in use, for the phases it does not have yet. */
export function moreParts(): void {
  const build = current()
  if (!build) {
    return
  }
  if (goesOn(({ wait, into }) => into === build.id && wait !== 'target')) {
    const { wait, drop } = useBring.getState()
    if (wait === 'order' && drop.length === 0) {
      morePartsOfList()
    } else if (wait === 'guide') {
      reopenGuide()
    }
    return
  }
  beginBeside()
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
    useBring.setState({ changed: { of: into, draft, drop: [] } })
  }
}

/** The phases of the build in use, to change. */
export async function editParts(): Promise<void> {
  const build = current()
  if (!build) {
    return
  }
  if (goesOn(({ wait, into, drop }) => wait === 'order' && into === build.id && !drop.length)) {
    return
  }
  beginBeside()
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
  if (goesOn((talk) => talk.into === into.id && talk.drop.length > 0)) {
    return
  }
  beginBeside()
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
