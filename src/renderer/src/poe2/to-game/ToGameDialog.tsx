import { useEffect, useRef, useState } from 'react'
import type { ToGameLeft, ToGameRequest, ToGameSaved } from '../../../../shared/poe2/to-game'
import { useGameWords, useMissingGameTexts } from '../game-tip/use-game-words'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { takeToGame, useToGame } from './to-game-store'

function leftLines(
  left: ToGameLeft,
  { t }: Poe2Texts,
  gemName: (name: string) => string
): readonly string[] {
  const counted = (
    key:
      | 'toGameJewels'
      | 'toGameRunes'
      | 'toGameGemsOff'
      | 'toGameGemsUnknown'
      | 'toGamePointsLost'
      | 'toGameItemsLost',
    n: number
  ): readonly string[] => (n > 0 ? [t(key, { n })] : [])
  return [
    ...counted('toGameJewels', left.jewels),
    ...(left.metaGems.length > 0
      ? [t('toGameMeta', { list: left.metaGems.map(gemName).join(', ') })]
      : []),
    ...(left.supports.length > 0
      ? [t('toGameSupportsAlone', { list: left.supports.map(gemName).join(', ') })]
      : []),
    ...counted('toGameRunes', left.runes),
    ...counted('toGameGemsOff', left.gemsOff),
    ...counted('toGameGemsUnknown', left.gemsUnknown),
    ...counted('toGamePointsLost', left.points),
    ...counted('toGameItemsLost', left.items),
    ...(left.stages.length > 0 ? [t('toGameStagesLost', { list: left.stages.join(', ') })] : []),
    ...(left.ascendancy ? [t('toGameNoAscendancy')] : [])
  ]
}

const SAID = {
  failed: 'toGameFailed',
  'build-changed': 'toGameBuildChanged'
} as const

/** What goes into the game's file and what has no place there, before anything is written. */
export function ToGameDialog(props: { first?: ToGameSaved }): React.JSX.Element | null {
  const texts = useText()
  const { t } = texts
  const { close } = useDialog()
  const words = useGameWords()
  const isMissing = useMissingGameTexts()
  const look = useToGame((state) => state.look)
  const [answer, setAnswer] = useState<ToGameSaved | null>(props.first ?? null)
  const [busy, setBusy] = useState(false)
  const buttons = useRef<HTMLDivElement>(null)
  // The button that was pressed gives its place to others: the keyboard goes on from there.
  useEffect(() => {
    if (answer) {
      buttons.current?.querySelector('button')?.focus()
    }
  }, [answer])
  if (!look) {
    return <p role="status">{t('toGameReading')}</p>
  }
  const { stages, left, written, hasPlace, isGuessed, mayFollow } = look
  const lost = leftLines(left, texts, (name) => words.name('gems', name))
  const take = async (to: ToGameRequest['to']): Promise<void> => {
    if (busy) {
      return
    }
    setBusy(true)
    const saved = await takeToGame(look, to)
    setAnswer(saved)
    setBusy(false)
  }
  const said =
    answer?.status === 'saved'
      ? answer.isInGame
        ? null
        : t('toGameSaved', { name: answer.fileName })
      : answer?.status === 'asks'
        ? t('toGameAsks', { name: answer.fileName })
        : answer && answer.status !== 'cancelled'
          ? t(SAID[answer.status])
          : null
  return (
    <div className="to-game" aria-busy={busy}>
      {answer?.status === 'saved' || answer?.status === 'asks' ? null : (
        <>
          <section>
            <h3>{t('toGameGoes')}</h3>
            <ul className="to-game-stages">
              {stages.map(({ from, to, points, gems, items }) => (
                <li key={from}>
                  <b>{t('toGameStage', { from, to })}</b>
                  <span>{t('toGameHolds', { points, gems, items })}</span>
                </li>
              ))}
            </ul>
            <p className="muted">
              {t('toGameAsWords')} {isGuessed ? t('toGameGuessed') : null}
            </p>
          </section>
          {lost.length > 0 ? (
            <section>
              <h3>{t('toGameLeft')}</h3>
              <p className="muted">{t('toGameLeftText')}</p>
              <ul className="to-game-left">
                {lost.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {isMissing ? <p className="muted">{t('gameLanguageMissing')}</p> : null}
        </>
      )}
      {answer === null && mayFollow ? <p className="muted">{t('toGameGoesAlong')}</p> : null}
      <div className="to-game-said" role="status">
        {said ? <p>{said}</p> : null}
        {answer?.status === 'saved' && answer.isInGame ? (
          <>
            <h3>{t('toGameTaken')}</h3>
            <p>{t('toGameStepOne')}</p>
            <p>{t('toGameStepTwo', { name: look.name })}</p>
          </>
        ) : null}
      </div>
      <div className="to-game-buttons" ref={buttons}>
        {answer?.status === 'saved' ? (
          <button type="button" className="primary" onClick={close}>
            {t('close')}
          </button>
        ) : answer?.status === 'asks' ? (
          <>
            <button type="button" className="primary" onClick={() => void take('beside')}>
              {t('toGameBeside')}
            </button>
            <button type="button" className="secondary" onClick={() => void take('replace')}>
              {t('toGameReplace')}
            </button>
          </>
        ) : written ? (
          <>
            <button type="button" className="primary" onClick={() => void take('same')}>
              {t(written.isOld ? 'toGameUpdateFile' : 'toGameAgain', { name: written.fileName })}
            </button>
            <button type="button" className="secondary" onClick={() => void take('folder')}>
              {t('toGameOtherFolder')}
            </button>
          </>
        ) : (
          <>
            {hasPlace ? (
              <button type="button" className="primary" onClick={() => void take('game')}>
                {t('toGame')}
              </button>
            ) : null}
            <button
              type="button"
              className={hasPlace ? 'secondary' : 'primary'}
              onClick={() => void take('folder')}
            >
              {t(hasPlace ? 'toGameOtherFolder' : 'toGameFolder')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
