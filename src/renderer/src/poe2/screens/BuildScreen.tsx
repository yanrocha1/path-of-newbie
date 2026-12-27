import { useContext, useDeferredValue } from 'react'
import { ClassArt } from '../art/ClassArt'
import { PhasesLine } from '../bring/PhasesLine'
import { useBuildSource } from '../build/build-source'
import { PhaseStrip } from '../build/PhaseStrip'
import { PlannerNotes } from '../build/PlannerSays'
import { useGearView } from '../build/gear-view'
import { useShownCharacter } from '../build/shown-character'
import { CheckUpPanel } from '../check-up/CheckUpPanel'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { ComparePaths } from '../paths/ComparePaths'
import { PathMark } from '../paths/PathMark'
import { ToGameButton } from '../to-game/ToGameButton'
import { BuildGear } from './BuildGear'
import { GearLayoutChoice } from './gear-layout'
import { GemCards } from './GemCards'
import { ScreenTitle, type ScreenProps } from './screen-parts'
import { Vitals } from './Vitals'

/** Where the build came from, and the way to bring another. */
function BuildOrigin({ onSetup }: ScreenProps): React.JSX.Element {
  const { t } = useText()
  const source = useBuildSource()
  const isExample = useShownCharacter()?.example ?? false
  return (
    <footer className="sync-line">
      <span>{isExample ? t('exampleData') : source}</span>
      <button type="button" className="action" onClick={() => onSetup('character')}>
        <Icon name="sync" />
        {t(isExample ? 'importCharacter' : 'changeBuild')}
      </button>
    </footer>
  )
}

export function BuildScreen({ onSetup }: ScreenProps): React.JSX.Element {
  const layout = useContext(GearLayoutChoice)
  const character = useShownCharacter()
  const gear = useGearView()
  // Below what is seen on opening: drawn right after it, so the tab does not wait for both.
  const isRestIn = useDeferredValue(true, false)
  // Two boards bring their own numbers.
  const isTwo = layout === 'A' && character?.example !== true
  return (
    <div className="character build">
      <ClassArt character={character} />
      <section className="character-top">
        <ScreenTitle
          beside={
            <>
              <PathMark />
              <ToGameButton />
              <ComparePaths />
            </>
          }
        />
        <PhaseStrip detailed />
        <PhasesLine />
        {isTwo ? null : <Vitals whose={gear.whose} />}
        <CheckUpPanel />
      </section>
      <BuildGear gear={gear} layout={layout} />
      {isRestIn ? (
        <>
          <GemCards />
          <PlannerNotes />
          <BuildOrigin onSetup={onSetup} />
        </>
      ) : null}
    </div>
  )
}
