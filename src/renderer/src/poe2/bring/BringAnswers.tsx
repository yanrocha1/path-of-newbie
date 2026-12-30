import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { PanelRow } from '../screens/Panel'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { useBring, type Choice } from './bring-state'
import { guideOf } from '../build/guide-links'
import { noButton, openPageOutside, reopenGuide, tryGuideAgain } from './bring-guide'
import { moreParts } from './kept-parts'
import { choose, chooseAgain, keepOwn, notChosen, notStarted, takeExample } from './bring-store'
import { isPart } from './GuidePhases'
import { PartsOrder } from './PartsOrder'
import { PartsQuestions } from './PartsQuestions'
import { BackToBefore, KeptAnswers, PlaceAnswers } from './PlaceAnswers'
import { PartsTray } from './PartsTray'

function Choices(props: {
  choices: readonly Choice[]
  reopen: React.ReactNode
}): React.JSX.Element {
  const { choices } = props
  const { t } = useText()
  const hasOwn = usePoe2Preferences((state) => state.character === 'build')
  return (
    <div className="bring-choices">
      {choices.map((choice, at) => {
        const name = choice.name ?? t('bringPageUnnamed', { n: at + 1 })
        return (
          <PanelRow
            key={choice.id}
            icon={<Icon name="build" size={24} />}
            title={name}
            end="arrow"
            onPress={() => void choose(choice, name)}
          />
        )
      })}
      <div className="bring-answers">
        {hasOwn ? (
          <Button kind="word" onClick={keepOwn}>
            {t('bringKeep')}
          </Button>
        ) : null}
        {props.reopen}
      </div>
    </div>
  )
}

/** The answers that need no writing, under the last thing said. */
export function BringAnswers(props: {
  /** Asks the AI about the build; null without one connected. */
  onPresent: (() => void) | null
  /** Shows the build; null where there is no such screen yet. */
  onSee: (() => void) | null
}): React.JSX.Element | null {
  const { t } = useText()
  const { wait, choices, guide, page, tray, listed, into, levelOf } = useBring()
  const example = usePoe2Preferences((state) => state.character === 'example')
  const { reading, build } = useBuild()
  const isOwn = usePoe2Preferences((state) => state.character === 'build')
  if (reading) {
    return null
  }
  const quiet = (label: string, run: () => void): React.JSX.Element => (
    <Button kind="word" onClick={run}>
      {label}
    </Button>
  )
  const reopen = !guide && guideOf(page ?? '') ? quiet(t('bringReopen'), reopenGuide) : null
  // It serves only up to a level: the rest is in the guide.
  const rest = build && isPart(build) ? quiet(t('partsRest'), moreParts) : null
  const isLeftBehind = isOwn && (tray.length > 0 || into !== null || levelOf !== null)
  const own = isLeftBehind ? quiet(t('bringKeep'), keepOwn) : null
  switch (wait) {
    case 'link':
      return (
        <>
          <PartsTray />
          <div className="bring-answers">
            {quiet(t('bringNotYet'), notChosen)}
            {own}
          </div>
        </>
      )
    case 'later':
      return (
        <>
          <PartsTray />
          <div className="bring-answers">
            {example ? null : quiet(t('useExample'), takeExample)}
            {own}
          </div>
        </>
      )
    case 'guide':
      return (
        <>
          <PartsTray />
          <div className="bring-answers">
            {reopen}
            {/* The guide beside has this one of its own. */}
            {guide || tray.length + listed.length > 0 ? null : quiet(t('bringNoButton'), noButton)}
            {own}
          </div>
        </>
      )
    case 'offline':
      return (
        <>
          <PartsTray />
          <div className="bring-answers">
            <Button onClick={tryGuideAgain}>{t('tryPageAgain')}</Button>
            {own}
          </div>
        </>
      )
    case 'order':
      return <PartsOrder />
    case 'group':
    case 'target':
    case 'either':
    case 'swaps':
      return <PartsQuestions wait={wait} />
    case 'page':
      return (
        <>
          <PartsTray />
          <div className="bring-answers">
            <Button onClick={openPageOutside}>{t('bringOpenPage')}</Button>
            {own}
          </div>
        </>
      )
    case 'choose':
      return <Choices choices={choices} reopen={reopen} />
    case 'level':
      return (
        <div className="bring-answers">
          <Button onClick={notStarted}>{t('bringNotStarted')}</Button>
          {rest ?? reopen}
          <BackToBefore />
        </div>
      )
    case 'next':
      return (
        <div className="bring-answers">
          {props.onPresent ? (
            <Button
              // In the first run the way on is the strong button.
              kind={props.onSee ? 'main' : 'plain'}
              title={t('bringPresentNote')}
              onClick={props.onPresent}
            >
              {t('bringPresent')}
            </Button>
          ) : null}
          {props.onSee ? (
            <Button kind={props.onPresent ? 'plain' : 'main'} onClick={props.onSee}>
              {t('bringSee')}
            </Button>
          ) : null}
          {choices.length > 1 ? quiet(t('bringOther'), chooseAgain) : null}
          {rest ?? reopen}
          <BackToBefore />
        </div>
      )
    case 'place':
      return <PlaceAnswers />
    case 'kept':
      return <KeptAnswers />
  }
}
