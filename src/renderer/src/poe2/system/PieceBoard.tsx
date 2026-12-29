import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Choice } from './Choice'
import { Leather } from './Leather'
import { PiecePlaces } from './PiecePlaces'
import { PieceFrame, type PieceFrameProps } from './PieceFrame'
import './common.css'
import './pieces.css'

export type BoardPiece = PieceFrameProps & { slot: ItemSlot }

const IN_A_ROW: ReadonlySet<ItemSlot> = new Set([
  'lifeFlask',
  'manaFlask',
  'charm1',
  'charm2',
  'charm3'
])

/** The pieces where the game has them, inside a `Leather`, with flasks and charms under them. */
export function PieceBoard(props: {
  label: string
  pieces: readonly BoardPiece[]
}): React.JSX.Element {
  const place = ({ slot, ...piece }: BoardPiece): React.JSX.Element => (
    <span key={slot} data-place={slot} style={IN_A_ROW.has(slot) ? undefined : { gridArea: slot }}>
      <PieceFrame {...piece} />
    </span>
  )
  const low = props.pieces.filter(({ slot }) => IN_A_ROW.has(slot))
  return (
    <div className="po-board" role="group" aria-label={props.label}>
      <PiecePlaces belt={low.length > 0 ? low.map(place) : null}>
        {props.pieces.filter(({ slot }) => !IN_A_ROW.has(slot)).map(place)}
      </PiecePlaces>
    </div>
  )
}

export type Whose = 'worn' | 'goal'

/** What the person wears and what the build asks for, one at a time in the same place. Leather and
 *  full lines are what is worn; the dark, dashed lines and the title in italic are the goal. */
export function WornOrGoal(props: {
  whose: Whose
  onWhose: (whose: Whose) => void
  title: string
  /** How many are to swap or to find, and how many stay. */
  counts: { swap: string; stay: string }
  pieces: readonly BoardPiece[]
  /** The choice of the set of weapons, at the foot. */
  sets?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { whose, onWhose, title, counts, pieces, sets } = props
  const goal = whose === 'goal'
  return (
    <Leather goal={goal} label={t(goal ? 'sysGoal' : 'sysWorn')}>
      <div className="po-whose">
        <div>
          <Choice
            even
            label={t('sysWhose')}
            value={whose}
            onChange={onWhose}
            options={[
              { value: 'worn', name: t('sysWorn') },
              { value: 'goal', name: t('sysGoal') }
            ]}
          />
          <h2>{title}</h2>
          <p>
            {goal ? <i data-dashed /> : <Icon name="change" inherit />}
            {counts.swap}
          </p>
          <p>
            <i />
            {counts.stay}
          </p>
          {sets ? <footer>{sets}</footer> : null}
        </div>
        <PieceBoard label={title} pieces={pieces.map((piece) => ({ ...piece, words: true }))} />
      </div>
    </Leather>
  )
}
