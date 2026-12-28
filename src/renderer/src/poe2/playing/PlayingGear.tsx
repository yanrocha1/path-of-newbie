import { useMemo, useRef } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { PlayingPiece } from '../../../../shared/poe2/windows/playing'
import { isAuthored } from '../game-tip/author-tip'
import { AuthorMark } from '../game-tip/AuthorMark'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import { useNewPiece } from '../motion/use-new-piece'
import { imageNamed } from '../shell/item-images'
import { SymbolLight } from '../shell/LivingIcon'
import { PieceFigure } from '../shell/PieceFigure'
import type { PlayingPart } from './playing-part'
import { isEmpty } from '../screens/Inventory'
import { ToChangeMark } from '../screens/ToChangeMark'
import { WeaponSets } from '../screens/WeaponSets'
import '../styles/poe2-gear.css'
import '../styles/poe2-own-goal.css'

const BELT: readonly ItemSlot[] = ['lifeFlask', 'manaFlask', 'charm1', 'charm2', 'charm3']

function Piece({ view, piece, texts }: PlayingPart & { piece: PlayingPiece }): React.JSX.Element {
  const { t } = texts
  const { slot, name, mark, tip, wanted } = piece
  const subject = useMemo(() => tip && ({ kind: 'ready', view: tip } as const), [tip])
  const anchor = useTipAnchor(subject)
  const inBelt = BELT.includes(slot)
  const isOwn = view.board?.whose === 'own'
  const isUnique = piece.rarity === 'unique' && !inBelt
  const figure = (
    <PieceFigure
      slot={slot}
      image={piece.image === null ? null : imageNamed(piece.image.replaceAll('_', ' '))}
      picture={piece.picture}
      kind={piece.kind}
      empty={isEmpty({ name, wanted, kind: piece.kind })}
    />
  )
  return (
    <button
      type="button"
      data-place={slot}
      className={[inBelt ? '' : `slot ${slot}`, piece.rarity ?? (wanted ? 'wanted' : 'empty')]
        .join(' ')
        .trim()}
      data-swap={mark === 'swap' ? '' : undefined}
      data-gesture={isUnique ? 'unique' : undefined}
      aria-label={[
        `${piece.place}: ${name ?? wanted ?? t(isOwn ? 'gearUnknown' : 'emptySlot')}`,
        mark === 'swap' && name ? t('playMarkSwap') : null,
        piece.why,
        isAuthored(tip) ? t('authorTip') : null
      ]
        .filter(Boolean)
        .join('. ')}
      {...anchor}
    >
      {inBelt ? <i>{figure}</i> : figure}
      {isUnique ? <SymbolLight /> : null}
      {mark === 'other' ? <ToChangeMark label={t('gearNotYet')} /> : null}
      {isAuthored(tip) && !wanted ? <AuthorMark label={t('authorTip')} /> : null}
    </button>
  )
}

/** Whose the pieces are, and the way to the others. */
function BoardTop({ view, texts, act }: PlayingPart): React.JSX.Element | null {
  const { t } = texts
  const { board, unsaid } = view
  if (!board) {
    return null
  }
  const { whose, hasOwn, weaponSet } = board
  const isOwn = whose === 'own'
  return (
    <header className="pl-gear-top" data-whose={whose}>
      <h3>{t(isOwn ? 'gearOwn' : hasOwn ? 'gearGoalShort' : 'gearGoal')}</h3>
      {hasOwn ? (
        <button
          type="button"
          className="secondary"
          onClick={() => act({ name: 'playing-gear', whose: isOwn ? 'goal' : 'own' })}
        >
          {/* As wide with either word: the way back is where the person has just pressed. */}
          <span>{t(isOwn ? 'gearSeeGoal' : 'gearSeeOwn')}</span>
          <span aria-hidden="true">{t(isOwn ? 'gearSeeOwn' : 'gearSeeGoal')}</span>
        </button>
      ) : null}
      {hasOwn ? null : (
        <p>
          {t('gearNothing')}
          {unsaid?.pieces ? null : ` ${t('gearNothingHow')}`}
        </p>
      )}
      {weaponSet ? (
        <WeaponSets
          shown={weaponSet}
          onShow={(set) => act({ name: 'playing-weapons', set })}
          t={t}
        />
      ) : null}
    </header>
  )
}

/** The pieces where the game shows them: the person's or the build's, never both. Only one that asks
 *  for something is marked. */
export function PlayingGear(props: PlayingPart): React.JSX.Element {
  const { view, texts } = props
  const pieceOf = (piece: PlayingPiece): React.JSX.Element => (
    <Piece key={piece.slot} {...props} piece={piece} />
  )
  const board = useRef<HTMLElement>(null)
  const worn = useMemo(
    () => new Map(view.pieces.map(({ slot, name }) => [slot, name] as const)),
    [view.pieces]
  )
  const isOwn = view.board?.whose === 'own'
  useNewPiece(board, worn)
  const inBelt = view.pieces.filter(
    ({ slot, name, tip }) =>
      BELT.includes(slot) && (name !== null || isAuthored(tip) || (isOwn && slot.endsWith('Flask')))
  )
  return (
    <>
      <BoardTop {...props} />
      <section
        ref={board}
        className="pl-gear gear-board"
        data-whose={view.board?.whose}
        aria-label={texts.t(isOwn ? 'gearOwn' : view.board ? 'gearGoal' : 'playPieces')}
      >
        <div className="inventory">
          {view.pieces.filter(({ slot }) => !BELT.includes(slot)).map(pieceOf)}
        </div>
        {inBelt.length > 0 ? <div className="flask-belt">{inBelt.map(pieceOf)}</div> : null}
      </section>
      {isOwn && view.board?.asksForMore && !view.unsaid?.pieces ? (
        <p className="pl-gear-more">{texts.t('gearCopyMore')}</p>
      ) : null}
    </>
  )
}
