import { DEFAULT_PANEL } from '../../../../shared/poe2/windows/panel'
import { DEFAULT_WHOLE } from '../../../../shared/poe2/windows/whole'
import {
  DEFAULT_OVER,
  type Poe2WindowsState
} from '../../../../shared/poe2/windows/windows-state'

/** Neither the second screen nor the panel was ever opened. */
export const noWindows: Poe2WindowsState = {
  over: DEFAULT_OVER,
  overHidden: false,
  panel: DEFAULT_PANEL,
  panelShown: false,
  panelKeyTaken: false,
  whole: DEFAULT_WHOLE,
  wholeKeyOf: null,
  secondOpen: false,
  unsent: false,
  unsentFrom: null
}
