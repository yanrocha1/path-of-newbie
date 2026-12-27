import { useEffect } from 'react'
import type { TextKey } from '../i18n/use-text'
import {
  TEXT_SIZES,
  updatePreferences,
  usePoe2Preferences,
  type TextSize
} from './preferences-store'

export const TEXT_SIZE_NAMES: Record<TextSize, TextKey> = {
  smaller: 'textSmaller',
  normal: 'textNormal',
  large: 'textLarge',
  larger: 'textLarger'
}

/** Ctrl with + or - steps through the same sizes, and Ctrl 0 goes back to the usual one. */
export function useTextSizeKeys(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const step = { '+': 1, '=': 1, '-': -1, '0': 0 }[event.key]
      if (step === undefined || !(event.ctrlKey || event.metaKey) || event.altKey) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const at = TEXT_SIZES.indexOf(usePoe2Preferences.getState().textSize) + step
      const textSize = step === 0 ? 'normal' : TEXT_SIZES[at]
      if (textSize) {
        updatePreferences({ textSize })
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
}
