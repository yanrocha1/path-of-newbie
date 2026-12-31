import { DEFAULT_PANEL } from '../../../../shared/poe2/windows/panel'
import { DEFAULT_WHOLE } from '../../../../shared/poe2/windows/whole'
import {
  DEFAULT_MINI,
  DEFAULT_OVER,
  type Poe2WindowsState
} from '../../../../shared/poe2/windows/windows-state'

/** Neither the second screen, the small window nor the panel was ever opened. */
export const noWindows: Poe2WindowsState = {
  mini: DEFAULT_MINI,
  over: DEFAULT_OVER,
  overHidden: false,
  panel: DEFAULT_PANEL,
  panelShown: false,
  panelKeyOf: null,
  whole: DEFAULT_WHOLE,
  wholeKeyOf: null,
  miniShown: false,
  secondOpen: false,
  shortcutTaken: false,
  unsent: false,
  unsentFrom: null
}
