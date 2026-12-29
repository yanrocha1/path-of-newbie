// An item copied with the conversation closed, in tabs other than Playing.
import { inApp } from '../playing/pretend-app.fixture-data'

export const inBuild = inApp({ tab: 'build', isNew: true })
export const inTree = inApp({ tab: 'tree', isNew: true })
export const inAtlas = inApp({ tab: 'atlas', isNew: true })
export const inShopping = inApp({ tab: 'shop', isNew: true })
export const inPlaying = inApp({ tab: 'playing', isNew: true })
