import type { PlayingUnsaid } from '../../../../shared/poe2/windows/playing'
import type { Poe2Texts } from '../i18n/texts'

/** One sentence with what the file does not bring, and the next step for each thing. */
export function UnsaidLine(props: {
  unsaid: PlayingUnsaid
  t: Poe2Texts['t']
  /** Null when following the game cannot be turned on from here. */
  onFollow: (() => void) | null
  onPieces: () => void
  button: 'secondary' | 'action'
}): React.JSX.Element {
  const { unsaid, t, onFollow, onPieces, button } = props
  const { level, pieces } = unsaid
  return (
    <div className="unsaid-line">
      <p>{t(level && pieces ? 'unsaidBoth' : level ? 'unsaidLevel' : 'unsaidPieces')}</p>
      <p>
        {[level ? t('unsaidLevelHow') : null, pieces ? t('unsaidPiecesHow') : null]
          .filter(Boolean)
          .join(' ')}
      </p>
      <div className="unsaid-answers">
        {level && onFollow ? (
          <button type="button" className={button} onClick={onFollow}>
            {t('playFollow')}
          </button>
        ) : null}
        {pieces ? (
          <button type="button" className={button} onClick={onPieces}>
            {t('unsaidPiecesBring')}
          </button>
        ) : null}
      </div>
    </div>
  )
}
