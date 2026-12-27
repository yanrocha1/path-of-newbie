import { useEffect } from 'react'
import { useFollowOffer } from '../playing/follow-offer'
import { useLiveConsent } from './LiveConsent'
import { useLive } from './live-store'

/** Lets the Playing screen offer to follow the game, only while the person has it turned off. It
 *  goes through the screen that says what is read. */
export function FollowOffer(): null {
  const isOff = useLive(({ state }) => state?.on === false)
  const consent = useLiveConsent()
  useEffect(() => {
    useFollowOffer.setState({ turnOn: isOff ? consent : null })
    return () => useFollowOffer.setState({ turnOn: null })
  }, [isOff, consent])
  return null
}
