import { createContext } from 'react'

/** How the Build tab shows the two: `A`, two boards side by side; `B`, a large one that changes. */
export type GearLayout = 'A' | 'B'
export const GEAR_LAYOUT: GearLayout = 'B'

/** Only the pictures give another. */
export const GearLayoutChoice = createContext<GearLayout>(GEAR_LAYOUT)
