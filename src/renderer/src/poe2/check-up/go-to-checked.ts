import { create } from 'zustand'
import { showGearOf } from '../build/gear-view'
import { closeTip } from '../game-tip/tip-store'
import { openTab, useShellPlace } from '../shell/shell-place'
import type { CheckNotice } from './check-notice'

/** The point of the tree a notice leads to, until the person chooses another or leaves the tree. */
export const useAskedPoint = create<{ id: number | null }>(() => ({ id: null }))

export function forgetAskedPoint(): void {
  if (useAskedPoint.getState().id !== null) {
    useAskedPoint.setState({ id: null })
  }
}

/** Takes the person to what the notice is about. It only looks: nothing changes in the build. */
export function goToChecked({
  goesTo,
  targets,
  point
}: Pick<CheckNotice, 'goesTo' | 'targets' | 'point'>): void {
  const target = goesTo ?? targets[0]
  if (target === 'tree') {
    useAskedPoint.setState({ id: point ?? null })
    openTab('tree')
    const stop = useShellPlace.subscribe(({ tab }) => {
      if (tab !== 'tree') {
        stop()
        forgetAskedPoint()
      }
    })
    return
  }
  const place = target?.startsWith('item:') ? target.slice('item:'.length) : null
  // What is checked is the build, not what the person wears.
  if (place) {
    showGearOf('goal')
  }
  // It is lit first, and only what is lit is on the screen.
  requestAnimationFrame(() => {
    // What it is about scrolls away, and the hint would be left over something else.
    closeTip()
    const lit = document.querySelector<HTMLElement>(
      place
        ? `.build [data-whose="goal"] [data-place="${place}"]`
        : target?.startsWith('gem:')
          ? '.build .gem.checked'
          : '.build .checked'
    )
    const shown = lit ?? document.querySelector<HTMLElement>('.build .checked')
    shown?.scrollIntoView({ block: 'center' })
    shown?.focus({ preventScroll: true })
  })
}
