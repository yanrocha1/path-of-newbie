import { ipcMain } from 'electron'
import { POE2_LIVE_CHANNELS, type WeaponSet } from '../../../shared/poe2/live'
import { onlyApp, quietly } from './live-ipc-guards'
import type { personNow } from './person-now'

function weaponSetAsked(raw: unknown): WeaponSet {
  if (raw !== undefined && raw !== 1 && raw !== 2) {
    throw new Error('Blocked by Path of Newbie: invalid weapon set')
  }
  return raw ?? 1
}

export function registerNumbers({
  ready,
  numbers,
  lastNumbers
}: Pick<ReturnType<typeof personNow>, 'numbers' | 'lastNumbers'> & {
  readonly ready: Promise<void>
}): void {
  ipcMain.handle(POE2_LIVE_CHANNELS.numbers, async (event, weaponSet: unknown) => {
    onlyApp(event)
    return quietly(numbers(weaponSetAsked(weaponSet)))
  })
  ipcMain.handle(POE2_LIVE_CHANNELS.lastNumbers, async (event, weaponSet: unknown) => {
    onlyApp(event)
    await ready
    return quietly(lastNumbers(weaponSetAsked(weaponSet)))
  })
}
