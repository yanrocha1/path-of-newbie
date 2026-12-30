import { useDeferredValue } from 'react'
import { ClassArt } from '../art/ClassArt'
import { PhasesLine } from '../bring/PhasesLine'
import { usePlannerPlan } from '../build/author-notes'
import { useBuildSource } from '../build/build-source'
import { HeraldPart } from '../build/HeraldPart'
import { PhaseStrip } from '../build/PhaseStrip'
import { PlannerMissing, PlannerNotes } from '../build/PlannerSays'
import { UnrecognisedLine } from '../build/Unrecognised'
import { useGearView } from '../build/gear-view'
import { useShownCharacter } from '../build/shown-character'
import { CheckUpPanel } from '../check-up/CheckUpPanel'
import { OwnAttributes } from '../live/OwnAttributes'
import { useText } from '../i18n/use-text'
import { BuildGear } from './BuildGear'
import { BuildHead } from './BuildHead'
import { BuildSkills } from './BuildSkills'
import { GemCards } from './GemCards'
import { useNumbersOf } from './numbers-of'
import type { ScreenProps } from './screen-parts'
import { FurtherNumbers, Vitals } from './Vitals'

/** Where the build came from; the way to another is by its name. */
function BuildOrigin(): React.JSX.Element {
  const { t } = useText()
  const source = useBuildSource()
  const isExample = useShownCharacter()?.example ?? false
  return (
    <footer className="sync-line">
      <span>{isExample ? t('exampleData') : source}</span>
    </footer>
  )
}

export function BuildScreen({ onSetup }: ScreenProps): React.JSX.Element {
  const character = useShownCharacter()
  const gear = useGearView()
  const plan = usePlannerPlan()
  const facts = useNumbersOf(gear).character?.facts
  const herald = facts?.estimate ?? facts?.beside
  // Below what is seen on opening: drawn right after it, so the tab does not wait for both.
  const isRestIn = useDeferredValue(true, false)
  return (
    <div className="character build">
      <div className="bd-first">
        <ClassArt character={character} />
        <BuildHead onSetup={onSetup} />
        <Vitals from={gear} hasOwn={gear.hasOwn} />
        <BuildGear gear={gear} />
        <BuildSkills />
      </div>
      <div className="bd-more">
        <PhaseStrip detailed />
        <PhasesLine />
        <CheckUpPanel />
        <UnrecognisedLine />
        {plan ? <PlannerMissing plan={plan} /> : null}
        {herald ? <HeraldPart herald={herald} /> : null}
        {gear.whose === 'goal' ? (
          <FurtherNumbers weaponSet={gear.weaponSet} />
        ) : (
          <OwnAttributes weaponSet={gear.weaponSet} />
        )}
        {isRestIn ? (
          <>
            <GemCards />
            <PlannerNotes />
            <BuildOrigin />
          </>
        ) : null}
      </div>
    </div>
  )
}
