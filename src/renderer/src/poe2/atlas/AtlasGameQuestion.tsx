import type { LiveOption } from '../../../../shared/poe2/live'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { optionWords, wordsOfAll } from '../live/live-words'
import { startEmptyAtlas } from './atlas-store'
import { useGameInAtlas } from './game-in-atlas'
import { keepPlayersApart, shareAtlas } from './share-atlas'

/** As short as still tells them apart: the class, then the level, then all the app knows. */
function shortName(
  text: Pick<Poe2Texts, 't' | 'day'>,
  all: readonly LiveOption[],
  id: string
): string {
  const ways = [
    (one: LiveOption) => optionWords(text, { ...one, level: null, points: null }),
    (one: LiveOption) => optionWords(text, { ...one, points: null })
  ]
  const mine = all.find((one) => one.id === id)
  const way = ways.find(
    (words) => mine && words(mine) && all.filter((one) => words(one) === words(mine)).length === 1
  )
  return mine && way ? way(mine) : (wordsOfAll(text, all).get(id) ?? text.t('liveUnseen'))
}

/** What the game's log says of this Atlas and only the person can settle. `isAside`: beside the map of the
 *  main tree, in the place of its other questions. */
export function AtlasGameQuestion({ isAside }: { isAside?: boolean }): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const question = useGameInAtlas((state) => state.question)
  const characters = useLive(({ state }) => state?.characters)
  if (!question || !characters) {
    return null
  }
  const { is, who, mine } = question
  const character = who.map((id) => shortName(text, characters, id)).join(', ')
  const isOne = is === 'one-atlas'
  const title = isOne ? t('atlasOneTitle') : null
  const why = t(isOne ? 'atlasOneWhy' : 'atlasAgain', { character })
  const [yes, no] = isOne
    ? [
        { label: t('atlasOneYes'), run: () => shareAtlas(who, mine) },
        { label: t('atlasOneNo'), run: () => keepPlayersApart(who, mine) }
      ]
    : [
        { label: t('atlasOwnerNew'), run: startEmptyAtlas },
        { label: t('atlasAgainSame'), run: () => shareAtlas(who, mine) }
      ]
  const buttons = (
    <>
      <button type="button" className="secondary" onClick={yes.run}>
        {yes.label}
      </button>
      <button type="button" className="quiet" onClick={no.run}>
        {no.label}
      </button>
    </>
  )
  return isAside ? (
    <section className="main-asked" aria-label={title ?? why}>
      <p>
        {title ? <b>{title} </b> : null}
        {why}
      </p>
      <div>{buttons}</div>
    </section>
  ) : (
    <section className="atlas-gate" aria-label={title ?? why}>
      {title ? <h2>{title}</h2> : null}
      <p>{why}</p>
      <div className="buttons">{buttons}</div>
    </section>
  )
}
