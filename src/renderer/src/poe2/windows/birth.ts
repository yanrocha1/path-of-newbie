import { create } from 'zustand'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { TO_BE_BORN, type Birth } from '../../../../shared/poe2/windows/question'

/** The last conversation that was begun. It takes a second or two to exist, and what is typed for it
 *  in the small window meanwhile goes by a number of its own. */
export const useBirth = create<{ birth: Birth | null }>(() => ({ birth: null }))

export function conversationBegins(): void {
  useBirth.setState({ birth: { as: `${TO_BE_BORN}${createNonSecureContextUuid()}`, id: null } })
}

export function conversationExists(id: string): void {
  useBirth.setState(({ birth }) => ({ birth: birth && { ...birth, id } }))
}
