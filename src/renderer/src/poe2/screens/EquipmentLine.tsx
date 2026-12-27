import { withItemSet } from '../../../../shared/poe2/build/build-view'
import { chooseSets, useBuild } from '../build/current-build'
import { showGearOf, showWeaponSet, type GearView } from '../build/gear-view'
import { SetPicker } from '../build/SetPicker'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { WeaponSets } from './WeaponSets'

/** Over the pieces: whose they are, where one board shows both, and with which weapons. */
export function EquipmentLine(props: {
  gear: GearView
  /** One board for the two: here the person says which. */
  isOneBoard: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { gear, isOneBoard } = props
  const showsBuild = usePoe2Preferences((state) => state.character === 'build')
  const { build, selection } = useBuild()
  const { whose, hasOwn, hasSecond, weaponSet } = gear
  return (
    <div className="equipment-line">
      {!isOneBoard || !showsBuild ? (
        <h3>{t('equipment')}</h3>
      ) : hasOwn ? (
        <div className="choices gear-of" role="group" aria-label={t('gearWhose')}>
          <button type="button" aria-pressed={whose === 'own'} onClick={() => showGearOf('own')}>
            {t('gearOwn')}
          </button>
          <button type="button" aria-pressed={whose === 'goal'} onClick={() => showGearOf('goal')}>
            {t('gearGoalShort')}
          </button>
        </div>
      ) : (
        <h2>{t('gearGoal')}</h2>
      )}
      <i />
      {showsBuild && build && selection ? (
        <>
          <SetPicker
            label={t('itemSet')}
            value={selection.itemSetId}
            sets={build.sets.items}
            onChange={(id) => chooseSets(withItemSet(build, selection, id))}
          />
          {hasSecond ? <WeaponSets shown={weaponSet} onShow={showWeaponSet} t={t} /> : null}
        </>
      ) : null}
    </div>
  )
}
