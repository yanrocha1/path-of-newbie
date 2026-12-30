import type { Checked } from '../../../../shared/poe2/trade'
import type { Poe2Texts, TextKey } from '../i18n/texts'

const CHANGE: Record<Checked['change'], TextKey> = {
  found: 'changeFound',
  base: 'changeBase',
  surer: 'changeSurer',
  'less-sure': 'changeLessSure',
  higher: 'changeHigher',
  lower: 'changeLower',
  same: 'changeSame',
  nothing: 'changeNothing'
}
/** Only what it changed: how it was looked for is of no use to who plays. */
export const sayChecked = ({ change }: Checked, { t }: Poe2Texts): string => t(CHANGE[change])
