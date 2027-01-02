import { useState } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { placesFor, usualPlaces, type OwnPlace, type OwnSlot } from '../../../../shared/poe2/live'
import type { Poe2Texts } from '../i18n/texts'
import { placeWord, SLOT_WORDS } from './slot-words'

/** Where copying the item twice just put it. Nothing to undo when it was already there. */
export const wornIn = ({ kept }: CopiedItemCard): OwnPlace | null =>
  kept?.is === 'kept' && !kept.already ? kept.slot : null

const WEAR_WAS = { main: 'wearWasMain', off: 'wearWasOff', other: 'wearWas' } as const
/** It was already kept: the one in the person's hand may be a second one with the same words. */
const WEAR_ALSO = { main: 'wearAlsoMain', off: 'wearAlsoOff', other: 'wearAlso' } as const

/** "I'm wearing it": the only thing that puts a copied item on the person's character. It works in the
 *  app and in the small window, so what it does comes from outside. */
export function WearCopied(props: {
  card: CopiedItemCard
  texts: Pick<Poe2Texts, 't'>
  /** Where it was just put. */
  worn?: OwnPlace | null
  /** Where its equals are, when the card itself does not say. */
  equal?: readonly OwnSlot[]
  /** The character it goes to, when the person has more than one. */
  owner?: string | null
  /** Says that before anything is kept, with the way to change it. */
  goesTo?: React.ReactNode
  onWear: (slot: OwnSlot) => void
  /** It is a jewel: its socket is chosen on the tree. Without it the window offers no such way. */
  onJewel?: () => void
  /** What came of that, or of its Undo, said here. */
  note?: React.ReactNode
  onUndo?: () => void
  /** It is in this other place. Without it the window offers no such way. */
  onRight?: (slot: OwnSlot) => void
}): React.JSX.Element | null {
  const { worn, owner, goesTo, onWear, onUndo, onRight } = props
  const { t } = props.texts
  const [asking, setAsking] = useState(false)
  const { head, missed, result, kept } = props.card
  // The second set of weapons is offered only when the item was compared there.
  const serves = [result?.place, result?.also?.place].map((place) => place?.slot)
  const usual: readonly OwnSlot[] = usualPlaces(head.kind)
  const places = [
    ...usual,
    ...placesFor(head.kind).filter((slot) => slot.endsWith('Swap') && serves.includes(slot))
  ]
  const [only] = places
  if (!only && !(head.kind === 'jewel' && (props.onJewel || worn))) {
    return null
  }
  const isKept = kept?.is === 'kept'
  const at = isKept && kept.already ? kept.slot : worn
  if (at) {
    const isOneMore = isKept && kept.already
    const equal = (isKept && kept.equal) || (props.equal ?? [])
    const elsewhere = usual.filter((slot) => slot !== at && !equal.includes(slot))
    const right = isOneMore ? WEAR_ALSO : WEAR_WAS
    if (isOneMore && !worn && (!onRight || elsewhere.length === 0)) {
      return null
    }
    return (
      <span className="copied-wear" role="status">
        {owner
          ? t('wearDoneFor', { place: t(placeWord(at)), character: owner })
          : // Copied twice, its answer already says where.
            !isKept && t('wearDone', { place: t(placeWord(at)) })}
        {worn ? (
          <button type="button" onClick={onUndo}>
            {t('wearUndo')}
          </button>
        ) : null}
        {onRight && usual.some((slot) => slot === at)
          ? elsewhere.map((slot) => (
              <button key={slot} type="button" onClick={() => onRight(slot)}>
                {slot === 'Weapon 1'
                  ? t(right.main)
                  : slot === 'Weapon 2'
                    ? t(right.off)
                    : t(right.other, { place: t(SLOT_WORDS[slot]) })}
              </button>
            ))
          : null}
      </span>
    )
  }
  if (asking) {
    return (
      <span className="copied-wear" role="group" aria-label={t('wearWhere')}>
        {missed.length > 0 ? (
          <span role="status">
            {t(missed.length === 1 ? 'wearOneMissed' : 'wearMissed', { n: missed.length })}
          </span>
        ) : null}
        {owner ? t('wearWhereFor', { character: owner }) : t('wearWhere')}
        {places.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => {
              setAsking(false)
              onWear(slot)
            }}
          >
            {t(SLOT_WORDS[slot])}
          </button>
        ))}
      </span>
    )
  }
  if (props.note) {
    return (
      <span className="copied-wear" role="status">
        {props.note}
      </span>
    )
  }
  const wear = (
    <button
      type="button"
      className="primary"
      title={t('wearText')}
      onClick={() =>
        !only
          ? props.onJewel?.()
          : // What was not understood is said before anything is kept.
            places.length === 1 && missed.length === 0
            ? onWear(only)
            : setAsking(true)
      }
    >
      {t(only ? 'wear' : 'wearJewel')}
    </button>
  )
  return owner ? (
    <span className="copied-wear">
      {wear}
      {goesTo ?? <span>{t('wearFor', { character: owner })}</span>}
    </span>
  ) : (
    wear
  )
}

/** In a window that cannot change it: the app opens where that is done. */
export function WearerButton(props: {
  wearer: string
  texts: Pick<Poe2Texts, 't'>
  onPress: () => void
}): React.JSX.Element {
  const { t } = props.texts
  return (
    <span className="piece-owner">
      <span>{t('wearFor', { character: props.wearer })}</span>{' '}
      <button type="button" className="quiet" onClick={props.onPress}>
        {t('piecesChange')}
      </button>
    </span>
  )
}
