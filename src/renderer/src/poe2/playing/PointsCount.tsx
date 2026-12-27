import { useState } from 'react'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import type { PlayingTree } from '../../../../shared/poe2/windows/playing'
import { isCountToAsk } from './count-to-ask'
import type { PlayingPart } from './playing-part'

/** More than any character has; the build may end with fewer than the person took. */
const MOST_POINTS = 300

/** Whoever starts in the middle of a build types the number once. */
function PointsField(props: {
  /** Null while nobody said it. */
  count: number | null
  said: string
  /** Pressed by the person, and not there from the start. */
  asked: boolean
  onCount: (count: number) => void
}): React.JSX.Element {
  const { count, said, asked, onCount } = props
  const [typed, setTyped] = useState<string | null>(null)
  const settle = (): void => {
    if (typed) {
      onCount(Math.min(MOST_POINTS, Number(typed)))
    }
    setTyped(null)
  }
  return (
    <input
      className="pl-number"
      inputMode="numeric"
      maxLength={3}
      aria-label={said}
      autoFocus={asked}
      placeholder="?"
      value={typed ?? count ?? ''}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setTyped(event.target.value.replace(/\D/g, ''))}
      onBlur={settle}
      onKeyDown={(event) => {
        if (isImeOwnedKeyboardEvent(event)) {
          return
        }
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        } else if (event.key === 'Escape') {
          setTyped(null)
        }
      }}
    />
  )
}

/** Points spent, readable from the game's chair. What corrects them, and why they may be wrong, waits
 *  in the number: by itself comes only that the game is no longer followed. The caller places the two
 *  parts. */
export function PointsCount(
  props: PlayingPart & {
    tree: PlayingTree
    children: (parts: { number: React.ReactNode; fix: React.ReactNode }) => React.ReactNode
  }
): React.JSX.Element {
  const { view, tree, texts, act } = props
  const { t } = texts
  const { count, total, estimated, corrected, doubt, offPath } = tree
  const [asked, setAsked] = useState(false)
  const isAsking = isCountToAsk(tree)
  // The title of the screen says it then.
  const isSaidAbove = isAsking && tree.unseen === true
  const said = isAsking ? t('playHowMany') : t('playPoints', { n: count, all: total })
  const isOpen = asked || isAsking
  const hasStopped = doubt !== null && !tree.oldTree && !isSaidAbove
  const off =
    offPath > 0 ? t(offPath === 1 ? 'playOffPathOne' : 'playOffPath', { n: offPath }) : null
  const tip = [doubt, off, t('playFixPoints')].filter((one) => one !== null)
  const isUnknown = estimated && view.level === null && count === 0
  const change = (value: number): void => {
    if (value !== count) {
      act({ name: 'playing-count', value })
    }
  }
  const number = isOpen ? (
    <PointsField
      count={isAsking || isUnknown ? null : count}
      said={said}
      asked={asked && !isAsking}
      onCount={change}
    />
  ) : (
    <button
      type="button"
      className={isUnknown ? 'pl-unknown' : 'pl-number'}
      aria-label={[isUnknown ? t('notInformed') : said, ...tip].join('. ')}
      title={tip.join('\n')}
      onClick={() => setAsked(true)}
    >
      {isUnknown ? t('notInformed') : count}
    </button>
  )
  const isCorrected = corrected && !isAsking
  const fix =
    hasStopped || (isOpen && (doubt !== null || off !== null || isCorrected)) ? (
      <div className="pl-fix">
        {doubt && !isSaidAbove ? (
          <em className="pl-doubt" role="status">
            {doubt}
          </em>
        ) : null}
        {isOpen && off ? <em className="pl-doubt">{off}</em> : null}
        {isOpen && isCorrected ? <em>{t('playCorrected')}</em> : null}
      </div>
    ) : null
  return (
    <div
      className="pl-progress"
      onKeyDown={(event) => event.key === 'Escape' && setAsked(false)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setAsked(false)
        }
      }}
    >
      {props.children({ number, fix })}
    </div>
  )
}
