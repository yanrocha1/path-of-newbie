import { create } from 'zustand'
import type { CheckTarget } from './check-notice'

export type { CheckTarget }

/** The pieces of the notice the person is on. The conversation's own marks are apart from these. */
const useCheckLight = create<{ targets: readonly CheckTarget[] }>(() => ({ targets: [] }))

export function lightChecked(targets: readonly CheckTarget[]): void {
  if (useCheckLight.getState().targets.join() !== targets.join()) {
    useCheckLight.setState({ targets })
  }
}

export function useIsChecked(targets: readonly CheckTarget[]): boolean {
  return useCheckLight((state) => targets.some((target) => state.targets.includes(target)))
}

/** The classes a piece takes while a notice points at it. */
export function useCheckedClass(target: CheckTarget): string {
  return useCheckLight(({ targets }) => (targets.includes(target) ? 'lit checked' : ''))
}
