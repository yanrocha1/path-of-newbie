import { useLayoutEffect, useRef } from 'react'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { isAtlasInDoubt } from '../atlas/atlas-whose'
import { GENERAL } from './chat-builds'
import { chatOwner, currentPlace, isPlaceKnown, useChatPlace, usePlaceKnown } from './chat-place'
import { readAttachedFiles, setAttachedFiles, withFiles } from './compose/attached-files'
import { readPrints, setPrints } from './compose/prints'
import type { OpeningMessage } from './Opening'

// What is being written before a conversation exists: kept like any other draft, each build's own, so
// changing the AI or the build, or closing the app, loses nothing.

export const WITHOUT_BUILD = 'poe2-new-chat'
/** Until the saved build is read nobody knows whose the words are. */
const NOT_YET_KNOWN = `${WITHOUT_BUILD}:reading`

function scopeOf(id: string, isKnown: boolean): string {
  if (!isKnown) {
    return NOT_YET_KNOWN
  }
  // Two builds in doubt share the id, so the build says which it is.
  const whose = isAtlasInDoubt(id) ? `${id}${chatOwner()?.key ?? ''}` : id
  return whose === GENERAL ? WITHOUT_BUILD : `${WITHOUT_BUILD}:of ${whose}`
}

/** Where the new question for the build on the screen is kept. */
export const newQuestionScope = (): string => scopeOf(currentPlace().id, isPlaceKnown())

export function useNewQuestionScope(): string {
  const { id } = useChatPlace()
  return scopeOf(id, usePlaceKnown())
}

export const newQuestion = (scope = newQuestionScope()): string =>
  readNativeChatComposerDraft(scope).text

export function writeNewQuestion(text: string, scope = newQuestionScope()): void {
  updateNativeChatComposerDraft(scope, { text }, 'immediate')
}

const joined = (before: string, added: string): string =>
  before.trim() ? `${before.trimEnd()}\n\n${added}` : added

/** After what is already written there. */
export const addToNewQuestion = (text: string, scope = newQuestionScope()): void =>
  writeNewQuestion(joined(newQuestion(scope), text), scope)

function carry(source: string, target: string): void {
  const { text } = readNativeChatComposerDraft(source)
  const prints = readPrints(source)
  if (text.trim()) {
    const written = readNativeChatComposerDraft(target).text
    updateNativeChatComposerDraft(target, { text: joined(written, text) }, 'immediate')
    updateNativeChatComposerDraft(source, { text: '' }, 'immediate')
  }
  if (prints.length > 0) {
    setPrints(target, [...readPrints(target), ...prints])
    setPrints(source, [])
  }
  const files = readAttachedFiles(source)
  if (files.length > 0) {
    setAttachedFiles(target, [...readAttachedFiles(target), ...files])
    setAttachedFiles(source, [])
  }
}

/** What was written in a conversation that gives its place to another goes along. */
export const takeDraftAlong = (from: string, to: string): void =>
  carry(structuredAgentSessionDraftScopeKey(from), structuredAgentSessionDraftScopeKey(to))

/** The same, without another conversation yet. */
export const draftToNewQuestion = (from: string, scope = newQuestionScope()): void =>
  carry(structuredAgentSessionDraftScopeKey(from), scope)

/** A message that began no conversation, back where it was asked: once, after other words there.
 *  `always`: also when Orca did not give it back. */
export function returnUnsent(
  from: string,
  { text, prints, files = [] }: OpeningMessage,
  scope: string,
  always: boolean
): void {
  const source = structuredAgentSessionDraftScopeKey(from)
  // Orca gave it back to the conversation that did not begin, with its files as words.
  const sent = withFiles(text, files).trim()
  const given = readNativeChatComposerDraft(source).text.trimEnd()
  const isBack = given.endsWith(sent)
  if (isBack) {
    updateNativeChatComposerDraft(
      source,
      { text: given.slice(0, given.length - sent.length), images: [] },
      'immediate'
    )
  }
  const stayed = newQuestion(scope).trim() === text.trim()
  carry(source, scope)
  if (stayed || !(isBack || always)) {
    return
  }
  addToNewQuestion(text, scope)
  const heldPrints = readPrints(scope)
  setPrints(scope, [
    ...heldPrints,
    ...prints.filter(({ id }) => !heldPrints.some((held) => held.id === id))
  ])
  const heldFiles = readAttachedFiles(scope)
  setAttachedFiles(scope, [
    ...heldFiles,
    ...files.filter(({ id }) => !heldFiles.some((held) => held.id === id))
  ])
}

/** What was being written there, once another question began the conversation that is now in front. */
export const draftToChat = (to: string, scope: string): void =>
  carry(scope, structuredAgentSessionDraftScopeKey(to))

/** It arrived, so it must not come back; other words written since stay. */
export function dropSentQuestion(scope: string, sent: string): void {
  if (readNativeChatComposerDraft(scope).text.trim() === sent) {
    updateNativeChatComposerDraft(scope, { text: '' }, 'immediate')
    setPrints(scope, [])
    setAttachedFiles(scope, [])
  }
}

/** Whether the words written there go with the build that is on the screen now. */
function goesAlong(from: string, to: string, isSameBuild: boolean, isFieldShown: boolean): boolean {
  if (from === NOT_YET_KNOWN) {
    return true
  }
  if (from === WITHOUT_BUILD) {
    // Written before bringing the build: left behind, they would look lost.
    return isFieldShown && !readNativeChatComposerDraft(to).text.trim()
  }
  // The person said which one it is, or it got a place of its own.
  return isSameBuild && isAtlasInDoubt(from.slice(`${WITHOUT_BUILD}:of `.length)[0] ?? '')
}

/** What did not leave, as another build came meanwhile: it is written there, and nobody asked it yet. */
export function keepUnasked(text: string, from: string): void {
  if (newQuestion(from).trim() !== text) {
    addToNewQuestion(text, from)
  }
  const to = newQuestionScope()
  if (goesAlong(from, to, false, true)) {
    carry(from, to)
  }
}

/** `isFieldShown`: the build has no conversation on the screen, and none is opening. */
export function useNewQuestionGoesAlong(isFieldShown: boolean): void {
  const scope = useNewQuestionScope()
  const last = useRef({ scope, build: chatOwner()?.key })
  useLayoutEffect(() => {
    const { scope: from, build } = last.current
    const now = chatOwner()?.key
    last.current = { scope, build: now }
    if (from !== scope && goesAlong(from, scope, build === now, isFieldShown)) {
      carry(from, scope)
    }
  }, [scope, isFieldShown])
}
