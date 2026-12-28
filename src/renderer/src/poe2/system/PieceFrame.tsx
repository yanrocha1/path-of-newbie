import { useText } from '../i18n/use-text'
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
}

const MARK = {
  swap: { icon: 'change', said: 'sysSwap', word: 'sysSwapWord' },
  have: { icon: 'accept', said: 'sysHave', word: 'sysHaveWord' },
  new: { icon: 'new', said: 'sysNew', word: 'sysNewWord' }
} as const

/** One piece on a `Leather`. No ground of its own: the one drawing shows behind it. */
export function PieceFrame(props: PieceFrameProps): React.JSX.Element {
  const { t } = useText()
  const { name, picture, state, words, chosen, dark, waiting, size, onPress } = props
  const mark = state ? MARK[state] : null
  const said = mark ? `${name}, ${t(mark.said)}` : name
  const all = {
    className: 'po-piece',
    title: name,
    'data-state': state,
    'data-look': props['data-look'],
    'data-dark': dark || undefined,
    'data-size': size,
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
    </>
  )
  return onPress ? (
    <button type="button" {...all} aria-label={said} aria-pressed={chosen} onClick={onPress}>
      {inside}
    </button>
  ) : (
    <span {...all} role="img" aria-label={said} data-chosen={chosen || undefined}>
      {inside}
    </span>
  )
}
