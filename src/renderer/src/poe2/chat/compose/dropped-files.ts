import { create } from 'zustand'

/** The message boxes on the screen that take files, the newest last. */
const takers: ((files: readonly File[]) => void)[] = []

/** Files are being dragged over the conversation. */
export const useDragging = create<{ over: boolean }>(() => ({ over: false }))

export function takesFiles(taker: (files: readonly File[]) => void): () => void {
  takers.push(taker)
  return () => {
    takers.splice(takers.indexOf(taker), 1)
  }
}

export const canTakeFiles = (): boolean => takers.length > 0

/** Hands files to the message box on the screen. False when there is none. */
export function giveFiles(files: readonly File[]): boolean {
  const taker = takers.at(-1)
  taker?.(files)
  return taker !== undefined
}
