import { History } from 'lucide-react'
import { useAiAccessRead } from '../access/ai-access-store'
import { aiById } from '../ai/ai-registry'
import { useAccount } from '../chat/use-account'
import { useLaunchOptions } from '../chat/use-launch-options'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { askHidden } from './ask-hidden'
import {
  dropFound,
  keepAllFound,
  learnFromPast,
  leaveFound,
  stopLearning,
  useLearning,
  type Learning
} from './learn'
import { LineRow } from './LineRows'
import { pastMessages } from './past-messages'
import { Button } from '../system/Button'
import { SettingGroup, SettingNote, SettingRow } from '../system/Settings'
import { ConfirmButton } from '../settings/ConfirmButton'

function useWords(now: Learning, isReady: boolean): string {
  const { t } = useText()
  switch (now.is) {
    case 'reading':
      return t('learnReading')
    case 'asking':
      return t('learnAsking', { part: now.part, of: now.of })
    case 'nothing':
      return t('learnNothing')
    case 'no-past':
      return t('learnNoPast')
    case 'failed':
      return t('learnFailed')
    case 'kept':
      return t('learnKept', { n: now.count })
    default:
      return isReady ? `${t('learnPastText')} ${t('learnPastWarn')}` : t('learnNoAi')
  }
}

/** Reads the past only when it is pressed, and says before what it costs. */
export function LearnRow(): React.JSX.Element {
  const { t } = useText()
  const now = useLearning((state) => state.now)
  const ai = aiById(usePoe2Preferences((state) => state.ai))
  const account = useAccount(ai)
  const { launchOptions } = useLaunchOptions(ai, account)
  const access = useAiAccessRead()
  const isReady =
    account.blocked === null &&
    account.installed === true &&
    // A free model may keep what it gets: the person has to know it first.
    (ai.account !== 'free' || access?.freeModelTold === true)
  const isBusy = now.is === 'reading' || now.is === 'asking'
  return (
    <SettingRow
      symbol={History}
      name={t('learnPast')}
      text={<span role="status">{useWords(now, isReady)}</span>}
    >
      {isBusy ? (
        <Button onClick={stopLearning}>{t('learnStop')}</Button>
      ) : (
        <ConfirmButton
          label={t('learnPastGo')}
          confirm={t('learnPastYes')}
          disabled={!isReady || now.is === 'found'}
          onConfirm={() =>
            void learnFromPast({
              read: pastMessages,
              ask: (question, signal) => askHidden({ ai, launchOptions }, question, signal)
            })
          }
        />
      )}
    </SettingRow>
  )
}

/** What was found, before any of it is kept. */
export function FoundLines(): React.JSX.Element | null {
  const { t } = useText()
  const now = useLearning((state) => state.now)
  if (now.is !== 'found') {
    return null
  }
  return (
    <SettingGroup
      title={t('learnFound')}
      about={`${t('learnFoundText')}${now.isPartial ? ` ${t('learnPartial')}` : ''}`}
    >
      {now.lines.map(({ text }) => (
        <LineRow key={text} line={text}>
          <Button
            kind="word"
            aria-label={`${t('learnDrop')}: ${text}`}
            onClick={() => dropFound(text)}
          >
            {t('learnDrop')}
          </Button>
        </LineRow>
      ))}
      <SettingNote>
        <div className="po-setting-end">
          <Button kind="word" onClick={leaveFound}>
            {t('learnLeave')}
          </Button>
          <Button onClick={keepAllFound}>{t('learnKeep', { n: now.lines.length })}</Button>
        </div>
      </SettingNote>
    </SettingGroup>
  )
}
