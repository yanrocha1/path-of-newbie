import { useRef } from 'react'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { PanelRow } from '../screens/Panel'
import { Icon } from '../shell/Icon'
import { useBring, type Choice } from './bring-state'
import { guideOf } from '../build/guide-links'
import { noButton, openPageOutside, reopenGuide, tryGuideAgain } from './bring-guide'
import { moreParts } from './bring-parts'
import {
  bringFiles,
  choose,
  chooseAgain,
  chooseBuildFile,
  keepOwn,
  notChosen,
  notStarted,
  takeExample
} from './bring-store'
import { isPart } from './GuidePhases'
import { PartsOrder } from './PartsOrder'
import { PartsQuestions } from './PartsQuestions'
import { PartsTray } from './PartsTray'

const PAGE_FILES = '.build,.xml,.zip,.html,.htm'
const PHASE_FILES = '.build,.zip'

function Choices(props: {
  choices: readonly Choice[]
  reopen: React.ReactNode
}): React.JSX.Element {
  const { choices } = props
  const { t } = useText()
  const hasOwn = usePoe2Preferences((state) => state.character === 'build')
  return (
    <div className="talk-choices">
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
      <div className="talk-more">
        {hasOwn ? (
          <button type="button" className="action" onClick={keepOwn}>
            {t('bringKeep')}
          </button>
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
  const { wait, choices, guide, page, tray, into } = useBring()
  const firstRun = usePoe2Preferences((state) => !state.setupDone)
  const example = usePoe2Preferences((state) => state.character === 'example')
  const { reading, build } = useBuild()
  const isOwn = usePoe2Preferences((state) => state.character === 'build')
  const picker = useRef<HTMLInputElement>(null)
  if (reading) {
    return null
  }
  const quiet = (label: string, run: () => void): React.JSX.Element => (
    <button type="button" className="action" onClick={run}>
      {label}
    </button>
  )
  /** Afterwards the guide has a tab in the Browser, and nothing has to bring it back. */
  const reopen =
    firstRun && !guide && guideOf(page ?? '') ? quiet(t('bringReopen'), reopenGuide) : null
  const files = (label: string, accept: string): React.JSX.Element => (
    <>
      <input
        ref={picker}
        type="file"
        accept={accept}
        multiple
        hidden
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])]
          if (chosen.length > 0) {
            void bringFiles(chosen)
          }
          event.target.value = ''
        }}
      />
      {quiet(label, () => picker.current?.click())}
    </>
  )
  // It serves only up to a level: the rest is in the guide.
  const rest = build && isPart(build) ? quiet(t('partsRest'), moreParts) : null
  switch (wait) {
    case 'link':
      return (
        <div className="talk-answers">
          {quiet(t('bringHaveFile'), () => void chooseBuildFile())}
          {quiet(t('bringNotYet'), notChosen)}
        </div>
      )
    case 'later':
      return (
        <div className="talk-answers">
          {example ? null : quiet(t('useExample'), takeExample)}
          {quiet(t('bringHaveFile'), () => void chooseBuildFile())}
        </div>
      )
    case 'guide':
      return (
        <>
          <PartsTray />
          <div className="talk-answers">
            {reopen}
            {/* The guide beside the talk has these two of its own. */}
            {guide || tray.length > 0 ? null : quiet(t('bringNoButton'), noButton)}
            {guide || reopen || tray.length > 0 ? null : quiet(t('bringTrouble'), openPageOutside)}
            {files(t('partsHaveFiles'), PHASE_FILES)}
            {isOwn && (tray.length > 0 || into !== null) ? quiet(t('bringKeep'), keepOwn) : null}
          </div>
        </>
      )
    case 'offline':
      return (
        <div className="talk-answers">
          <button type="button" className="secondary" onClick={tryGuideAgain}>
            {t('tryPageAgain')}
          </button>
          {files(t('partsHaveFiles'), PHASE_FILES)}
        </div>
      )
    case 'order':
      return <PartsOrder />
    case 'group':
    case 'same':
    case 'target':
    case 'either':
    case 'swaps':
      return <PartsQuestions wait={wait} />
    case 'page':
      return (
        <div className="talk-answers">
          <button type="button" className="secondary" onClick={openPageOutside}>
            {t('bringOpenPage')}
          </button>
          {files(t('bringChoosePage'), PAGE_FILES)}
        </div>
      )
    case 'choose':
      return <Choices choices={choices} reopen={reopen} />
    case 'level':
      return (
        <div className="talk-answers">
          <button type="button" className="secondary" onClick={notStarted}>
            {t('bringNotStarted')}
          </button>
          {rest ?? reopen}
        </div>
      )
    case 'next':
      return (
        <div className="talk-answers">
          {props.onPresent ? (
            <button
              type="button"
              // In the first run the way on is the strong button.
              className={props.onSee ? 'primary' : 'secondary'}
              title={t('bringPresentNote')}
              onClick={props.onPresent}
            >
              {t('bringPresent')}
            </button>
          ) : null}
          {props.onSee ? quiet(t('bringSee'), props.onSee) : null}
          {choices.length > 1 ? quiet(t('bringOther'), chooseAgain) : null}
          {rest ?? reopen}
        </div>
      )
  }
}
