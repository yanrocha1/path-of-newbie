import { useEffect, useRef, useState } from 'react'
import type { LevelingStep } from '../../../../shared/poe2/leveling'
import { useText } from '../i18n/use-text'
import { useOpens } from '../motion/use-opens'
import { Button } from '../system/Button'
import { markStep } from './leveling-store'
import { StepPicture } from './StepPicture'
import type { LevelingWords } from './step-words'

type LeftProps = {
  steps: readonly LevelingStep[]
  words: LevelingWords
  onLook: (step: LevelingStep) => void
}

function LeftList({ steps, words, onLook }: LeftProps): React.JSX.Element {
  const { t } = useText()
  const list = useRef<HTMLDivElement>(null)
  useOpens(list)
  return (
    <div
      ref={list}
      className="lv-left-list"
      role="dialog"
      aria-label={t(steps.length === 1 ? 'levelLeftOne' : 'levelLeft', { n: steps.length })}
    >
      {steps.length > 1 ? (
        <Button kind="word" onClick={() => steps.forEach((step) => void markStep(step.id, true))}>
          {t('levelTookAll')}
        </Button>
      ) : null}
      <ul>
        {steps.map((step) => (
          <li key={step.id}>
            <button type="button" className="lv-left-step" onClick={() => onLook(step)}>
              <StepPicture step={step} />
              <span>
                <b>{words.step(step).name}</b>
                <small>{words.act(step.act)}</small>
              </span>
            </button>
            <Button
              aria-label={`${t('levelTook')}: ${words.step(step).name}`}
              onClick={() => void markStep(step.id, true)}
            >
              {t('levelTook')}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The bonuses of earlier acts that nobody marked: one quiet line that opens over the road. */
export function LeftBehind(props: LeftProps): React.JSX.Element | null {
  const { steps, words, onLook } = props
  const { t } = useText()
  const [open, setOpen] = useState(false)
  const place = useRef<HTMLDivElement>(null)
  const isOpen = open && steps.length > 0
  useEffect(() => {
    if (!isOpen) {
      return undefined
    }
    const press = (event: PointerEvent): void => {
      if (event.target instanceof Node && !place.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false)
        place.current?.querySelector('button')?.focus()
      }
    }
    addEventListener('pointerdown', press)
    addEventListener('keydown', key)
    return () => {
      removeEventListener('pointerdown', press)
      removeEventListener('keydown', key)
    }
  }, [isOpen])
  if (steps.length === 0) {
    return null
  }
  return (
    <div ref={place} className="lv-left">
      <Button kind="word" aria-expanded={isOpen} onClick={() => setOpen(!open)}>
        {t(steps.length === 1 ? 'levelLeftOne' : 'levelLeft', { n: steps.length })}
      </Button>
      {isOpen ? (
        <LeftList
          steps={steps}
          words={words}
          onLook={(step) => {
            setOpen(false)
            onLook(step)
          }}
        />
      ) : null}
    </div>
  )
}
