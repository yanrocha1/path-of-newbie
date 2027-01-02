import { useEffect, useRef, useState } from 'react'
import type { MatchedNumber } from '../../../../shared/poe2/leveling/leveling-saved'
import {
  ATTRIBUTE_NUMBERS,
  SAID_NUMBERS,
  shownGame,
  type MatchQuestion,
  type SaidGame,
  type SaidNumber
} from '../../../../shared/poe2/leveling/match-game'
import type { WeaponSet } from '../../../../shared/poe2/live'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useCopyOff } from '../copied-item/copied-item-store'
import { useDialog } from '../shell/dialog'
import { openTab } from '../shell/shell-place'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { bonusesNote, canMatchGame, socketsNote } from './live-words'
import { sayBonuses } from './match-words'
import { useOwnMeasuring } from './own-numbers-store'
import { useOwnPieces } from './own-pieces-store'
import { turnCopyOn } from './play-beside'
import { typedNumber } from './typed-number'

type Written = Readonly<Record<SaidNumber, string>>

/** In the order of the game's own panel. */
const ROWS: readonly (readonly (readonly [SaidNumber, TextKey])[])[] = [
  [
    ['str', 'strength'],
    ['dex', 'dexterity'],
    ['int', 'intelligence']
  ],
  [
    ['energyShield', 'shieldShort'],
    ['mana', 'mana'],
    ['spirit', 'tipSpirit']
  ],
  [
    ['fire', 'fire'],
    ['cold', 'cold'],
    ['lightning', 'lightning']
  ]
]
const LABELS = Object.fromEntries(ROWS.flat()) as Readonly<Record<SaidNumber, TextKey>>
const HAS_CAP: readonly SaidNumber[] = ['fire', 'cold', 'lightning']
const LONGEST = 20

const eachNumber = <T,>(of: (id: SaidNumber) => T): Record<SaidNumber, T> =>
  Object.fromEntries(SAID_NUMBERS.map((id) => [id, of(id)])) as Record<SaidNumber, T>
/** What the app works out now, to be changed only where the game shows another number. */
const writtenOf = (start: SaidGame): Written => eachNumber((id) => `${start[id] ?? ''}`)

type State =
  | { readonly is: 'open' | 'waiting' | 'failed' | 'moved' }
  | { readonly is: 'ask'; readonly question: MatchQuestion }
  | {
      readonly is: 'left'
      readonly unfit: readonly SaidNumber[]
      readonly capped: readonly MatchedNumber[]
    }

function MatchForm(props: {
  start: SaidGame
  character: string
  weaponSet: WeaponSet
  isOnlyRest: boolean
}): React.JSX.Element {
  const { character, weaponSet, isOnlyRest } = props
  const texts = useText()
  const { t } = texts
  const { close } = useDialog()
  const [start, setStart] = useState(props.start)
  const [written, setWritten] = useState(() => writtenOf(start))
  const [picks, setPicks] = useState<readonly string[]>([])
  const [state, setState] = useState<State>({ is: 'open' })
  const first = useRef<HTMLInputElement>(null)
  // The box opens on its button to close: what the person came for is the first number.
  useEffect(() => {
    first.current?.focus()
    first.current?.select()
  }, [])

  const isShown = (id: SaidNumber): boolean => start[id] !== null
  const typed = eachNumber((id) => typedNumber(written[id], HAS_CAP.includes(id)))
  const shown = SAID_NUMBERS.filter(isShown)
  // The three are kept together, so another one is no use while one of them is not known.
  const attributes = ATTRIBUTE_NUMBERS.filter(isShown).map((id) => [id, typed[id]] as const)
  const isPartial =
    attributes.some(([, one]) => one.is === 'empty') &&
    attributes.some(([id, one]) => one.is === 'number' && one.value !== start[id])
  const isWrong = isPartial || shown.some((id) => typed[id].is === 'wrong')
  const isBlank = shown.every((id) => typed[id].is === 'empty')
  const hasEmpty = shown.some((id) => typed[id].is === 'empty')
  /** The app has other numbers by now: those the person did not touch go along. */
  const goAlong = (now: SaidGame): void => {
    const [before, after] = [writtenOf(start), writtenOf(now)]
    setWritten(eachNumber((id) => (written[id] === before[id] ? after[id] : written[id])))
    setStart(now)
  }
  const say = async (answers: readonly string[]): Promise<void> => {
    setState({ is: 'waiting' })
    const said = eachNumber((id) => {
      const one = typed[id]
      return isShown(id) && one.is === 'number' ? one.value : null
    })
    try {
      const request = { said, from: start, picks: answers }
      const answer = await window.api.poe2Leveling.matchGame(request, character, weaponSet)
      if (!answer) {
        setState({ is: 'failed' })
      } else if (answer.is === 'ask') {
        setPicks(answers)
        setState(answer)
      } else if (answer.is === 'moved') {
        goAlong(answer.now)
        setPicks([])
        setState({ is: 'moved' })
      } else if (answer.unfit.length + answer.capped.length === 0) {
        close()
      } else {
        goAlong(answer.now)
        setPicks([])
        setState({ is: 'left', unfit: answer.unfit, capped: answer.capped })
      }
    } catch (error) {
      console.error('[poe2] the numbers of the game were not matched', error)
      setState({ is: 'failed' })
    }
  }
  const namesOf = (ids: readonly SaidNumber[]): string => ids.map((id) => t(LABELS[id])).join(', ')
  const canSay = !isWrong && !isBlank && state.is !== 'waiting' && state.is !== 'ask'
  return (
    <form
      className="match-game"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSay) {
          void say([])
        }
      }}
    >
      <p>{t('matchWhere')}</p>
      {ROWS.map((row) => (
        <div key={row[0]![0]}>
          {row
            .filter(([id]) => isShown(id))
            .map(([id, label]) => {
              const one = typed[id]
              return (
                <Field
                  key={id}
                  ref={id === shown[0] ? first : undefined}
                  label={t(label)}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={LONGEST}
                  value={written[id]}
                  readOnly={state.is === 'waiting'}
                  problem={one.is === 'wrong' ? t(one.why) : undefined}
                  onChange={({ target }) => {
                    setWritten({ ...written, [id]: target.value })
                    setState({ is: 'open' })
                  }}
                />
              )
            })}
        </div>
      ))}
      {isPartial ? (
        <p role="alert">{t('matchAllThree')}</p>
      ) : isBlank ? (
        <p>{t('matchWriteOne')}</p>
      ) : hasEmpty ? (
        <p>{t('matchEmpty')}</p>
      ) : null}
      {state.is === 'failed' ? <p role="alert">{t('attributesFailed')}</p> : null}
      {state.is === 'moved' ? <p role="alert">{t('matchMoved')}</p> : null}
      {state.is === 'left' ? (
        <div className="match-left" role="alert">
          {state.capped.length > 0 ? (
            <p>{t('matchCapped', { what: namesOf(state.capped) })}</p>
          ) : null}
          {state.unfit.length > 0 ? <p>{t('matchUnfit', { what: namesOf(state.unfit) })}</p> : null}
        </div>
      ) : null}
      {state.is === 'ask' ? (
        <div className="match-ask" role="group" aria-label={t(ASKS[state.question.why])}>
          <p role="alert">{t(ASKS[state.question.why])}</p>
          {state.question.options.map(({ key, bonuses }) => (
            <Button key={key} onClick={() => void say([...picks, key])}>
              {sayBonuses(texts, bonuses, state.question.why)}
            </Button>
          ))}
        </div>
      ) : (
        <Button
          kind="main"
          type="submit"
          disabled={isWrong || isBlank}
          waiting={state.is === 'waiting'}
        >
          {t('matchKeep')}
        </Button>
      )}
      {isOnlyRest ? <TookRest character={character} onKept={close} /> : null}
    </form>
  )
}
const ASKS = { marked: 'matchMarked', missed: 'matchMissed', which: 'matchWhich' } as const

