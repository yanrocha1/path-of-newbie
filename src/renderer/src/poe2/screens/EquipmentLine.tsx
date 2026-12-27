import { withItemSet } from '../../../../shared/poe2/build/build-view'
import { chooseSets, useBuild } from '../build/current-build'
import { SetPicker } from '../build/SetPicker'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'

const WEAPON_SETS = [
  [1, 'I'],
  [2, 'II']
] as const

/** The set of items and of weapons on the screen; the example has only one of each. */
export function EquipmentLine(): React.JSX.Element {
  const { t } = useText()
  const showsBuild = usePoe2Preferences((state) => state.character === 'build')
  const { build, selection } = useBuild()
  return (
    <div className="equipment-line">
      <h3>{t('equipment')}</h3>
      <i />
      {showsBuild && build && selection ? (
        <>
          <SetPicker
            label={t('itemSet')}
            value={selection.itemSetId}
            sets={build.sets.items}
            onChange={(id) => chooseSets(withItemSet(build, selection, id))}
          />
          <span role="group" aria-label={t('weaponSet')}>
            {t('weaponSet')}
            {WEAPON_SETS.map(([weaponSet, name]) => (
              <button
                key={weaponSet}
                type="button"
                className={selection.weaponSet === weaponSet ? 'on' : ''}
                aria-pressed={selection.weaponSet === weaponSet}
                onClick={() => chooseSets({ weaponSet })}
              >
                {name}
              </button>
            ))}
          </span>
        </>
      ) : (
        <span>
          {t('weaponSet')} <b className="on">I</b> <span>II</span>
        </span>
      )}
    </div>
  )
}
