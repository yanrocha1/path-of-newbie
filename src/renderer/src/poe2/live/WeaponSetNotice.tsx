import { useEffect, useMemo, useRef, useState } from 'react'
import {
  kindsIn,
  weaponsToPlace,
  type SeenPiece,
  type WeaponMove,
  type WeaponsToPlace
} from '../../../../shared/poe2/live'
import { useOwnLevel } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { answeredOnce } from './answered-once'
import { useLive } from './live-store'
import { passToSet, useOwnPieces, wearPieces } from './own-pieces-store'
import { isSureOf, useIsOther, useShownBuild } from './played'

const MOST_KEPT = 40
const placed = answeredOnce('poe2.weapons.placed')
const placedOnes = (): readonly string[] => (placed.read() ?? '').split('\n').filter(Boolean)
const nameOf = ({ piece }: WeaponMove): string =>
  [piece.name, piece.base].join('|').replaceAll('\n', ' ')
const keysOf = ({ moves }: WeaponsToPlace): readonly string[] =>
  moves.map((move) => `${nameOf(move)}|${move.to}`)
const setOf = ({ to }: WeaponMove): 1 | 2 => (to.endsWith('Swap') ? 2 : 1)

/** The weapons that are in the wrong set, or in none, each only once. */
function useToPlace(): WeaponsToPlace | null {
  const build = useShownBuild()
  const level = useOwnLevel()
  const isOther = useIsOther()
  // While the app is not sure who plays, the stage may be of another character.
  const isUnsure = useLive(({ state }) => state?.on === true && !isSureOf(state))
  const { worn, displaced, whose } = useOwnPieces(({ pieces }) => pieces)
  return useMemo(
    () =>
      build && !isOther && !isUnsure && whose !== 'unsure'
        ? weaponsToPlace(worn, displaced ?? [], kindsIn(build, level))
        : null,
    [build, level, isOther, isUnsure, worn, displaced, whose]
  )
}

/** Whether they are still where the app put them, with nothing new in the places they left: an undo or
 *  another weapon copied since then leaves nothing to say, nor to take back. */
const isStillThere = ({ moves }: WeaponsToPlace, worn: readonly SeenPiece[]): boolean =>
  moves.every(({ piece, to }) => worn.some((one) => one.slot === to && one.text === piece.text)) &&
  !worn.some(
    ({ slot }) => moves.some(({ from }) => from === slot) && !moves.some(({ to }) => to === slot)
  )

function useTitle({ moves }: WeaponsToPlace, isMoved: boolean): string {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  const names = (of: readonly WeaponMove[]): string =>
    new Intl.ListFormat(language).format(of.map(({ piece }) => piece.name ?? t('copiedUnnamed')))
  const [first, second] = [1, 2].map((set) => moves.filter((move) => setOf(move) === set))
  if (first!.length > 0 && second!.length > 0) {
    return t('gearSetSwapAsk', { first: names(first!), second: names(second!) })
  }
  const words = { name: names(moves), n: first!.length > 0 ? 1 : 2 }
  return moves.length > 1
    ? t(isMoved ? 'gearSetMovedMany' : 'gearSetAskMany', words)
    : t(isMoved ? 'gearSetMoved' : 'gearSetAsk', words)
}

/** A second weapon the person already had goes to its set by itself when there is no doubt, with one
 *  press to take it back; with a doubt it is asked, once. */
export function WeaponSetNotice(): React.JSX.Element | null {
  const found = useToPlace()
  const worn = useOwnPieces(({ pieces }) => pieces.worn)
  const [answered, setAnswered] = useState(placedOnes)
  const [moved, setMoved] = useState<WeaponsToPlace | null>(null)
  const next = found && !keysOf(found).every((key) => answered.includes(key)) ? found : null
  const remember = (one: WeaponsToPlace): void => {
    const keys = keysOf(one)
    // Of the same weapon only the last answer counts: the build may change its mind again.
    const others = placedOnes().filter(
      (key) => !one.moves.some((move) => key.startsWith(`${nameOf(move)}|`))
    )
    const all = [...others, ...keys].slice(-MOST_KEPT)
    placed.keep(all.join('\n'))
    setAnswered(all)
  }
  const tried = useRef('')
  useEffect(() => {
    const key = next?.isSure ? keysOf(next).join() : ''
    if (!next || !key || tried.current === key) {
      return
    }
    tried.current = key
    void pass(next, false).then((done) => {
      if (done) {
        // What the person takes back is never moved again.
        remember(next)
        setMoved(next)
      }
    })
  }, [next])
  const shown = moved && isStillThere(moved, worn) ? moved : null
  const about = shown ?? (next && !next.isSure ? next : null)
  return about ? (
    <Said
      key={keysOf(about).join()}
      about={about}
      isMoved={shown !== null}
      onDone={() => (shown ? setMoved(null) : remember(about))}
    />
  ) : null
}

const pass = ({ moves }: WeaponsToPlace, isBack: boolean): Promise<boolean> =>
  passToSet(
    moves.flatMap(({ piece, from, to }) =>
      from && piece.text
        ? [{ slot: isBack ? to : from, text: piece.text, to: isBack ? from : to }]
        : []
    )
  )

function Said(props: {
  about: WeaponsToPlace
  isMoved: boolean
  onDone: () => void
}): React.JSX.Element {
  const { about, isMoved, onDone } = props
  const { moves } = about
  const { t } = useText()
  const [failed, setFailed] = useState(false)
  const title = useTitle(about, isMoved)
  const isLost = moves.some(({ from }) => from === null)
  const isSwap = new Set(moves.map(setOf)).size > 1
  const press = async (): Promise<void> => {
    const done = isLost
      ? await wearPieces(moves.map(({ piece, to }) => ({ slot: to, text: piece.text ?? '' })))
      : await pass(about, isMoved)
    setFailed(!done)
    if (done) {
      onDone()
    }
  }
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="overview" size={32} />
        <div>
          <h2>{title}</h2>
          {t(isMoved ? 'gearSetMovedWhy' : isSwap ? 'gearSetSwapWhy' : 'gearSetAskWhy')}
        </div>
        <div className="campaign-answers">
          {isMoved ? (
            <button type="button" className="secondary" onClick={onDone}>
              {t('partsGotIt')}
            </button>
          ) : null}
          <button
            type="button"
            className={isMoved ? 'quiet' : 'primary'}
            data-quick
            onClick={() => void press()}
          >
            {t(isMoved ? 'wearUndo' : isSwap ? 'gearSetSwap' : 'gearSetPut')}
          </button>
          {isMoved ? null : (
            <button type="button" className="quiet" onClick={onDone}>
              {t(isLost ? 'gearSetNo' : 'gearSetKeep')}
            </button>
          )}
          {failed ? <span role="alert">{t('liveFailed')}</span> : null}
        </div>
      </section>
    </div>
  )
}
