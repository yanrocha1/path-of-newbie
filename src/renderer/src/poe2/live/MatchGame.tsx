import { useState } from 'react'
import type { Poe2Attributes } from '../../../../shared/poe2/engine'
import {
  MATCHED_NUMBERS,
  type MatchedNumber
} from '../../../../shared/poe2/leveling/leveling-saved'
import { gameNumbersOf } from '../../../../shared/poe2/leveling/match-game'
import type { LastOwnNumbers, WeaponSet } from '../../../../shared/poe2/live'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { useDialog } from '../shell/dialog'
import { openTab } from '../shell/shell-place'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { bonusesNote, canMatchGame, socketsNote } from './live-words'
import { useOwnMeasuring } from './own-numbers-store'
import { useOwnPieces } from './own-pieces-store'

type NumberId = keyof Poe2Attributes | MatchedNumber
type Written = Readonly<Partial<Record<NumberId, string>>>

/** In the order of the game's own panel. */
const ROWS: readonly (readonly (readonly [NumberId, TextKey])[])[] = [
  [
    ['str', 'strength'],
    ['dex', 'dexterity'],
    ['int', 'intelligence']
  ],
  [
    ['energyShield', 'shield'],
    ['mana', 'mana'],
    ['spirit', 'tipSpirit']
  ],
  [
    ['fire', 'fire'],
    ['cold', 'cold'],
    ['lightning', 'lightning']
  ]
]
const LABELS = Object.fromEntries(ROWS.flat()) as Readonly<Record<NumberId, TextKey>>
const ATTRIBUTES = ['str', 'dex', 'int'] as const
const MOST_DIGITS = 6

/** What the app works out now, to be changed only where the game shows another number. */
function startOf({ stats }: LastOwnNumbers): Written {
  const all = { ...stats.attributes, ...gameNumbersOf(stats) }
  return Object.fromEntries(
    ROWS.flat().flatMap(([id]) => (all[id] === null ? [] : [[id, `${Math.round(all[id])}`]]))
  )
}

const isNumber = (written: string | undefined): boolean => /^-?\d+$/.test(written ?? '')

function MatchForm(props: {
  start: Written
  character: string
  weaponSet: WeaponSet
}): React.JSX.Element {
  const { start, character, weaponSet } = props
  const { t } = useText()
  const { close } = useDialog()
  const [written, setWritten] = useState(start)
  const [state, setState] = useState<'open' | 'waiting' | 'failed' | readonly MatchedNumber[]>(
    'open'
  )
  const ids = Object.keys(start) as readonly NumberId[]
  const isWhole = ids.every((id) => isNumber(written[id]))
  const valueOf = (id: NumberId): number | null => (ids.includes(id) ? Number(written[id]) : null)
  const say = async (): Promise<void> => {
    setState('waiting')
    const [str, dex, int] = ATTRIBUTES.map(valueOf)
    const numbers = Object.fromEntries(
      MATCHED_NUMBERS.map((id) => [id, valueOf(id)] as const)
    ) as Record<MatchedNumber, number | null>
    try {
      const answer = await window.api.poe2Leveling.matchGame(
        {
          ...numbers,
          attributes: str == null || dex == null || int == null ? null : { str, dex, int }
        },
        character,
        weaponSet
      )
      if (answer && answer.unfit.length === 0) {
        close()
        return
      }
      setState(answer ? answer.unfit : 'failed')
    } catch (error) {
      console.error('[poe2] the numbers of the game were not matched', error)
      setState('failed')
    }
  }
  return (
    <form
      className="match-game"
      onSubmit={(event) => {
        event.preventDefault()
        if (isWhole && state !== 'waiting') {
          void say()
        }
      }}
    >
      <p>{t('matchWhere')}</p>
      {ROWS.map((row) => (
        <div key={row[0]![0]}>
          {row
            .filter(([id]) => ids.includes(id))
            .map(([id, label]) => (
              <Field
                key={id}
                label={t(label)}
                inputMode="numeric"
                autoComplete="off"
                maxLength={MOST_DIGITS}
                value={written[id]}
                onChange={({ target }) =>
                  setWritten({ ...written, [id]: target.value.replaceAll(/[^\d-]/g, '') })
                }
              />
            ))}
        </div>
      ))}
      {state === 'failed' ? <p role="alert">{t('attributesFailed')}</p> : null}
      {typeof state === 'object' ? (
        <p role="alert">{t('matchUnfit', { what: state.map((id) => t(LABELS[id])).join(', ') })}</p>
      ) : null}
      <Button kind="main" type="submit" disabled={!isWhole} waiting={state === 'waiting'}>
        {t('matchKeep')}
      </Button>
    </form>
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
      body: <MatchForm start={startOf(known)} character={character} weaponSet={weaponSet} />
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
      {sockets ? (
        <Button kind="word" onClick={() => openTab('tree')}>
          {sockets}
        </Button>
      ) : null}
    </div>
  ) : null
}
