import { useEffect, useState } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { usePlannerPlan } from '../build/author-notes'
import { showGearOf, type GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import { PlannerMissing } from '../build/PlannerSays'
import { UnrecognisedLine } from '../build/Unrecognised'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { usePieceCheck } from '../live/PieceCheck'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { PieceWishes } from '../wishes/PieceWishes'
import { useCanAskWishes } from '../wishes/use-piece-wishes'
import { EquipmentLine } from './EquipmentLine'
import type { GearLayout } from './gear-layout'
import { Inventory, OwnInventory, type PieceFocus } from './Inventory'
import { NumbersLine } from './NumbersLine'
import { PieceInFocus } from './PieceInFocus'
import { Resistances } from './Resistances'
import { Vitals } from './Vitals'
import '../styles/poe2-own-goal.css'

/** How to bring the first pieces, where the person's would be. */
function NothingCopied({ isPlanner }: { isPlanner: boolean }): React.JSX.Element {
  const { t } = useText()
  const check = usePieceCheck()
  return (
    <div className="nothing-copied">
      <p>
        <b>{t('gearNothingYours')}</b>
      </p>
      <p>{t('gearNothingHow')}</p>
      {/* The planner's own words have that button. */}
      {isPlanner ? null : (
        <button type="button" className="secondary" onClick={check}>
          {t('unsaidPiecesBring')}
        </button>
      )}
    </div>
  )
}

/** With one board, an answer that points at a piece of the build brings the build's side. */
function useShowPointed(isOneBoard: boolean): void {
  const answer = useHighlights(({ answerId, targets }) =>
    targets.some((target) => target.startsWith('item:')) ? answerId : null
  )
  useEffect(() => {
    if (isOneBoard && answer !== null) {
      showGearOf('goal')
    }
  }, [isOneBoard, answer])
}

/** The upper part of the Build tab: what the person wears and what the build asks for. */
export function BuildGear(props: { gear: GearView; layout: GearLayout }): React.JSX.Element {
  const { t } = useText()
  const { gear, layout } = props
  const isExample = usePoe2Preferences((state) => state.character !== 'build')
  const plan = usePlannerPlan()
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  const [wanted, setWanted] = useState<ItemSlot>('weapon')
  const [opened, setOpened] = useState<ItemSlot | null>(null)
  // Another stage may have nothing in the chosen place: then the first piece it does have.
  const isThere = (slot: ItemSlot): boolean =>
    goalIn(slot).name !== null ||
    goalIn(slot).noted === true ||
    (gear.hasOwn && ownIn(slot).name !== null)
  const slot = [wanted, ...ITEM_SLOTS].find(isThere) ?? null
  const canAsk = useCanAskWishes() && slot !== null && goalIn(slot).name !== null
  const isOpened = slot !== null && opened === slot
  const open = (place: ItemSlot): void => {
    setWanted(place)
    setOpened(isOpened && place === slot ? null : place)
  }
  const focus: PieceFocus = {
    slot,
    // An opened piece stays while the mouse crosses the others on its way to what is said of it.
    onFocus: (place) => (isOpened ? undefined : setWanted(place)),
    onOpen: canAsk ? open : undefined
  }
  const isTwo = layout === 'A' && !isExample
  useShowPointed(!isTwo)
  const pieces = (
    <PieceInFocus slot={slot} gear={gear} isExample={isExample}>
      {slot && canAsk ? (
        <PieceWishes slot={slot} opened={isOpened} onOpen={() => open(slot)} />
      ) : null}
    </PieceInFocus>
  )
  if (isTwo) {
    return (
      <div className="own-and-goal">
        <EquipmentLine gear={gear} isOneBoard={false} />
        <div className="two-boards">
          <section className="gear">
            <h2>{t('gearOwn')}</h2>
            {gear.hasOwn ? (
              <>
                <OwnInventory gear={gear} focus={focus} />
                <NumbersLine whose="own" />
              </>
            ) : (
              <NothingCopied isPlanner={plan !== null} />
            )}
          </section>
          <section className="gear">
            <h2>{t('gearGoal')}</h2>
            <Inventory gear={gear} focus={focus} />
            <NumbersLine whose="goal" />
          </section>
        </div>
        {pieces}
        <div>
          <Vitals whose="goal" isRest />
        </div>
        <UnrecognisedLine />
        {plan ? <PlannerMissing plan={plan} /> : null}
      </div>
    )
  }
  return (
    <div className="two-sides">
      <div>
        <section className="gear">
          <EquipmentLine gear={gear} isOneBoard />
          {gear.whose === 'own' ? (
            <OwnInventory gear={gear} focus={focus} />
          ) : (
            <Inventory gear={gear} focus={focus} isMarked />
          )}
          {isExample || gear.hasOwn ? null : <p className="gear-note">{t('gearNothing')}</p>}
        </section>
        <Resistances whose={gear.whose} />
        <UnrecognisedLine />
      </div>
      <div className="beside-pieces">
        {pieces}
        {plan ? <PlannerMissing plan={plan} /> : null}
      </div>
    </div>
  )
}
