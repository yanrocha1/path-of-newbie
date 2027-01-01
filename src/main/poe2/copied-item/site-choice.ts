import type { PanelUnsought } from '../../../shared/poe2/windows/panel'
import { readAsksSite, saveAsksSite, type AsksSite } from '../trade-value/trade-value-setting'

/** Whether a copied item is looked for on the trade site: the person's choice, and whether they were
 *  told of it. Nothing may be asked before both say so. */
export function createSiteChoice(outside: {
  readonly folder: () => string
  /** From this very moment nothing more may be asked. */
  readonly stopped: () => void
}) {
  /** What holds now, and what is written: on holds only once it is kept. */
  let now: AsksSite = { on: false, told: 'no' }
  let wanted = false
  let asked = 0
  let saving: Promise<void> = Promise.resolve()

  /** One write at a time, and always of the latest. */
  function keep(): Promise<void> {
    saving = saving
      .catch(() => {})
      .then(() => saveAsksSite(outside.folder(), { on: wanted, told: now.told }))
    return saving
  }

  return {
    isOn: (): boolean => now.on,
    isUntold: (): boolean => now.told !== 'closed',
    mayAsk: (): boolean => now.on && now.told !== 'no',
    /** Why nothing is asked, for who has to say it. */
    unsought: (): PanelUnsought | null => (!now.on ? 'off' : now.told === 'no' ? 'untold' : null),
    async load(): Promise<void> {
      now = await readAsksSite(outside.folder())
      wanted = now.on
    },
    async turn(on: boolean): Promise<void> {
      asked += 1
      const mine = asked
      wanted = on
      now = { ...now, on: now.on && on }
      if (!on) {
        outside.stopped()
      }
      try {
        await keep()
      } catch (error) {
        if (mine === asked) {
          wanted = now.on
        }
        throw error
      }
      if (mine === asked) {
        now = { ...now, on }
      }
    },
    /** The notice is in sight, or was answered. One that is not kept is said again in the next start. */
    async tell(told: 'shown' | 'closed'): Promise<void> {
      if (now.told === told || now.told === 'closed') {
        return
      }
      now = { ...now, told }
      await keep().catch((error: NodeJS.ErrnoException) =>
        console.warn('[poe2] that the trade site was explained was not kept', error.code)
      )
    }
  }
}
