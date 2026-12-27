import { withTimeoutResult } from '../../../../shared/concurrency/promise-timeout-fallback'
import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { modeOfChat } from '../access/ai-access-store'
import type { AiEntry } from '../ai/ai-registry'
import { savePreferences } from '../preferences/preferences-store'
import { placeKnown } from './chat-place'
import { keepUnasked, newQuestionScope } from './new-question'
import { checkInstalled, isKnownInstalled } from './use-account'

/** Longer than this and a step is not coming: the person gets the field back. Each step has its own
 *  time, so a slow PC that goes on answering is only slow. */
const STEP_WAITS_MS = 45_000

type NotReady = 'not-installed' | 'folder-failed' | 'other-build' | 'failed'
/** `atMost`: the access of the conversation it goes on from. */
type Ready = { readonly atMost: AiAccessMode | undefined }

async function saved(): Promise<boolean> {
  try {
    await savePreferences()
    return true
  } catch (error) {
    console.error('[poe2] the conversation folder is unavailable', error)
    return false
  }
}

function didNotCome(what: string): 'failed' {
  console.error('[poe2] what a conversation needs to begin did not come:', what)
  return 'failed'
}

/** Whether the program is there and the AI has its file, before any conversation begins. Nothing is
 *  waited for between this and the beginning, or another build could come in between. */
export async function readyToLaunch(
  ai: AiEntry,
  text: string,
  goesOnFrom?: string
): Promise<Ready | NotReady> {
  const inTime = <T>(step: Promise<T>) => withTimeoutResult(step, STEP_WAITS_MS)
  if (!(await inTime(placeKnown())).ok) {
    return didNotCome('build')
  }
  const askedIn = newQuestionScope()
  const looked = await inTime(checkInstalled(ai))
  // One found before is not gone because looking again takes long.
  if (!looked.ok && !isKnownInstalled(ai)) {
    return didNotCome('program')
  }
  if (looked.ok && !looked.value) {
    return 'not-installed'
  }
  const kept = await inTime(saved())
  if (!kept.ok) {
    return didNotCome('folder')
  }
  if (!kept.value) {
    return 'folder-failed'
  }
  const atMost = goesOnFrom === undefined ? undefined : await modeOfChat(goesOnFrom)
  if (newQuestionScope() === askedIn) {
    return { atMost }
  }
  // Asked of one build, it is not for the AI to answer of the other.
  keepUnasked(text, askedIn)
  return 'other-build'
}
