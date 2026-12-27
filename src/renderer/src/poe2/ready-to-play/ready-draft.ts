import { create } from 'zustand'
import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { turnThings, type ShownThing, type ThingId } from './things'

/** What the person switched in the first run. Nothing of it counts before they go on, and closing the
 *  app forgets it. */
export const useReadyDraft = create<{
  wants: Readonly<Partial<Record<ThingId, boolean>>>
  access: AiAccessMode | null
}>(() => ({ wants: {}, access: null }))

export const forgetDraft = (): void => useReadyDraft.setState({ wants: {}, access: null })

export const wantThing = (id: ThingId, on: boolean): void =>
  useReadyDraft.setState(({ wants }) => ({ wants: { ...wants, [id]: on } }))

/** On, unless the person says or once said otherwise. */
export const isWanted = (
  { id, isOn, isOffByChoice }: ShownThing,
  wants: Readonly<Partial<Record<ThingId, boolean>>>
): boolean => wants[id] ?? (isOn || !isOffByChoice)

/** The person saw the screen and went on: also what was already on is now their own choice. */
export async function applyDraft(things: readonly ShownThing[]): Promise<readonly ThingId[]> {
  const { wants, access } = useReadyDraft.getState()
  const failed = await turnThings(
    things
      .map((thing) => ({ id: thing.id, on: isWanted(thing, wants), thing }))
      .filter(({ on, thing }) => on !== thing.isOn || thing.isUntold)
  )
  if (access !== null) {
    await window.api.poe2AiAccess
      .setNewChatMode(access)
      .catch((error: unknown) => console.error('[poe2] what the AI may do was not kept', error))
  }
  return failed
}
