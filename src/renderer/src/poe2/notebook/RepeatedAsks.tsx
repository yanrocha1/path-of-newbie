import { useEffect, useMemo, useState } from 'react'
import { MOST_ASKS } from '../../../../shared/poe2/notebook'
import { repeatedAsks } from '../../../../shared/poe2/notebook/repeated-asks'
import { keepAsk, refuseAsk } from '../chat/notebook'
import { useText, type TextKey } from '../i18n/use-text'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { pastMessages } from './past-messages'
import { Button } from '../system/Button'
import { SettingRow } from '../system/Settings'

/** The app's own ready questions are one click away already. */
const READY: readonly TextKey[] = [
  'askDied',
  'askLastItem',
  'askAlike',
  'askFirstLevels',
  'askNextLevels',
  'askImprove',
  'askChaos',
  'askPoints',
  'askBegin',
  'askWhatIsBuild',
  'askTree'
]
const readyQuestions = (['pt', 'en'] as const).flatMap((language) =>
  READY.map((key) => textsIn(language).t(key))
)

/** What the person asks again and again, counted here, to keep with one click. */
export function RepeatedAsks(): React.JSX.Element | null {
  const { t } = useText()
  const asks = usePoe2Preferences((state) => state.asks)
  const refused = usePoe2Preferences((state) => state.asksRefused)
  const [said, setSaid] = useState<readonly string[]>([])
  useEffect(() => {
    const own = new AbortController()
    pastMessages(own.signal).then(
      (texts) => own.signal.aborted || setSaid(texts),
      () => undefined
    )
    return () => own.abort()
  }, [])
  const found = useMemo(
    () => repeatedAsks(said, [...asks, ...readyQuestions], refused),
    [said, asks, refused]
  )
  return found.length === 0 || asks.length >= MOST_ASKS ? null : (
    <>
      {found.map(({ text, times }) => (
        <SettingRow key={text} name={text} text={t('asksRepeated', { n: times })}>
          <Button
            kind="word"
            aria-label={`${t('askLeave')}: ${text}`}
            onClick={() => refuseAsk(text)}
          >
            {t('askLeave')}
          </Button>
          <Button aria-label={`${t('askKeep')}: ${text}`} onClick={() => keepAsk(text)}>
            {t('askKeep')}
          </Button>
        </SettingRow>
      ))}
    </>
  )
}
