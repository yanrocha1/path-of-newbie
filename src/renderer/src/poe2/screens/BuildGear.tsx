import { useEffect, useState } from 'react'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useBuild } from '../build/current-build'
import { showGearOf, type GearView } from '../build/gear-view'
import { useGoalItems } from '../build/goal-items'
import { useOwnItems } from '../build/own-items'
import { useHighlights } from '../highlight/highlight-store'
import { useIsOther } from '../live/played'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Leather } from '../system/Leather'
import { PieceWishes } from '../wishes/PieceWishes'
import { useCanAskWishes } from '../wishes/use-piece-wishes'
import { EquipmentLine } from './EquipmentLine'
import { Inventory, OwnInventory, type PieceFocus, type PieceState } from './Inventory'
import { PieceInFocus } from './PieceInFocus'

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

/** What the person wears or what the build asks for, and the chosen piece of both beside it. */
export function BuildGear({ gear }: { gear: GearView }): React.JSX.Element {
  const isExample = usePoe2Preferences((state) => state.character !== 'build')
  const ownIn = useOwnItems(gear.weaponSet)
  const goalIn = useGoalItems({ weaponSet: gear.weaponSet })
  const isOther = useIsOther()
  const inHand = useBuild(({ selection }) => selection?.weaponSet)
  const [wanted, setWanted] = useState<ItemSlot>('weapon')
  const [asked, setAsked] = useState<ItemSlot | null>(null)
  // Another stage may have nothing in the chosen place: then the first piece it does have.
  const isThere = (slot: ItemSlot): boolean =>
    goalIn(slot).name !== null ||
    goalIn(slot).noted === true ||
    (gear.hasOwn && ownIn(slot).name !== null)
  const slot = [wanted, ...ITEM_SLOTS].find(isThere) ?? null
  // What to look for is measured with the weapons in hand, and would be of the other ones.
  const isOtherWeapon = (slot === 'weapon' || slot === 'offhand') && inHand !== gear.weaponSet
  const canAsk = useCanAskWishes() && slot !== null && goalIn(slot).name !== null && !isOtherWeapon
  const isAsking = canAsk && asked === slot
  const focus: PieceFocus = { slot, onFocus: setWanted }
  const isGoal = gear.whose === 'goal'
  // With another character in play, this build asks nothing of these pieces.
  const isCompared = gear.hasOwn && !isOther
  const stateIn = (place: ItemSlot): PieceState | undefined => {
    if (!isCompared) {
      return undefined
    }
    if (gear.toChange.has(place)) {
      return isGoal ? 'new' : 'swap'
    }
    return isGoal && ownIn(place).name !== null && goalIn(place).name !== null ? 'have' : undefined
  }
  useShowPointed()
  return (
    <>
      <Leather className="bd-board" goal={isGoal && gear.hasOwn}>
        <div className="po-whose">
          <EquipmentLine
            gear={gear}
            counts={
              isCompared
                ? {
                    swap: gear.toChange.size,
                    stay: ITEM_SLOTS.filter(
                      (place) => ownIn(place).name !== null && !gear.toChange.has(place)
                    ).length
                  }
                : null
            }
          />
          {isGoal ? (
            <Inventory gear={gear} focus={focus} stateIn={stateIn} />
          ) : (
            <OwnInventory gear={gear} focus={focus} stateIn={stateIn} />
          )}
        </div>
      </Leather>
      <PieceInFocus slot={slot} gear={gear} isExample={isExample} isAsking={isAsking}>
        {slot && canAsk ? (
          <PieceWishes
            slot={slot}
            opened={isAsking}
            onOpen={() => setAsked(isAsking ? null : slot)}
          />
        ) : null}
      </PieceInFocus>
    </>
  )
}
