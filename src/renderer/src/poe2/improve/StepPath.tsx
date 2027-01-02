import { MOST_IMPROVE_STEPS, type ImproveStep } from '../../../../shared/poe2/improve'
import type { StepWords } from './found-words'
import { useText } from '../i18n/use-text'
import { Change } from '../system/Numbers'

/** All the steps at once, the one that helps most first. Their places are there before they are, so
 *  that nothing moves when one comes. */
export function StepPath(props: {
  steps: readonly ImproveStep[]
  wordsOf: (step: ImproveStep) => StepWords
  /** What it gives, or how much is missing, in two or three words. */
  saidOf: (step: ImproveStep) => string
  chosen: number | null
  isWorking: boolean
  /** There may be more than these: their places wait for them. */
  isOpen: boolean
  onChoose: (at: number) => void
}): React.JSX.Element {
  const { steps, wordsOf, saidOf, chosen, isWorking, isOpen, onChoose } = props
  const { t } = useText()
  const next = steps.findIndex(({ done }) => !done)
  const coming = isOpen ? Math.max(0, MOST_IMPROVE_STEPS - steps.length) : 0
  return (
    <ol className="wn-path" aria-label={t('wornPath')} aria-busy={isWorking || undefined}>
      {steps.map((step, at) => {
        const { title, cost } = wordsOf(step)
        return (
          <li key={at} data-next={at === next || undefined} data-done={step.done || undefined}>
            <button
              type="button"
              aria-current={at === chosen ? 'step' : undefined}
              onClick={() => onChoose(at)}
            >
              <span>{at + 1}</span>
              <span>
                <b>{title.join(' ').trim()}</b>
                {step.done ? (
                  <small>{t('foundDone')}</small>
                ) : (
                  <Change turn={step.kind === 'plan' || step.kind === 'piece' ? 'better' : 'same'}>
                    {[saidOf(step), cost].filter(Boolean).join(' · ')}
                  </Change>
                )}
              </span>
            </button>
          </li>
        )
      })}
      {Array.from({ length: coming }, (_, at) => (
        <li key={`coming-${at}`} data-coming>
          <span>{steps.length + at + 1}</span>
        </li>
      ))}
    </ol>
  )
}
