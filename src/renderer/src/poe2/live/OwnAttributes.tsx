import { useId, useState } from 'react'
import type { Poe2Attributes } from '../../../../shared/poe2/engine'
import type { WeaponSet } from '../../../../shared/poe2/live'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { useOwnMeasuring } from './own-numbers-store'
import { sayAttributes } from './own-pieces-store'

const NAMES = [
  ['str', 'strength', 'reqStr'],
  ['dex', 'dexterity', 'reqDex'],
  ['int', 'intelligence', 'reqInt']
] as const
const MOST_DIGITS = 4

type Written = Readonly<Record<keyof Poe2Attributes, string>>

function AttributesForm(props: {
  start: Written
  canForget: boolean
  onDone: () => void
}): React.JSX.Element {
  const { t } = useText()
  const [written, setWritten] = useState(props.start)
  const [state, setState] = useState<'open' | 'waiting' | 'failed'>('open')
  const isWhole = NAMES.every(([id]) => written[id] !== '')
  const say = async (said: Poe2Attributes | null): Promise<void> => {
    setState('waiting')
    if (await sayAttributes(said)) {
      props.onDone()
    } else {
      setState('failed')
    }
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (isWhole && state !== 'waiting') {
          void say({
            str: Number(written.str),
            dex: Number(written.dex),
            int: Number(written.int)
          })
        }
      }}
    >
      <p>{t('attributesWhere')}</p>
      {NAMES.map(([id, name]) => (
        <Field
          key={id}
          label={t(name)}
          inputMode="numeric"
          autoComplete="off"
          maxLength={MOST_DIGITS}
          value={written[id]}
          onChange={({ target }) =>
            setWritten({ ...written, [id]: target.value.replaceAll(/\D/g, '') })
          }
        />
      ))}
      <Button kind="plain" type="submit" disabled={!isWhole || state === 'waiting'}>
        {t('attributesKeep')}
      </Button>
      {props.canForget ? (
        <Button kind="word" disabled={state === 'waiting'} onClick={() => void say(null)}>
          {t('attributesForget')}
        </Button>
      ) : null}
      {state === 'failed' ? <p role="alert">{t('attributesFailed')}</p> : null}
    </form>
  )
}

/** The person's three attributes, said as the estimate they are, and where to put the game's own. */
export function OwnAttributes({
  weaponSet
}: {
  readonly weaponSet?: WeaponSet
}): React.JSX.Element | null {
  const { t, n } = useText()
  const [open, setOpen] = useState(false)
  const form = useId()
  const { numbers, last } = useOwnMeasuring(true, weaponSet)
  const known = numbers?.status === 'calculated' ? numbers : last
  if (!known?.attributes) {
    return null
  }
  const { stats, attributes } = known
  const now = (id: keyof Poe2Attributes): number => Math.round(stats.attributes[id] ?? 0)
  const why = attributes.said ? 'attributesSaid' : attributes.free > 0 ? 'attributesEstimate' : null
  // What is worn is always met, so only a gem can ask for more.
  const lacks = NAMES.flatMap(([id, name, asked]) => {
    const by = Math.ceil((stats.attributes[asked] ?? 0) - (stats.attributes[id] ?? 0))
    return by > 0 ? [t('attributesLackOne', { by: n(by), name: t(name) })] : []
  })
  return (
    <section className="bd-further own-attributes">
      <button
        type="button"
        className="numbers-more"
        aria-expanded={open}
        aria-controls={open ? form : undefined}
        onClick={() => setOpen(!open)}
      >
        {t('attributesYours', { str: n(now('str')), dex: n(now('dex')), int: n(now('int')) })}
        {why ? ` (${t(why)})` : ''}
        <Icon name="arrow" size={15} inherit />
      </button>
      {lacks.length > 0 ? <p>{t('attributesLack', { what: lacks.join(', ') })}</p> : null}
      {open ? (
        <div id={form}>
          <AttributesForm
            start={{ str: `${now('str')}`, dex: `${now('dex')}`, int: `${now('int')}` }}
            canForget={attributes.said}
            onDone={() => setOpen(false)}
          />
        </div>
      ) : null}
    </section>
  )
}
