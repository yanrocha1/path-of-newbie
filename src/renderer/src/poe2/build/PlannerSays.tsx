import { useMemo, useState } from 'react'
import type { Poe2PlannerPlan } from '../../../../shared/poe2/build'
import { ITEM_SLOTS, type ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useCheckUp } from '../check-up/use-check-up'
import { useText } from '../i18n/use-text'
import { usePieceCheck } from '../live/PieceCheck'
import { useFollowOffer } from '../playing/follow-offer'
import { RuledTitle } from '../screens/Panel'
import { useLooseNotes } from './author-notes'
import { useBeltPlaces } from './belt-places'
import { UnsaidLine } from './UnsaidLine'
import { useUnsaid } from './unsaid'
import '../styles/poe2-bring.css'

const NOT_IN_BELT: readonly ItemSlot[] = ITEM_SLOTS.filter((slot) => !/Flask|charm/.test(slot))

/** What the file leaves empty and how to fill it, in the empty place itself and only there. */
export function PlannerMissing({ plan }: { plan: Poe2PlannerPlan }): React.JSX.Element {
  const { t } = useText()
  const unsaid = useUnsaid()
  const follow = useFollowOffer((state) => state.turnOn)
  const checkPieces = usePieceCheck()
  const counted = ({ points, gems, items }: Poe2PlannerPlan['unknown']): string =>
    [
      points > 0 ? t('plannerUnknownPoints', { n: points }) : null,
      gems > 0 ? t('plannerUnknownGems', { n: gems }) : null,
      items > 0 ? t('plannerUnknownItems', { n: items }) : null
    ]
      .filter(Boolean)
      .join(', ')
  const unknown = counted(plan.unknown)
  const leftOut = counted(plan.leftOut)
  return (
    <section className="planner-says">
      <RuledTitle>{t('plannerTitle')}</RuledTitle>
      {unsaid ? (
        <UnsaidLine
          unsaid={unsaid}
          t={t}
          onFollow={follow}
          onPieces={checkPieces}
          button="secondary"
        />
      ) : null}
      <details>
        <summary>{t('plannerMore')}</summary>
        <p>{t('plannerHow')}</p>
        {plan.classKnown ? null : <p>{t('plannerClass')}</p>}
        {plan.ascendancy === 'unknown' ? <p>{t('plannerAscendancy')}</p> : null}
        {plan.attributesUnsaid > 0 ? (
          <p>{t('plannerAttributes', { n: plan.attributesUnsaid })}</p>
        ) : null}
        {/* Of a class nobody knows, no point is out of its way. */}
        {plan.apart > 0 && plan.starts.length > 0 ? (
          <p>{t('plannerApart', { n: plan.apart })}</p>
        ) : null}
        {unknown ? <p>{t('plannerUnknown', { what: unknown })}</p> : null}
        {leftOut ? <p>{t('plannerLeftOut', { what: leftOut })}</p> : null}
      </details>
    </section>
  )
}

const MOST_TIPS = 3

/** What the author wrote and no gem, piece or point on the screen can carry. */
export function PlannerNotes(): React.JSX.Element | null {
  const { t } = useText()
  const { slots } = useBeltPlaces(useCheckUp()?.facts.charms.limit ?? null)
  const notes = useLooseNotes(useMemo(() => [...NOT_IN_BELT, ...slots], [slots]))
  const [all, setAll] = useState(false)
  const more = notes.length - MOST_TIPS
  return notes.length === 0 ? null : (
    <section className="planner-notes">
      <RuledTitle>{t('plannerNotes')}</RuledTitle>
      <ul>
        {(all ? notes : notes.slice(0, MOST_TIPS)).map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
      {!all && more > 0 ? (
        <button type="button" className="action" onClick={() => setAll(true)}>
          {t(more === 1 ? 'plannerNotesMoreOne' : 'plannerNotesMore', { n: more })}
        </button>
      ) : null}
    </section>
  )
}
