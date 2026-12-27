import { createContext } from 'react'

/** Whether a notice of the app is the one on the screen. One that leaves by itself counts its time
 *  only then, or it would be lost while it waits for its turn. */
export const NoticeShown = createContext(true)
