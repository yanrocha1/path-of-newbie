import { useEffect } from 'react'
import { create } from 'zustand'
import type { AheadLack, AheadWhere, LiveAhead } from '../../../../shared/poe2/live'
import { useOwnNumbersKey } from './own-numbers-store'

/** A few points taken one after the other are measured once. */
const WAIT_MS = 1200

type AheadState = {
  /** What `ahead` is of; another level, point or piece of the person's is another. */
  readonly of: string | null
  readonly ahead: LiveAhead | null
  readonly where: { readonly of: AheadLack; readonly read: AheadWhere | 'calculating' } | null
}

/** What the build will ask of the person in play. */
export const useAheadStore = create<AheadState>(() => ({ of: null, ahead: null, where: null }))

let wanted: string | null = null

async function measure(key: string): Promise<void> {
  try {
    const ahead = await window.api.poe2Live.ahead()
    // One that could not be measured is asked again the next time somebody shows it.
    if (wanted === key && ahead) {
      useAheadStore.setState({ of: key, ahead, where: null })
    }
  } catch (error) {
    console.error('[poe2] what the build will ask was not measured', error)
  }
  if (wanted === key) {
    wanted = null
  }
}

/** Measures while somebody shows it. Null when nobody is being followed, or it is not known yet. */
export function useAhead(): Pick<AheadState, 'where'> & { ahead: LiveAhead | null } {
  const key = useOwnNumbersKey()
  const { of, ahead, where } = useAheadStore()
  useEffect(() => {
    if (key === null || useAheadStore.getState().of === key) {
      wanted = null
      return
    }
    const timer = setTimeout(() => {
      if (wanted !== key) {
        wanted = key
        void measure(key)
      }
    }, WAIT_MS)
    return () => clearTimeout(timer)
  }, [key])
  const isMine = key !== null && of === key
  return { ahead: isMine ? ahead : null, where: isMine ? where : null }
}

const isSame = (a: AheadLack | null, b: AheadLack | null | undefined): boolean =>
  JSON.stringify(a) === JSON.stringify(b)

/** The person asked where to get it. An answer about something else is not shown. */
export async function askWhereToGet(): Promise<void> {
  const { ahead, where } = useAheadStore.getState()
  const lack = ahead?.next
  const isKnown =
    where && isSame(where.of, lack) && (where.read === 'calculating' || !where.read.missed)
  if (!lack || isKnown) {
    return
  }
  useAheadStore.setState({ where: { of: lack, read: 'calculating' } })
  const settle = (read: AheadWhere | null): void => {
    if (isSame(lack, useAheadStore.getState().where?.of)) {
      useAheadStore.setState({ where: read && { of: lack, read } })
    }
  }
  try {
    const read = await window.api.poe2Live.whereToGet()
    settle(isSame(lack, read.of) || (read.of === null && read.missed) ? read : null)
  } catch (error) {
    console.error('[poe2] where to get it was not measured', error)
    settle({ of: lack, rows: [], missed: true })
  }
}
