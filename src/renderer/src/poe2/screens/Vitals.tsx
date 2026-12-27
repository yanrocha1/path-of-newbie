import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { calculate, useCalculated, type DamageOf } from '../build/calculated'
import { useBuild } from '../build/current-build'
import type { ResistanceId } from '../build/more-numbers'
import { useShownCharacter } from '../build/shown-character'
import { useCheckedClass, useIsChecked, type CheckTarget } from '../check-up/check-light'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText, type TextKey } from '../i18n/use-text'
import { NumberChange } from '../motion/NumberChange'
import type { Gesture } from '../motion/symbol-gestures'
import { useLive } from '../playing/live-character'
import { Icon } from '../shell/Icon'
import { LivingIcon } from '../shell/LivingIcon'
import { useFurtherNumbers, type FurtherNumber } from './more-numbers-shown'
import { StatValue } from './screen-parts'
import '../styles/poe2-vitals.css'

const DAMAGE_LABEL = {
  player: 'damagePerSecond',
  minions: 'minionsDamagePerSecond',
  oneMinion: 'oneMinionDamagePerSecond'
} as const satisfies Record<DamageOf, TextKey>

const toned = (tone: string): CSSProperties => ({ '--tone': tone }) as CSSProperties

function Unknown(): React.JSX.Element {
  const { t } = useText()
  const calculating = useShownCharacter()?.calculating
  return <small className="unknown">{t(calculating ? 'calculating' : 'notInformed')}</small>
}

function Orb(props: {
  icon: Exclude<Gesture, 'heat' | 'unique'>
  label: string
  tone: string
  target: CheckTarget
  /** The bare number, to tell how much it changes. Of the Spirit more is no gain, so it has none. */
  value?: number | null | undefined
  /** What it counts, when that can change. */
  of?: string
  number?: number | null
  children: ReactNode
}): React.JSX.Element {
  const { n } = useText()
  const number = props.number ?? null
  const checked = useCheckedClass(props.target)
  return (
    <div
      className={`orb ${number === null ? checked : 'lit'}`.trim()}
      data-gesture={props.icon}
      style={toned(props.tone)}
    >
      <span>
        <LivingIcon name={props.icon} size={24} />
        <NumberChange value={props.value} of={props.of} n={n} />
      </span>
      <small>{props.label}</small>
      <b>{props.children}</b>
      <HighlightMark number={number} />
    </div>
  )
}

