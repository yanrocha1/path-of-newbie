import { useLayoutEffect } from 'react'
import { create } from 'zustand'
import { useBothSides } from '../shell/use-chat-visible'

/** The item whose whole answer the tab of Playing shows now. */
const useWhole = create<{ item: string | null }>(() => ({ item: null }))

/** Said by whoever shows it, so that it is never missing on both sides. */
export function useShowsWhole(item: string | null): void {
  useLayoutEffect(() => {
    useWhole.setState({ item })
    return () => useWhole.setState({ item: null })
  }, [item])
}

export function useWholeBeside(item: string | null): boolean {
  const shown = useWhole((state) => state.item)
  return useBothSides() && item !== null && shown === item
}
