import type { Poe2BroughtBuild } from '../../../../shared/poe2/build'
import { ClassSymbol } from '../art/ClassSymbol'
import { useText } from '../i18n/use-text'
import { PanelRow } from '../screens/Panel'
import { Button } from '../system/Button'
import {
  answerTarget,
  chooseEither,
  chooseGroup,
  isOneClass,
  joinGuides,
  leaveParts,
  loseSwaps,
  TARGET_ANSWERS
} from './bring-parts'
import { useBring, type Wait } from './bring-state'
import { guideBeside, toChoose } from './parts-draft'

function Groups(): React.JSX.Element {
  const { t } = useText()
  const groups = useBring((state) => state.groups)
  const nameOf = (group: readonly Poe2BroughtBuild[]): string =>
    group.length === 1
      ? group[0]!.name
      : [
          group.find((one) => one.ascendancy)?.ascendancy ??
            group.find((one) => one.className)?.className,
          t('partsCount', { n: group.length })
        ]
          .filter(Boolean)
          .join(' \u00b7 ')
  return (
    <div className="bring-choices">
      {groups.map((group) => {
        const [first] = group
        const name = nameOf(group)
        return (
          <PanelRow
            key={first?.id}
            icon={
              <ClassSymbol
                character={{
                  className: group.find((one) => one.className)?.className ?? '',
                  ascendancy: group.find((one) => one.ascendancy)?.ascendancy ?? null
                }}
                size={26}
              />
            }
            title={name}
            text={
              group.length === 1
                ? t('bringPoints', { n: first?.points ?? 0 })
                : group.map((one) => one.name).join(', ')
            }
            end="arrow"
            onPress={() => void chooseGroup(group, name)}
          />
        )
      })}
      {/* Two classes never are one build. */}
      {isOneClass(groups.flat()) ? (
        <Button kind="word" onClick={() => void joinGuides()}>
          {t('partsAllSame')}
        </Button>
      ) : null}
    </div>
  )
}

function Either(): React.JSX.Element {
  const { t } = useText()
  const draft = useBring((state) => state.draft)
  return (
    <div className="bring-choices">
      {toChoose(draft).map((part) => (
        <PanelRow
          key={part.id}
          icon={
            <ClassSymbol
              character={{ className: part.className ?? '', ascendancy: part.ascendancy }}
              size={26}
            />
          }
          title={part.name}
          text={[t('bringPoints', { n: part.points }), guideBeside(part, draft)]
            .filter(Boolean)
            .join(' \u00b7 ')}
          end="arrow"
          onPress={() => void chooseEither(part)}
        />
      ))}
    </div>
  )
}

/** What only the person can say of the phases, each in one press. */
export function PartsQuestions({ wait }: { wait: Wait }): React.JSX.Element | null {
  const { t } = useText()
  const two = (yes: [string, () => void], no: [string, () => void]): React.JSX.Element => (
    <div className="bring-answers">
      <Button kind="main" onClick={yes[1]}>
        {yes[0]}
      </Button>
      <Button onClick={no[1]}>{no[0]}</Button>
    </div>
  )
  switch (wait) {
    case 'group':
      return <Groups />
    case 'either':
      return <Either />
    case 'target':
      return (
        <>
          <div className="bring-answers">
            {(['phase', 'use', 'keep'] as const).map((one) => (
              <Button
                key={one}
                kind={one === 'phase' ? 'main' : 'plain'}
                onClick={() => void answerTarget(one)}
              >
                {t(TARGET_ANSWERS[one])}
              </Button>
            ))}
          </div>
          <p className="muted">{t('placeNote')}</p>
        </>
      )
    case 'swaps':
      // Losing something is never the strong button.
      return two([t('partsLeave'), leaveParts], [t('partsSwapsYes'), () => void loseSwaps()])
    default:
      return null
  }
}
