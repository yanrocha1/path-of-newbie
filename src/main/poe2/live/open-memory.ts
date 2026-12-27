import { setTimeout as wait } from 'node:timers/promises'
import {
  eraseMemory,
  newMemory,
  readMemory,
  turnOn,
  wasTurnedOff,
  type LiveMemory
} from './live-memory'

const OPEN_AGAIN_MS = 1000

/** `held`: another program has the file, and it is to be asked again. */
export async function openMemory(folder: string): Promise<LiveMemory | 'off' | 'held'> {
  if (await wasTurnedOff(folder)) {
    // One left behind by an erasing that was cut short.
    await eraseMemory(folder)
    return 'off'
  }
  try {
    // On from the first time. The AI is told of nothing the game wrote until the person was told.
    return (await readMemory(folder)) ?? { ...newMemory(), untold: true }
  } catch (error) {
    console.error('[poe2] what is kept of the game is held', (error as { code?: string }).code)
    return 'held'
  }
}

/** For who turns it on: a fresh one only where nothing is kept, and never over one that is held. */
export const openOrTurnOn = async (folder: string): Promise<LiveMemory | 'held'> => {
  const opened = (await wasTurnedOff(folder)) ? 'off' : await openMemory(folder)
  return opened === 'off' ? turnOn(folder) : opened
}

export async function onceFree(open: () => Promise<boolean>): Promise<void> {
  while (!(await open())) {
    await wait(OPEN_AGAIN_MS, undefined, { ref: false })
  }
}
