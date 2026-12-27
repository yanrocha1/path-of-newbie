import type { IconName } from '../shell/Icon'
import { ICON_SHAPES } from '../shell/icon-shapes'

/** Names cross from one window to another as plain words. */
export const iconNamed = (name: string): IconName =>
  Object.hasOwn(ICON_SHAPES, name) ? (name as IconName) : 'alert'