/** They say it once, and the bonuses of after the campaign are not asked about again. */
function TookRest(props: { character: string; onKept?: () => void }): React.JSX.Element {
  const { t } = useText()
  const [state, setState] = useState<'open' | 'waiting' | 'failed'>('open')
  const say = async (): Promise<void> => {
    setState('waiting')
    const isKept = await window.api.poe2Leveling
      .tookRest(props.character)
      .catch((error: unknown) => {
        console.error('[poe2] what they took after the campaign was not kept', error)
        return false
      })
    setState(isKept ? 'open' : 'failed')
    if (isKept) {
      props.onKept?.()
    }
  }
  return (
    <>
      <Button kind="word" waiting={state === 'waiting'} onClick={() => void say()}>
        {t('matchTookRest')}
      </Button>
      {state === 'failed' ? <span role="alert">{t('attributesFailed')}</span> : null}
    </>
  )
}

/** Opens the numbers of the game beside those of the app; null while there are none to compare. */
export function useMatchGame(weaponSet: WeaponSet = 1): (() => void) | null {
  const { t } = useText()
  const { open } = useDialog()
  const character = useOwnPieces(({ pieces }) => pieces.character)
  const { numbers, last } = useOwnMeasuring(true, weaponSet)
  const known = numbers?.status === 'calculated' ? numbers : last
  if (!known || character === null || !canMatchGame(known)) {
    return null
  }
  return () =>
    open({
      title: t('matchGame'),
      body: (
        <MatchForm
          start={shownGame(known.stats)}
          character={character}
          weaponSet={weaponSet}
          isOnlyRest={known.restUnknown === true}
        />
      )
    })
}

/** What of the numbers nobody confirmed, in sight, and where to make them those of the game. */
export function OwnBonuses({
  weaponSet
}: {
  readonly weaponSet?: WeaponSet
}): React.JSX.Element | null {
  const { t } = useText()
  const match = useMatchGame(weaponSet)
  const isCopyOff = useCopyOff()
  const character = useOwnPieces(({ pieces }) => pieces.character)
  const { numbers, last } = useOwnMeasuring(true, weaponSet)
  const known = numbers?.status === 'calculated' ? numbers : last
  if (!known) {
    return null
  }
  const note = bonusesNote({ t }, known)
  const sockets = socketsNote({ t }, known)
  return note || match || sockets ? (
    <div className="own-bonuses">
      {note ? <span>{note}</span> : null}
      {match ? (
        <Button kind="word" onClick={match}>
          {t('matchGame')}
        </Button>
      ) : null}
      {known.restUnknown && character !== null ? <TookRest character={character} /> : null}
      {sockets ? (
        <Button kind="word" onClick={() => openTab('tree')}>
          {sockets}
        </Button>
      ) : null}
      {!sockets ? null : isCopyOff ? (
        <Button kind="word" onClick={turnCopyOn}>
          {t('liveJewelGestureOff')}
        </Button>
      ) : (
        <span>{t('liveJewelGesture')}</span>
      )}
    </div>
  ) : null
}