function Further({ label, value, target }: FurtherNumber): React.JSX.Element {
  const isChecked = useIsChecked(target ? [target] : [])
  return (
    <div className={isChecked ? 'checked' : undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

/** The five numbers that matter at a glance, and the others the engine knows when asked for. */
export function Vitals(): React.JSX.Element {
  const { t } = useText()
  const [open, setOpen] = useState(false)
  const list = useId()
  const further = useFurtherNumbers()
  // A notice that points at one of the hidden ones lights the way to it.
  const isChecked = useIsChecked(further.flatMap(({ target }) => target ?? []))
  return (
    <>
      <div className="vitals">
        <Orbs />
        {further.length > 0 ? (
          <button
            type="button"
            className={isChecked && !open ? 'numbers-more checked' : 'numbers-more'}
            aria-expanded={open}
            aria-controls={open ? list : undefined}
            onClick={() => setOpen(!open)}
          >
            {t(open ? 'seeLess' : 'seeMore')}
            <Icon name="arrow" size={15} inherit />
          </button>
        ) : null}
      </div>
      {open && further.length > 0 ? (
        <dl className="more-numbers" id={list}>
          {further.map((number) => (
            <Further key={number.label} {...number} />
          ))}
        </dl>
      ) : null}
    </>
  )
}

/** In place of the numbers, which would each only say that they are not known. */
function NotCalculated(): React.JSX.Element {
  const { t } = useText()
  const isShort = useCalculated((state) => state.isShortOfMemory)
  const again = (): void => {
    const { build, selection, told } = useBuild.getState()
    if (build && selection && told) {
      void calculate(told.key, build, selection)
    }
  }
  return (
    <div className="not-calculated">
      <p role="status">{t(isShort ? 'swapLowMemory' : 'numbersFailed')}</p>
      <button type="button" className="action" onClick={again}>
        {t('winTryAgain')}
      </button>
    </div>
  )
}

/** Life, shield, mana, Spirit and damage. The circles are icons: they do not show a charge. */
function Orbs(): React.JSX.Element {
  const { t, n } = useText()
  const character = useShownCharacter()
  const more = character?.more
  const life = useHighlightNumber('stat:life')
  const shield = useHighlightNumber('stat:shield')
  const damage = useHighlightNumber('stat:damage')
  const worked = useCalculated((state) => state.stats?.phase.level)
  const isFollowing = useLive(({ game }) => (game?.level ?? game?.taken ?? null) !== null)
  const isFailed = useCalculated((state) => state.isFailed)
  const estimatedFor = character?.withoutItems && character.stats.life !== undefined && worked
  if (isFailed && !more && character?.stats.life === undefined) {
    return <NotCalculated />
  }
  return (
    <div className="orbs">
      <Orb
        target="stat:life"
        icon="life"
        label={t('life')}
        tone="#ff8681"
        value={character?.stats.life}
        number={life}
      >
        <StatValue stat="life" />
      </Orb>
      <Orb
        target="stat:shield"
        icon="shield"
        label={t('shieldShort')}
        tone="#9cd6ff"
        value={character?.stats.shield}
        number={shield}
      >
        <StatValue stat="shield" />
      </Orb>
      <Orb target="mana" icon="mana" label={t('mana')} tone="#abbbff" value={more?.mana}>
        {more?.mana == null ? <Unknown /> : n(more.mana)}
      </Orb>
      <Orb target="spirit" icon="spirit" label={t('spiritAsked')} tone="#96e7bf">
        {more?.spirit ? (
          `${n(more.spirit.all - more.spirit.free)} / ${n(more.spirit.all)}`
        ) : (
          <Unknown />
        )}
      </Orb>
      <Orb
        target="stat:damage"
        icon="damage"
        label={t(DAMAGE_LABEL[character?.damageOf ?? 'player'])}
        tone="#ffc182"
        value={character?.stats.damage}
        of={character?.damageOf}
        number={damage}
      >
        <StatValue stat="damage" />
      </Orb>
      {estimatedFor ? (
        <p className="estimate">{t('plannerEstimate', { n: estimatedFor })}</p>
      ) : isFollowing && character && !character.example ? (
        <p className="estimate">{t('playNumbersTarget')}</p>
      ) : null}
    </div>
  )
}

const RESISTANCES = [
  ['fire', '#ff945e'],
  ['cold', '#84dfeb'],
  ['lightning', '#f6d77b'],
  ['chaos', '#d7a2ff']
] as const satisfies readonly (readonly [ResistanceId, string])[]

type ResistanceState = 'below-zero' | 'short' | 'full' | 'unknown'

/** Chaos has no level everyone wants, so only below zero does it count as short. */
function stateOf(id: ResistanceId, value: number | undefined, max: number | null): ResistanceState {
  if (value === undefined) {
    return 'unknown'
  }
  if (value < 0) {
    return 'below-zero'
  }
  return id !== 'chaos' && max !== null && value < max ? 'short' : 'full'
}

function Resistance(props: { id: ResistanceId; tone: string }): React.JSX.Element {
  const { t, n } = useText()
  const { id } = props
  const character = useShownCharacter()
  const number = useHighlightNumber(`stat:${id}`)
  const checked = useCheckedClass(`stat:${id}`)
  const value = character?.stats[id]
  const { max, over } = character?.more?.limits[id] ?? { max: null, over: 0 }
  const state = stateOf(id, value, max)
  const said =
    value === undefined || max === null
      ? null
      : over > 0
        ? t('overLimit', { n: over })
        : value < max && state !== 'full'
          ? t('resistanceShort', { n: max - value })
          : value < max
            ? t('resistanceOf', { n: max })
            : t('atLimit')
  return (
    <div
      className={`resistance ${number === null ? checked : 'lit'}`.trim()}
      data-state={state}
      data-gesture={state === 'short' || state === 'below-zero' ? 'heat' : undefined}
      style={toned(props.tone)}
    >
      <span>
        <LivingIcon name={id} size={20} />
        <NumberChange value={value} n={n} />
      </span>
      <small>{t(id)}</small>
      <b>
        <StatValue stat={id} />
      </b>
      {said ? <em>{said}</em> : null}
      <HighlightMark number={number} />
    </div>
  )
}

/** In one line under the pieces. */
export function Resistances(): React.JSX.Element | null {
  const { t } = useText()
  // What the file does not say is told beside the pieces.
  if (useShownCharacter()?.withoutItems) {
    return null
  }
  return (
    <section className="resistances" aria-label={t('resistances')}>
      {RESISTANCES.map(([id, tone]) => (
        <Resistance key={id} id={id} tone={tone} />
      ))}
    </section>
  )
}
