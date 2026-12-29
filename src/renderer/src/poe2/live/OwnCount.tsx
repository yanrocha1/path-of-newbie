import { useMemo, useState } from 'react'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import { useText } from '../i18n/use-text'
import { forgetClicked } from '../playing/click-point'
import { correctPoints, useLive } from './live-store'
import { doubtWords, troubleWords } from './live-words'

/** The number takes the place of the last click, so there is no way back from that one any more. */
const say = (points: number | null): Promise<boolean> => {
  forgetClicked()
  return correctPoints(points)
}

/** How many tree points the person has, and the way to correct it when the reading missed some.
 *  `read` is null when the first ones are only supposed: their number would say nothing. */
export function OwnCount(props: {
  read: number | null
  /** Those of the ascendancy, which the game counts apart. */
  ascendancy?: number
}): React.JSX.Element {
  const { read, ascendancy = 0 } = props
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const [typed, setTyped] = useState<string | null>(null)
  const [wasTyped, setWasTyped] = useState(false)
  const said = state?.character?.said
  const marked = state?.character?.marked
  const points = said ?? read
  const save = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (typed === '' || (await say(Number(typed)))) {
      setTyped(null)
    }
  }
  const trouble = state && troubleWords(text, state)
  const doubt = doubtWords(text, state)
  const title = t(points === 1 ? 'liveSpentOne' : 'liveSpent')
  const isCorrected = said !== undefined || marked !== undefined
  const isPlain = !isCorrected && !trouble && !doubt
  const tip = useTipPiece(
    useMemo(
      () => (isPlain ? { kind: 'words', title, lines: [t('liveFromGame')] } : null),
      [isPlain, title, t]
    )
  )
  const fix = (
    <button
      type="button"
      className="count-fix"
      autoFocus={wasTyped}
      onClick={() => {
        setWasTyped(true)
        setTyped(String(points ?? ''))
      }}
    >
      {t(points === null ? 'liveFixTell' : 'liveFix')}
    </button>
  )
  return (
    <>
      {typed === null ? (
        <div className="count">
          {points === null ? (
            fix
          ) : (
            <>
              <span {...tip}>
                <strong>{points}</strong> {title}
              </span>
              <small>
                <span>{fix}</span>
                {ascendancy > 0 ? <span>{t('ascendancyPoints', { n: ascendancy })}</span> : null}
              </small>
            </>
          )}
        </div>
      ) : (
        <form className="count" onSubmit={(event) => void save(event)}>
          <input
            autoFocus
            inputMode="numeric"
            maxLength={3}
            aria-label={t('liveFixWhat')}
            value={typed}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setTyped(event.target.value.replace(/\D/g, ''))}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                // Only this closes, and not the list it is in.
                event.preventDefault()
                setTyped(null)
              }
            }}
          />
          <button type="submit" className="primary">
            {t('liveFixSave')}
          </button>
        </form>
      )}
      {trouble ? <p role="status">{trouble}</p> : null}
      {isCorrected ? (
        <p className="muted">
          {read === null ? t('liveFixedOnly') : t('liveFixed', { n: marked?.read ?? read })}{' '}
          <button type="button" className="count-fix" onClick={() => void say(null)}>
            {t('liveFixBack')}
          </button>
        </p>
      ) : trouble ? null : doubt ? (
        <p role="status">{doubt}</p>
      ) : null}
    </>
  )
}
