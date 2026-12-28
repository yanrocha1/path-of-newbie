import { withItemSet } from '../../../../shared/poe2/build/build-view'
import { chooseSets, useBuild } from '../build/current-build'
import { showGearOf, showWeaponSet, type GearView } from '../build/gear-view'
import { SetPicker } from '../build/SetPicker'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { Choice } from '../system/Choice'
import { WeaponSets } from './WeaponSets'

/** How many pieces ask for something, and how many are as the build wants. */
export type GearCounts = { readonly swap: number; readonly stay: number }

/** Beside the pieces: whose they are, how far they are from the build and with which weapons. */
export function EquipmentLine(props: {
  gear: GearView
  /** Null while there is nothing to compare. */
  counts: GearCounts | null
}): React.JSX.Element {
  const { gear, counts } = props
  const { t } = useText()
  const showsBuild = usePoe2Preferences((state) => state.character === 'build')
  const { build, selection } = useBuild()
  const { whose, hasOwn, hasSecond, weaponSet } = gear
  const isGoal = whose === 'goal'
  const counted = (one: 'Swap' | 'Stay' | 'New' | 'Have', n: number): string =>
    t(n === 1 ? `build${one}One` : `build${one}`, { n })
  return (
    <div>
      {showsBuild && hasOwn ? (
        <Choice
          even
          label={t('gearWhose')}
          value={whose}
          onChange={showGearOf}
          options={[
            { value: 'own', name: t('gearOwn') },
            { value: 'goal', name: t('gearGoalShort') }
          ]}
        />
      ) : null}
      <h2>{t(!showsBuild ? 'equipment' : isGoal ? 'buildAsks' : 'buildYouWear')}</h2>
      {counts ? (
        <>
          <p>
            {isGoal ? <i data-dashed /> : <Icon name="change" inherit />}
            {counted(isGoal ? 'New' : 'Swap', counts.swap)}
          </p>
          <p>
            <i />
            {counted(isGoal ? 'Have' : 'Stay', counts.stay)}
          </p>
        </>
      ) : null}
      {!showsBuild || hasOwn ? null : <p className="gear-note">{t('gearNothing')}</p>}
      {showsBuild && build && selection ? (
        <footer>
          <SetPicker
            label={t('itemSet')}
            value={selection.itemSetId}
            sets={build.sets.items}
            onChange={(id) => chooseSets(withItemSet(build, selection, id))}
          />
          {hasSecond ? (
            <div>
              <WeaponSets shown={weaponSet} onShow={showWeaponSet} t={t} />
              <span>{t('setShort', { n: weaponSet })}</span>
            </div>
          ) : null}
        </footer>
      ) : null}
    </div>
  )
}
