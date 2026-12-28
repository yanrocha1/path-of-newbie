import { WEAPON_SETS, type WeaponSet } from '../../../../shared/poe2/live'
import type { Poe2Texts } from '../i18n/texts'
import { Choice } from '../system/Choice'
import { SetMark } from '../system/SetMark'

/** Which set of weapons is on the board, in the colours of the tree. */
export function WeaponSets(props: {
  shown: WeaponSet
  onShow: (set: WeaponSet) => void
  t: Poe2Texts['t']
}): React.JSX.Element {
  const { shown, onShow, t } = props
  return (
    <Choice
      marksOnly
      label={t('weaponSet')}
      value={shown}
      onChange={onShow}
      options={WEAPON_SETS.map((set) => ({
        value: set,
        name: t('setShort', { n: set }),
        mark: <SetMark set={set} />
      }))}
    />
  )
}
