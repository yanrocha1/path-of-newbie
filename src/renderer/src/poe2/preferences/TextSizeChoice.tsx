import type { TextKey } from '../i18n/use-text'
import type { TextSize } from './preferences-store'

export const TEXT_SIZE_NAMES: Record<TextSize, TextKey> = {
  smaller: 'textSmaller',
  normal: 'textNormal',
  large: 'textLarge',
  larger: 'textLarger'
}
