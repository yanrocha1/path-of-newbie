import { useEffect, useMemo, useRef, useState } from 'react'
import { kindsIn, weaponToPlace, type WeaponToPlace } from '../../../../shared/poe2/live'
import { useOwnLevel } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { answeredOnce } from './answered-once'
import { useLive } from './live-store'
import { passToSet, useOwnPieces, wearPieces } from './own-pieces-store'
import { isSureOf, useIsOther, useShownBuild } from './played'

const MOST_KEPT = 40
const placed = answeredOnce('poe2.weapons.placed')
const placedOnes = (): readonly string[] => (placed.read() ?? '').split('\n').filter(Boolean)
const keyOf = ({ piece, to }: WeaponToPlace): string =>
  [piece.name, piece.base, to].join('|').replaceAll('\n', ' ')

/** The weapon that is in the wrong set, or in none, each only once. */
function useToPlace(): WeaponToPlace | null {
  const build = useShownBuild()
  const level = useOwnLevel()
  const isOther = useIsOther()
  // While the app is not sure who plays, the stage may be of another character.
  const isUnsure = useLive(({ state }) => state?.on === true && !isSureOf(state))
  const { worn, displaced, whose } = useOwnPieces(({ pieces }) => pieces)
  return useMemo(
    () =>
      build && !isOther && !isUnsure && whose !== 'unsure'
        ? weaponToPlace(worn, displaced ?? [], kindsIn(build, level))
        : null,
    [build, level, isOther, isUnsure, worn, displaced, whose]
  )
}

/** A second weapon the person already had goes to its set by itself when there is no doubt, with one
 *  press to take it back; with a doubt it is asked, once. */
export function WeaponSetNotice(): React.JSX.Element | null {
  const { t } = useText()
  const found = useToPlace()
  const [answered, setAnswered] = useState(placedOnes)
  const [moved, setMoved] = useState<WeaponToPlace | null>(null)
  const [failed, setFailed] = useState(false)
  const next = found && !answered.includes(keyOf(found)) ? found : null
  const remember = (one: WeaponToPlace): void => {
    const all = [...placedOnes(), keyOf(one)].slice(-MOST_KEPT)
    placed.keep(all.join('\n'))
    setAnswered(all)
  }
  const tried = useRef('')
  useEffect(() => {
    if (!next?.isSure || !next.from || tried.current === keyOf(next)) {
      return
    }
    tried.current = keyOf(next)
    void passToSet(next.piece, next.from, next.to).then((done) => {
      if (done) {
        // What the person takes back is never moved again.
        remember(next)
        setMoved(next)
      }
    })
  }, [next])
  const asked = next && !next.isSure ? next : null
  const about = moved ?? asked
  if (!about) {
    return null
  }
  const { piece, from, to } = about
  const words = { name: piece.name ?? t('copiedUnnamed'), n: to.endsWith('Swap') ? 2 : 1 }
  const put = async (): Promise<void> => {
    const done = from
      ? await passToSet(piece, from, to)
      : await wearPieces([{ slot: to, text: piece.text ?? '' }])
    setFailed(!done)
    if (done) {
      remember(about)
    }
  }
  const takeBack = async (): Promise<void> => {
    const done = from !== null && (await passToSet(piece, to, from))
    setFailed(!done)
    if (done) {
      setMoved(null)
    }
  }
  const title = t(moved ? 'gearSetMoved' : 'gearSetAsk', words)
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {t(moved ? 'gearSetMovedWhy' : 'gearSetAskWhy')}
        </div>
        <div className="campaign-answers">
          {moved ? (
            <>
              <button type="button" className="secondary" onClick={() => setMoved(null)}>
                {t('partsGotIt')}
              </button>
              <button type="button" className="quiet" data-quick onClick={() => void takeBack()}>
                {t('wearUndo')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="primary" data-quick onClick={() => void put()}>
                {t('gearSetPut')}
              </button>
              <button type="button" className="quiet" onClick={() => remember(about)}>
                {t('gearSetNo')}
              </button>
            </>
          )}
          {failed ? <span role="alert">{t('liveFailed')}</span> : null}
        </div>
      </section>
    </div>
  )
}
