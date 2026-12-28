import { useText } from '../i18n/use-text'
import { HighlightMark } from '../highlight/HighlightMark'
import { Icon } from '../shell/Icon'
import type { Look } from './Button'
import './common.css'
import './pieces.css'

export type PieceFrameProps = Look & {
  /** Read aloud and shown under the mouse; an empty place says which it is. */
  name: string
  /** `PieceFigure`, of ../shell; none in an empty place. */
  picture?: React.ReactNode
  /** `swap`: worn, and the build has a better one. `have`: of the build, already worn. `new`: of
   *  the build, not owned yet; dashed, as a missing point of the tree. */
  state?: 'swap' | 'have' | 'new'
  /** The mark of the state in words; without it only a symbol, for a small board. */
  words?: boolean
  /** The one being compared. */
  chosen?: boolean
  /** Dark or thin in the picture: more light in it. */
  dark?: boolean
  /** Its picture is still coming. */
  waiting?: boolean
  /** Alone, out of a board: beside a name, or the big one of a column. */
  size?: 'small' | 'tall'
  onPress?: () => void
} & PointedAt

/** What ties a piece to the rest of the app: the hint of the game and the words of the AI. */
export type PointedAt = {
  /** What `useTipAnchor` gives, whole: the hint opens with the mouse, the keyboard and a touch. */
  tip?: React.HTMLAttributes<HTMLElement>
  /** Spoken of now: what `useHighlightNumber` gives, or `true` for a notice of the app. */
  lit?: number | boolean | null
}

export const numberOf = (lit: PointedAt['lit']): number | null =>
  typeof lit === 'number' ? lit : null

/** Only a hint with something to say: `useTipAnchor(null)` gives an object with nothing to open. */
export const tipThatOpens = (tip: PointedAt['tip']): PointedAt['tip'] =>
  tip?.onPointerOver ? tip : undefined

/** The press of the screen first, and then the hint, which stays open with a click. */
export const pressAndTip =
  (onPress?: () => void, tip?: PointedAt['tip']): React.MouseEventHandler<HTMLElement> =>
  (event) => {
    onPress?.()
    tip?.onClick?.(event)
  }

const MARK = {
  swap: { icon: 'change', said: 'sysSwap', word: 'sysSwapWord' },
  have: { icon: 'accept', said: 'sysHave', word: 'sysHaveWord' },
  new: { icon: 'new', said: 'sysNew', word: 'sysNewWord' }
} as const

/** One piece on a `Leather`. No ground of its own: the one drawing shows behind it. */
export function PieceFrame(props: PieceFrameProps): React.JSX.Element {
  const { t } = useText()
  const { name, picture, state, words, chosen, dark, waiting, size, onPress, lit } = props
  const tip = tipThatOpens(props.tip)
  const mark = state ? MARK[state] : null
  const number = numberOf(lit)
  const said = [
    name,
    ...(mark ? [t(mark.said)] : []),
    ...(number === null ? [] : [t('inConversation', { n: number })])
  ].join(', ')
  const all = {
    className: 'po-piece',
    // The hint of the game says it already, and better.
    title: tip ? undefined : name,
    'data-state': state,
    'data-look': props['data-look'],
    'data-dark': dark || undefined,
    'data-size': size,
    'data-lit': lit ? '' : undefined,
    'data-words': (mark && words) || undefined,
    'aria-busy': waiting || undefined
  }
  const inside = (
    <>
      {picture}
      {mark ? (
        <span className="po-piece-mark">
          <Icon name={mark.icon} inherit size={14} />
          {words ? <b>{t(mark.word)}</b> : null}
        </span>
      ) : null}
      <HighlightMark number={number} />
    </>
  )
  return onPress || tip ? (
    <button
      type="button"
      {...all}
      {...tip}
      aria-label={said}
      aria-pressed={chosen}
      onClick={pressAndTip(onPress, tip)}
    >
      {inside}
    </button>
  ) : (
    <span {...all} role="img" aria-label={said} data-chosen={chosen || undefined}>
      {inside}
    </span>
  )
}
