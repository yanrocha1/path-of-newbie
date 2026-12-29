import type { AiEntry } from '../ai/ai-registry'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { ShownThing } from '../ready-to-play/things'
import { Icon } from '../shell/Icon'
import type { Solved } from './setup-path'

export type ConnectionProps = { ai: AiEntry; solved: Solved; withoutAi: boolean }

/** All that was chosen, in one look. */
export function ReadyStep(
  props: ConnectionProps & { things: readonly ShownThing[] }
): React.JSX.Element {
  const { ai, solved, withoutAi, things } = props
  const { t } = useText()
  const turnedOn = things.filter(({ isOn }) => isOn).length
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const character = useShownCharacter()
  // One may already be on this PC, and "not now" still counts.
  const connected = solved.connector && solved.account && !withoutAi
  const lines: { name: string; value: string; missing?: boolean }[] = [
    {
      name: t('trailAi'),
      value: t(connected ? 'readyAi' : withoutAi ? 'readyWithoutAi' : 'readyAiLater', {
        ai: ai.name
      }),
      missing: !connected
    },
    {
      name: t('build'),
      value: character?.example ? t('readyExample') : (character?.name ?? t('readyNoCharacter'))
    },
    ...(things.length === 0
      ? []
      : [
          {
            name: t('readyPlaySummary'),
            value: t(
              turnedOn === things.length
                ? 'readyPlayAll'
                : turnedOn === 0
                  ? 'readyPlayNone'
                  : 'readyPlaySome',
              { n: turnedOn, total: things.length }
            )
          }
        ]),
    { name: t('prefSpoilers'), value: t(spoilers ? 'withSpoilers' : 'withoutSpoilers') }
  ]
  return (
    <dl className="summary">
      {lines.map((line) => (
        <div key={line.name}>
          <Icon name={line.missing ? 'alert' : 'accept'} />
          <dt>{line.name}</dt>
          <dd>{line.value}</dd>
        </div>
      ))}
    </dl>
  )
}
