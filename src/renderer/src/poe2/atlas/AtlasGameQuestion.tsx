import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { wordsOfAll } from '../live/live-words'
import { startEmptyAtlas } from './atlas-store'
import { useGameInAtlas } from './game-in-atlas'
import { keepPlayersApart, shareAtlas } from './share-atlas'

/** What the game's log says of this Atlas and only the person can settle. */
export function AtlasGameQuestion(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const question = useGameInAtlas((state) => state.question)
  const characters = useLive(({ state }) => state?.characters)
  if (!question || !characters) {
    return null
  }
  const { is, who, mine } = question
  const words = wordsOfAll(text, characters)
  const character = who.map((id) => words.get(id) ?? t('liveUnseen')).join(', ')
  const isOne = is === 'one-atlas'
  const why = t(isOne ? 'atlasOneWhy' : 'atlasAgain', { character })
  return (
    <section className="atlas-gate" aria-label={isOne ? t('atlasOneTitle') : why}>
      {isOne ? <h2>{t('atlasOneTitle')}</h2> : null}
      <p>{why}</p>
      <div className="buttons">
        {isOne ? (
          <>
            <button type="button" className="secondary" onClick={() => shareAtlas(who, mine)}>
              {t('atlasOneYes')}
            </button>
            <button type="button" className="quiet" onClick={() => keepPlayersApart(who, mine)}>
              {t('atlasOneNo')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="secondary" onClick={startEmptyAtlas}>
              {t('atlasOwnerNew')}
            </button>
            <button type="button" className="quiet" onClick={() => shareAtlas(who, mine)}>
              {t('atlasAgainSame')}
            </button>
          </>
        )}
      </div>
    </section>
  )
}
