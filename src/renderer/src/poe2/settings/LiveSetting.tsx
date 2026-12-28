import { useState } from 'react'
import { ListChecks, MessageCircle, Radio } from 'lucide-react'
import { useText } from '../i18n/use-text'
import { useLiveConsent } from '../live/LiveConsent'
import { answerLive, chooseGameFolder, letAiKnow, turnLive, useLive } from '../live/live-store'
import { liveWords, wordsOfAll } from '../live/live-words'
import { forgetPieces, undoWear, useOwnPieces } from '../live/own-pieces-store'
import { usePieceCheck } from '../live/PieceCheck'
import { THINGS } from '../ready-to-play/things'
import { Button } from '../system/Button'
import { SettingOption, SettingRow } from '../system/Settings'

/** Turning it on goes through the screen that says what is read; turning it off is at once. */
export function LiveSetting(): React.JSX.Element {
  const text = useText()
  const { t } = text
  const state = useLive((all) => all.state)
  const consent = useLiveConsent()
  const check = usePieceCheck()
  const worn = useOwnPieces(({ pieces }) => pieces.worn.length)
  const everyone = useOwnPieces(({ pieces }) => pieces.everyone)
  const [failed, setFailed] = useState(false)
  const words = wordsOfAll(text, state?.characters ?? [])
  // Turned off here, and what the person was told then of the pieces they kept.
  const [left, setLeft] = useState<'kept' | 'forgotten' | null>(null)
  const on = state?.on ?? false
  return (
    <>
      <SettingRow
        symbol={Radio}
        name={t(THINGS.follow.name)}
        text={
          <>
            {t('liveShort')}
            {on && state ? (
              <span role="status" data-said="">
                {liveWords(text, state)}{' '}
                {t(everyone > 0 ? 'liveOffForgetsNotPieces' : 'liveOffForgets')}
              </span>
            ) : left ? (
              <span role="status" data-said="">
                {t(left === 'kept' ? 'liveOffPieces' : 'liveOffPiecesGone')}
              </span>
            ) : null}
            {failed ? (
              <span role="alert" data-problem="">
                {t('liveFailed')}
              </span>
            ) : null}
          </>
        }
        id="settings-live"
        on={on}
        disabled={!state}
        onChange={(next) => {
          setLeft(null)
          if (next) {
            consent()
          } else {
            void turnLive(false).then((done) => {
              setFailed(!done)
              setLeft(done && everyone > 0 ? 'kept' : null)
            })
          }
        }}
      >
        {on && state?.trouble ? (
          <Button onClick={() => void chooseGameFolder()}>{t('liveChooseFolder')}</Button>
        ) : null}
        {!on && left ? (
          <Button
            onClick={() =>
              void (left === 'kept' ? forgetPieces() : undoWear()).then((done) => {
                setFailed(!done)
                setLeft(done ? (left === 'kept' ? 'forgotten' : 'kept') : left)
              })
            }
          >
            {t(left === 'kept' ? 'liveOffForgetPieces' : 'wearUndo')}
          </Button>
        ) : null}
      </SettingRow>
      {on && state ? (
        <SettingRow
          symbol={MessageCircle}
          name={t('liveAi')}
          text={t('liveAiText')}
          id="settings-live-ai"
          // Not told yet, it is what comes next: turned off here, it never begins.
          on={state.ai === 'on' || state.untold === true}
          onChange={(next) => void letAiKnow(next).then((done) => setFailed(!done))}
        />
      ) : null}
      {on && state && state.characters.length > 1 ? (
        <div role="radiogroup" aria-label={t('liveWhich')}>
          {state.characters.map((option, at) => (
            <SettingOption
              key={option.id}
              group="live-character"
              name={words.get(option.id) ?? ''}
              text={t(at === 0 && state.character ? 'liveShown' : 'liveShowThis')}
              checked={at === 0 && state.character !== null}
              onPick={() => void answerLive({ question: null, option: option.id })}
            />
          ))}
        </div>
      ) : null}
      <SettingRow
        symbol={ListChecks}
        name={t('checkTitle')}
        text={
          worn > 0 ? t(worn === 1 ? 'checkKeptOne' : 'checkKept', { n: worn }) : t('checkShort')
        }
      >
        <Button onClick={check}>{t('checkOpen')}</Button>
      </SettingRow>
    </>
  )
}
