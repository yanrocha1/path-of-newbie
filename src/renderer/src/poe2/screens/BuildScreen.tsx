import { useDeferredValue, useState } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { ClassArt } from '../art/ClassArt'
import { PhasesLine } from '../bring/PhasesLine'
import { useBuildSource } from '../build/build-source'
import { PhaseStrip } from '../build/PhaseStrip'
import { usePlannerPlan } from '../build/author-notes'
import { PlannerMissing, PlannerNotes } from '../build/PlannerSays'
import { UnrecognisedLine } from '../build/Unrecognised'
import { useShownCharacter } from '../build/shown-character'
import { useShownItems } from '../build/shown-pieces'
import { CheckUpPanel } from '../check-up/CheckUpPanel'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { ComparePaths } from '../paths/ComparePaths'
import { PathMark } from '../paths/PathMark'
import { ToGameButton } from '../to-game/ToGameButton'
import { PieceWishes } from '../wishes/PieceWishes'
import { useCanAskWishes } from '../wishes/use-piece-wishes'
import { EquipmentLine } from './EquipmentLine'
import { GemCards } from './GemCards'
import { Inventory } from './Inventory'
import { PieceInFocus } from './PieceInFocus'
import { ScreenTitle, type ScreenProps } from './screen-parts'
import { Resistances, Vitals } from './Vitals'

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
  const character = useShownCharacter()
  const itemIn = useShownItems({ withOwn: true })
  const plan = usePlannerPlan()
  const [wanted, setWanted] = useState<ItemSlot>('weapon')
  // Below what is seen on opening: drawn right after it, so the tab does not wait for both.
  const isRestIn = useDeferredValue(true, false)
  // Another stage may have nothing in the chosen place: then the first piece it does have.
  const slot = [wanted, ...ITEM_SLOTS].find((candidate) => itemIn(candidate).name !== null) ?? null
  const [opened, setOpened] = useState<ItemSlot | null>(null)
  const isOpened = slot !== null && opened === slot
  const canAsk = useCanAskWishes()
  const open = (place: ItemSlot): void => {
    setWanted(place)
    setOpened(isOpened && place === slot ? null : place)
  }
  // An opened piece stays while the mouse crosses the others on its way to what is said of it.
  const point = (place: ItemSlot): void => (isOpened ? undefined : setWanted(place))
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
        <Vitals />
        <CheckUpPanel />
      </section>
      <div className="two-sides">
        <div>
          <section className="gear">
            <EquipmentLine />
            <Inventory focus={{ slot, onFocus: point, onOpen: canAsk ? open : undefined }} />
          </section>
          <Resistances />
          <UnrecognisedLine />
        </div>
        {plan ? (
          <div className="beside-pieces">
            {slot ? <PieceInFocus item={itemIn(slot)} /> : null}
            <PlannerMissing plan={plan} />
          </div>
        ) : (
          <PieceInFocus item={slot && itemIn(slot)}>
            {slot && canAsk ? (
              <PieceWishes slot={slot} opened={isOpened} onOpen={() => open(slot)} />
            ) : null}
          </PieceInFocus>
        )}
      </div>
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
