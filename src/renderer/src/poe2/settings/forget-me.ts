import { create } from 'zustand'
import { forgetNotices } from '../session-help/last-notices'
import { EVERY_AI } from '../ai/ai-registry'
import { forgetAtlasAnswers } from '../atlas/atlas-store'
import { forgetDocuments } from '../documents/documents-store'
import { selectChat } from '../chat/chat-selection'
import { eraseDrafts } from '../chat/unsent-drafts'
import { forgetGemMarks } from '../gem-order/gem-marks-store'
import { forgetLearning } from '../notebook/learn'
import { forgetClicked } from '../playing/click-point'
import { forgetByHand } from '../playing/live-character'
import {
  savePreferences,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import { isAtlasSummaryEmpty } from '../preferences/told-atlas'
import { forgetInStorageCopy, withStorageKept } from './kept-storage'

/** Whether it was asked for since the app opened: whoever asked is told there how it ended.
 *  `finishing`: how the notice's own press goes, kept here because the notice changes sides. */
export const useForgetAsked = create<{ asked: boolean; finishing: 'busy' | 'failed' | null }>(
  () => ({ asked: false, finishing: null })
)

/** Erases what the person wrote about themself and begins again: every conversation until now is
 *  only to read. False when a copy may still be in the app's data. When it stops halfway nothing goes
 *  on by itself: the next opening only asks, in `UnfinishedForget`. */
export async function forgetMe(): Promise<boolean> {
  useForgetAsked.setState({ asked: true })
  // Before the conversations close: what is written in one that closes goes along to the next.
  const erasingDrafts = eraseDrafts()
  // Some have the names the person gave to their builds.
  forgetNotices()
  forgetLearning()
  const { forgets } = usePoe2Preferences.getState()
  updatePreferences({
    nickname: '',
    agentName: '',
    aboutMe: '',
    notes: null,
    noteAbout: {},
    erased: [],
    asks: [],
    asksRefused: [],
    suggested: [],
    forgets: forgets + 1,
    storageRenewed: false
  })
  for (const { id } of EVERY_AI) {
    selectChat(id, { kind: 'new' })
  }
  try {
    // The mark first: closed anywhere after it, the next opening asks. The rest does not wait for it
    // to work, and comes before any copy: the window may have the answers of an older version.
    await savePreferences().catch(() => undefined)
    const draftsGone = await erasingDrafts
    const answersGone = await forgetAtlasAnswers()
    forgetClicked()
    forgetGemMarks()
    const marksGone = await forgetByHand()
    await forgetInStorageCopy()
    // First: from this file main knows which conversations can no longer go on.
    await savePreferences()
    const copiesGone = await withStorageKept(() => window.api.poe2Forget.eraseCopies())
    if (copiesGone) {
      forgetDocuments()
    }
    const erased = copiesGone && draftsGone && answersGone && marksGone && isAtlasSummaryEmpty()
    if (erased) {
      updatePreferences({ storageRenewed: true })
    }
    return erased
  } catch (error) {
    console.error('[poe2] not everything about the person was erased', error)
    return false
  }
}
