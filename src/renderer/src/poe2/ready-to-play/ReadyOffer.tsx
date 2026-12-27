import { useEffect, useRef, useState } from 'react'
import { useBring } from '../bring/bring-state'
import { hasDrafts } from '../chat/unsent-drafts'
import {
  arePreferencesRead,
  isForgetUnfinished,
  updatePreferences,
  usePoe2Preferences
} from '../preferences/preferences-store'
import { afterFirstScreen } from '../shell/after-first-screen'
import { useIsAnswering } from '../windows/shown-chat'
import { useReadyScreen } from './ready-screen'
import { areAllKnown, shownThings } from './things'
import { useKnownThings } from './use-things'

/** Settles once per opening whether who updates sees what is still off. In the middle of anything it
 *  waits for another opening. */
export function ReadyOffer(): null {
  const known = useKnownThings()
  const isAnswering = useIsAnswering()
  const { open, isSettled } = useReadyScreen()
  const [isUp, setUp] = useState(false)
  const hasBegun = useRef(false)
  useEffect(() => afterFirstScreen(() => setUp(true)), [])
  useEffect(() => {
    const begin = (): void => {
      hasBegun.current = true
    }
    document.addEventListener('input', begin)
    return () => document.removeEventListener('input', begin)
  }, [])
  const isReady = isUp && areAllKnown(known)
  useEffect(() => {
    if (isSettled || !isReady) {
      return
    }
    useReadyScreen.setState({ isSettled: true })
    const preferences = usePoe2Preferences.getState()
    if (
      preferences.readyToPlaySeen ||
      !arePreferencesRead() ||
      isForgetUnfinished(preferences) ||
      useReadyScreen.getState().open
    ) {
      return
    }
    if (shownThings(known).every(({ isOn }) => isOn)) {
      updatePreferences({ readyToPlaySeen: true })
      return
    }
    const isBusy =
      isAnswering ||
      hasDrafts() ||
      hasBegun.current ||
      useBring.getState().open ||
      document.querySelector('dialog[open]') !== null
    if (!isBusy) {
      useReadyScreen.setState({ open: 'updated' })
    }
  }, [isSettled, isReady, known, isAnswering])
  // An answer still being written is only known a moment later: the screen gives it its place back.
  useEffect(() => {
    if (open === 'updated' && isAnswering) {
      useReadyScreen.setState({ open: null })
    }
  }, [open, isAnswering])
  return null
}
