// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import {
  createMemoryNativeChatComposerDraftStorage,
  setNativeChatComposerDraftStorageForTests
} from '@/components/native-chat/drafts/native-chat-composer-draft-storage'
import { hydrateNativeChatComposerDrafts } from '@/components/native-chat/drafts/native-chat-composer-draft-load'
import { clearNativeChatComposerDraftsForTests } from '@/components/native-chat/drafts/native-chat-draft-reset'
import type { Poe2Build } from '../../../../shared/poe2/build'
import { useBuild } from '../build/current-build'
import { updatePreferences } from '../preferences/preferences-store'
import { NO_CHAT_BUILDS, withMain } from './chat-builds'
import { chatOwner, chooseBuildChat, currentPlace } from './chat-place'
import {
  dropSentQuestion,
  newQuestion,
  newQuestionScope,
  useNewQuestionGoesAlong,
  writeNewQuestion
} from './new-question'

const build = (fileName: string, importedAt = fileName, level = 10): Poe2Build =>
  ({
    character: { className: 'Witch', ascendancy: 'None', level },
    source: { kind: 'file', fileName, importedAt },
    sets: [],
    notes: ''
  }) as unknown as Poe2Build
const BONES = build('bones.xml')
const FIRE = build('fire.xml')

const bring = (one: Poe2Build | null, loaded = true): void => {
  useBuild.setState({ build: one, loaded })
  updatePreferences({ character: one || !loaded ? 'build' : 'none' })
}

let storage = createMemoryNativeChatComposerDraftStorage()
beforeEach(() => {
  cleanup()
  clearNativeChatComposerDraftsForTests()
  storage = createMemoryNativeChatComposerDraftStorage()
  setNativeChatComposerDraftStorageForTests(storage)
  updatePreferences({ chatBuilds: NO_CHAT_BUILDS })
  bring(null)
})

/** The window goes away as in a crash: only what was saved is left. */
async function reopen(): Promise<void> {
  clearNativeChatComposerDraftsForTests()
  setNativeChatComposerDraftStorageForTests(storage)
  await hydrateNativeChatComposerDrafts()
}

it('keeps for each build what was being written, also after the app closes', async () => {
  writeNewQuestion('sem build')
  bring(BONES)
  writeNewQuestion('ossos')
  bring(FIRE)
  expect(newQuestion()).toBe('')
  writeNewQuestion('fogo')
  await reopen()
  expect(newQuestion()).toBe('fogo')
  bring(BONES)
  expect(newQuestion()).toBe('ossos')
  bring(null)
  expect(newQuestion()).toBe('sem build')
})

it('leaves nothing saved once it is emptied or it arrived', async () => {
  writeNewQuestion('apaguei')
  writeNewQuestion('')
  bring(BONES)
  writeNewQuestion('mandei')
  dropSentQuestion(newQuestionScope(), 'mandei')
  expect(storage.drafts.size).toBe(0)
  await reopen()
  expect(newQuestion()).toBe('')
})

it('does not take what was written after the one that arrived', () => {
  writeNewQuestion('outra coisa')
  dropSentQuestion(newQuestionScope(), 'mandei')
  expect(newQuestion()).toBe('outra coisa')
})

it('takes along what was written before the build came, but not over its own words', () => {
  renderHook(() => useNewQuestionGoesAlong(true))
  writeNewQuestion('o que eu faço?')
  act(() => bring(BONES))
  expect(newQuestion()).toBe('o que eu faço?')
  act(() => bring(FIRE))
  expect(newQuestion()).toBe('')
  act(() => bring(null))
  writeNewQuestion('geral')
  act(() => bring(BONES))
  expect(newQuestion()).toBe('o que eu faço?')
  act(() => bring(null))
  expect(newQuestion()).toBe('geral')
})

it('leaves it where it was while the build shows a conversation', () => {
  renderHook(() => useNewQuestionGoesAlong(false))
  writeNewQuestion('geral')
  act(() => bring(BONES))
  expect(newQuestion()).toBe('')
  act(() => bring(null))
  expect(newQuestion()).toBe('geral')
})

it('gives to the build what was written before it was read', () => {
  bring(null, false)
  renderHook(() => useNewQuestionGoesAlong(false))
  writeNewQuestion('cedo demais')
  act(() => bring(BONES))
  expect(newQuestion()).toBe('cedo demais')
})

it('goes with a build in doubt to the one the person says it is, and never to another', () => {
  bring(BONES)
  const mine = { id: currentPlace().id, ai: 'claude' as const, sessionId: 'one' }
  updatePreferences({ chatBuilds: withMain(NO_CHAT_BUILDS, chatOwner(), mine) })
  // The same name at a lower level: it may be another character.
  const doubtful = build('bones.xml', 'later', 3)
  bring(doubtful)
  expect(currentPlace().twins).toEqual([mine.id])
  renderHook(() => useNewQuestionGoesAlong(true))
  writeNewQuestion('qual sou eu?')
  act(() => bring(FIRE))
  expect(newQuestion()).toBe('')
  act(() => bring(doubtful))
  expect(newQuestion()).toBe('qual sou eu?')
  act(() => chooseBuildChat(mine.id))
  expect(currentPlace().id).toBe(mine.id)
  expect(newQuestion()).toBe('qual sou eu?')
})
