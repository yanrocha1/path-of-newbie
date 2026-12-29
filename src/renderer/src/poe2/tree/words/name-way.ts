import { create } from 'zustand'

/** Three ways to say names and sets over the tree, for the owner of the project to choose from:
 *  `next` names only the next point, `regions` a few of the big ones, `column` leaves it to the column. */
export type NameWay = 'next' | 'regions' | 'column'

const ASKED: Readonly<Record<string, NameWay>> = { A: 'next', B: 'regions', C: 'column' }

/** Null is the look of today. Only the proof page changes it, with `nomes=A`, `B` or `C`. */
export const useNameWay = create<{ way: NameWay | null }>(() => ({ way: null }))

export function readNameWay(search: string): void {
  useNameWay.setState({ way: ASKED[new URLSearchParams(search).get('nomes') ?? ''] ?? null })
}
