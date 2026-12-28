import { WEAPON_SETS, type WeaponSet } from '../../../../shared/poe2/live'
import type { Poe2Texts } from '../i18n/texts'
import { SetMark } from '../system/SetMark'
import '../styles/poe2-sets.css'

/** Which set of weapons is on the board, in the colours of the tree. */
export function WeaponSets(props: {
  shown: WeaponSet
  onShow: (set: WeaponSet) => void
  t: Poe2Texts['t']
}): React.JSX.Element {
  const { shown, onShow, t } = props
  return (
    <div className="choices weapon-sets" role="group" aria-label={t('weaponSet')}>
      {WEAPON_SETS.map((set) => (
        <button
          key={set}
          type="button"
          data-set={set}
          aria-pressed={shown === set}
          onClick={() => onShow(set)}
        >
          <SetMark set={set} size="small" />
          {t('setShort', { n: set })}
        </button>
      ))}
    </div>
  )
}
