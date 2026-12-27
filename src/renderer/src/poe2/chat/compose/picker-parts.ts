import { createContext, useContext, type ReactNode } from 'react'

/** What the companion adds to Orca's model picker. */
type PickerParts = {
  /** Before the model's name, on the button. */
  icon: ReactNode
  /** Above the models. */
  header: (close: () => void) => ReactNode
  /** Below the options. */
  footer: ReactNode
  /** Beside a model's name, what to know before choosing it. */
  modelDetail: (model: string) => string | undefined
}

export const PickerPartsContext = createContext<PickerParts | null>(null)

/** Null in Orca's own conversations. */
export function usePickerParts(): PickerParts | null {
  return useContext(PickerPartsContext)
}
