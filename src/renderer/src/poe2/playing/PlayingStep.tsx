import { useRef } from 'react'
import type { PlayingRoad } from '../../../../shared/poe2/windows/playing-road'
import { StepNote } from '../leveling/StepNote'
import { useMoveOnChange } from '../motion/use-motion'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import type { PlayingPart } from './playing-part'

const ARRIVES = [
  { opacity: 0.1, transform: 'translateY(0.45em)' },
  { opacity: 1, transform: 'none' }
]

/** With no point to spend, the next step of the act takes the place of the point in the title. */
export function PlayingStep(
  props: Pick<PlayingPart, 'texts' | 'act'> & { road: PlayingRoad; notice: React.ReactNode }
): React.JSX.Element {
  const { road, notice, act } = props
  const { spare } = road
  const { t } = props.texts
  const title = useRef<HTMLHeadingElement>(null)
  useMoveOnChange(title, road.id, ARRIVES, { duration: 280 })
  return (
    <>
      <header className="pl-next">
        <div className="pl-said" aria-live="polite">
          <div>
            <span className="eyebrow">{road.eyebrow}</span>
            <h1 ref={title} data-long={road.name.length > 13 || undefined}>
              <button
                type="button"
                className="pl-title"
                title={t('levelShow')}
                onClick={() => act({ name: 'playing-open', place: 'leveling' })}
              >
                {road.name}
              </button>
            </h1>
          </div>
          <div className="pl-effect">
            <StepNote
              id={road.id}
              note={road.note}
              hides={road.hides}
              where={t('levelWhere')}
              onWhere={() => act({ name: 'playing-step-where', step: road.id })}
            />
            {spare ? (
              <div className="pl-spare">
                <span>{spare.line}</span>
                <Button
                  kind="word"
                  onClick={() => act({ name: 'playing-step-done', step: spare.id })}
                >
                  {spare.did}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          className="primary"
          data-lets-go
          onClick={() => act({ name: 'playing-step-done', step: road.id })}
        >
          <Icon name="accept" size={18} inherit />
          {road.did}
        </button>
      </header>
      {notice ? (
        <div className="pl-tells">
          <div className="pl-notice">{notice}</div>
        </div>
      ) : null}
    </>
  )
}
