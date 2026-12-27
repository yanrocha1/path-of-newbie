import { useEffect, useState } from 'react'
import type { CharacterShots } from '../../../../shared/poe2/live'
import { useLive } from './live-store'

const NONE: readonly CharacterShots[] = []

/** How each character was and is. Read when somebody looks, and again when the game shows something. */
export function useCharacterShots(): readonly CharacterShots[] {
  const [shots, setShots] = useState(NONE)
  const state = useLive((all) => all.state)
  useEffect(() => {
    if (!state?.on) {
      setShots(NONE)
      return
    }
    let isOver = false
    window.api.poe2Live.shots().then(
      (read) => {
        if (!isOver) {
          setShots(read)
        }
      },
      (error) => console.error('[poe2] how the characters were was not read', error)
    )
    return () => {
      isOver = true
    }
  }, [state])
  return shots
}
