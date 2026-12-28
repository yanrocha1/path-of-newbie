import { useEffect, useState } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { usePlannerPlan } from '../build/author-notes'
import { useBuild } from '../build/current-build'
import { showGearOf, type GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import { PlannerMissing } from '../build/PlannerSays'
import { UnrecognisedLine } from '../build/Unrecognised'
import { useHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { PieceWishes } from '../wishes/PieceWishes'
import { useCanAskWishes } from '../wishes/use-piece-wishes'
import { EquipmentLine } from './EquipmentLine'
import { Inventory, OwnInventory, type PieceFocus } from './Inventory'
import { PieceInFocus } from './PieceInFocus'
import { Resistances } from './Resistances'
import '../styles/poe2-own-goal.css'

/** An answer that points at a piece of the build brings the build's side. */
function useShowPointed(): void {
  const answer = useHighlights(({ answerId, targets }) =>
    targets.some((target) => target.startsWith('item:')) ? answerId : null
  )
  useEffect(() => {
    if (answer !== null) {
      showGearOf('goal')
    }
  }, [answer])
}

/** The upper part of the Build tab: what the person wears and what the build asks for. */
export function BuildGear({ gear }: { gear: GearView }): React.JSX.Element {
  const { t } = useText()
  const isExample = usePoe2Preferences((state) => state.character !== 'build')
  const plan = usePlannerPlan()
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  const inHand = useBuild(({ selection }) => selection?.weaponSet)
  const [wanted, setWanted] = useState<ItemSlot>('weapon')
  const [opened, setOpened] = useState<ItemSlot | null>(null)
  // Another stage may have nothing in the chosen place: then the first piece it does have.
  const isThere = (slot: ItemSlot): boolean =>
    goalIn(slot).name !== null ||
    goalIn(slot).noted === true ||
    (gear.hasOwn && ownIn(slot).name !== null)
  const slot = [wanted, ...ITEM_SLOTS].find(isThere) ?? null
  // What to look for is measured with the weapons in hand, and would be of the other ones.
  const isOtherWeapon = (slot === 'weapon' || slot === 'offhand') && inHand !== gear.weaponSet
  const canAsk = useCanAskWishes() && slot !== null && goalIn(slot).name !== null && !isOtherWeapon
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
  useShowPointed()
  return (
    <div className="two-sides">
      <div>
        <section className="gear" data-whose={isExample ? undefined : gear.whose}>
          <EquipmentLine gear={gear} />
          {gear.whose === 'own' ? (
            <OwnInventory gear={gear} focus={focus} />
          ) : (
            <Inventory gear={gear} focus={focus} isMarked />
          )}
          {isExample || gear.hasOwn ? null : <p className="gear-note">{t('gearNothing')}</p>}
        </section>
        <Resistances from={gear} />
        <UnrecognisedLine />
      </div>
      <div className="beside-pieces">
        <PieceInFocus slot={slot} gear={gear} isExample={isExample}>
          {slot && canAsk ? (
            <PieceWishes slot={slot} opened={isOpened} onOpen={() => open(slot)} />
          ) : null}
        </PieceInFocus>
        {plan ? <PlannerMissing plan={plan} /> : null}
      </div>
    </div>
  )
}
