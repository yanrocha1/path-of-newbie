import { useText, type TextKey } from '../i18n/use-text'
import { Ember } from '../shell/Ember'
import { Icon, type IconName } from '../shell/Icon'
import { countedPath, countedStep, type CountedStep, type SetupStep } from './setup-path'

const NODES: Record<CountedStep, { name: TextKey; icon: IconName }> = {
  name: { name: 'trailName', icon: 'life' },
  language: { name: 'prefLanguage', icon: 'chat' },
  spoilers: { name: 'prefSpoilers', icon: 'overview' },
  character: { name: 'build', icon: 'build' },
  ai: { name: 'trailAi', icon: 'spirit' },
  play: { name: 'trailPlay', icon: 'playing' },
  ready: { name: 'trailReady', icon: 'fire' }
}

/** The whole way at a glance: what is behind, and the ember where the person is. */
export function SetupTrail(props: {
  path: readonly SetupStep[]
  step: SetupStep
  /** Steps left for later: behind the person, but not done. */
  skipped: readonly SetupStep[]
  onReturn: (step: SetupStep) => void
}): React.JSX.Element {
  const { t } = useText()
  const path = countedPath(props.path)
  const step = countedStep(props.step)
  const skipped = props.skipped.map(countedStep)
  const position = path.indexOf(step)
  return (
    <ol className="trail" aria-label={t('trail')}>
      {path.map((entry, index) => {
        const { name, icon } = NODES[entry]
        const passed = index < position
        const done = passed && !skipped.includes(entry)
        const label = <span className="trail-name">{t(name)}</span>
        return (
          <li
            key={entry}
            className={done ? 'done' : undefined}
            aria-current={entry === step ? 'step' : undefined}
          >
            {passed ? (
              <button type="button" onClick={() => props.onReturn(entry)}>
                <span className="node">
                  <Icon name={done ? 'accept' : icon} size={18} />
                </span>
                {label}
              </button>
            ) : (
              <>
                <span className="node">
                  {entry === step ? <Ember moving size={46} /> : <Icon name={icon} size={18} />}
                </span>
                {label}
              </>
            )}
          </li>
        )
      })}
    </ol>
  )
}
