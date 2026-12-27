import { create } from 'zustand'
import type { AgentFaceId } from '../../../../shared/poe2/player'

/** The face picked for the conversation about to begin; null keeps the usual one. */
export const useNextFace = create<{ face: AgentFaceId | null }>(() => ({ face: null }))
