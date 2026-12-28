import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import type { DamageOf } from '../build/calculated'
import { useDamageSkill } from '../build/damage-skill'
import { useCalculatedWith } from '../build/other-weapons'
import { useCheckedClass, useIsChecked, type CheckTarget } from '../check-up/check-light'
import { HighlightMark } from '../highlight/HighlightMark'
import { useHighlightNumber } from '../highlight/highlight-store'
import { useText, type TextKey } from '../i18n/use-text'
import { NumberChange } from '../motion/NumberChange'
import type { Gesture } from '../motion/symbol-gestures'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { LivingIcon } from '../shell/LivingIcon'
import { numberOf, useNumbersOf, type NumbersFrom, type NumbersOf } from './numbers-of'
import { useFurtherNumbers, type FurtherNumber } from './more-numbers-shown'
import { StatValue } from './screen-parts'
import '../styles/poe2-vitals.css'

const DAMAGE_LABEL = {
  player: 'damagePerSecond',
  minions: 'minionsDamagePerSecond',
  oneMinion: 'oneMinionDamagePerSecond'
} as const satisfies Record<DamageOf, TextKey>

const OF_BUILD: NumbersFrom = { whose: 'goal' }

const toned = (tone: string): CSSProperties => ({ '--tone': tone }) as CSSProperties

function Unknown({ calculating }: { calculating: boolean | undefined }): React.JSX.Element {
  const { t } = useText()
  return <small className="unknown">{t(calculating ? 'calculating' : 'notInformed')}</small>
}

function Orb(props: {
  icon: Exclude<Gesture, 'heat' | 'unique'>
  label: string
  tone: string
  target: CheckTarget
  /** The bare number, to tell how much it changes. Of the Spirit more is no gain, so it has none. */
  value?: number | null | undefined
  /** What it counts and whose it is, when that can change. */
  of?: string
  number?: number | null
  /** Of what the number is, small under it. */
  under?: string | null
  /** False for the person's: what the check-up lights is the build's. */
  ofBuild?: boolean
  children: ReactNode
}): React.JSX.Element {
  const { n } = useText()
  const number = props.number ?? null
  const lit = useCheckedClass(props.target)
  const checked = props.ofBuild === false ? '' : lit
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
      {props.under ? (
        <em title={props.under}>
          <span>{props.under}</span>
        </em>
      ) : null}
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
export function Vitals({ from = OF_BUILD }: { from?: NumbersFrom }): React.JSX.Element {
  const { whose, weaponSet } = from
  const { t } = useText()
  const [open, setOpen] = useState(false)
  const list = useId()
  const numbers = useNumbersOf(from)
  const ofBuild = useFurtherNumbers(weaponSet)
  const further = whose === 'goal' ? ofBuild : []
  // A notice that points at one of the hidden ones lights the way to it.
  const isChecked = useIsChecked(further.flatMap(({ target }) => target ?? []))
  return (
    <>
      <NumbersTitle from={from} numbers={numbers} />
      <div className="vitals">
        <Orbs from={from} numbers={numbers} />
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

function TryAgain({ weaponSet }: Pick<NumbersFrom, 'weaponSet'>): React.JSX.Element {
  const { t } = useText()
  const { again } = useCalculatedWith(weaponSet)
  return (
    <button type="button" className="action" onClick={again}>
      {t('winTryAgain')}
    </button>
  )
}

/** In place of the numbers, which would each only say that they are not known. */
function NotCalculated({ weaponSet }: Pick<NumbersFrom, 'weaponSet'>): React.JSX.Element {
  const { t } = useText()
  const { isShortOfMemory: isShort } = useCalculatedWith(weaponSet)
  return (
    <div className="not-calculated">
      <p role="status">{t(isShort ? 'swapLowMemory' : 'numbersFailed')}</p>
      <TryAgain weaponSet={weaponSet} />
    </div>
  )
}

/** Whose the numbers under it are, and whether newer ones are on their way. */
function NumbersTitle(props: { from: NumbersFrom; numbers: NumbersOf }): React.JSX.Element | null {
  const { t } = useText()
  const { from, numbers } = props
  const { whose, weaponSet } = from
  const { character, note } = numbers
  const isExample = usePoe2Preferences((state) => state.character !== 'build')
  const { stats, last } = useCalculatedWith(weaponSet)
  const worked = (stats ?? last?.stats)?.phase.level
  if (isExample) {
    return null
  }
  const hasAny = character?.stats.life !== undefined
  const estimatedFor = whose === 'goal' && character?.withoutItems && hasAny && worked
  return (
    <p className="numbers-title" data-whose={whose}>
      <b>
        {estimatedFor
          ? t('plannerEstimate', { n: estimatedFor })
          : t(whose === 'own' ? 'gearNumbersYours' : 'gearNumbersBuild')}
      </b>
      {character?.weaponsInstead ? (
        <strong>{t('numbersWithSet', { set: character.weaponsInstead })}</strong>
      ) : null}
      {note ? <span>{note}</span> : null}
      {note && whose === 'goal' ? <TryAgain weaponSet={weaponSet} /> : null}
      {character?.calculating && hasAny ? (
        <small role="status" className="updating">
          {t(whose === 'own' ? 'numbersLast' : 'numbersUpdating')}
        </small>
      ) : null}
    </p>
  )
}

/** Life, shield, mana, Spirit and damage. The circles are icons: they do not show a charge. */
function Orbs(props: { from: NumbersFrom; numbers: NumbersOf }): React.JSX.Element | null {
  const { from, numbers } = props
  const { t, n } = useText()
  const { character } = numbers
  const more = character?.more
  const skill = useDamageSkill(character?.damageSkill)
  // The conversation speaks of the build.
  const isGoal = from.whose === 'goal'
  const of = numberOf(from)
  const life = useHighlightNumber('stat:life')
  const shield = useHighlightNumber('stat:shield')
  const damage = useHighlightNumber('stat:damage')
  const { isFailed } = useCalculatedWith(from.weaponSet)
  if (!isGoal && !character) {
    return null
  }
  if (isGoal && isFailed && !more && character?.stats.life === undefined) {
    return <NotCalculated weaponSet={from.weaponSet} />
  }
  return (
    <div className="orbs">
      <Orb
        ofBuild={isGoal}
        target="stat:life"
        icon="life"
        label={t('life')}
        tone="#ff8681"
        value={character?.stats.life}
        of={of}
        number={isGoal ? life : null}
      >
        <StatValue stat="life" of={character} />
      </Orb>
      <Orb
        ofBuild={isGoal}
        target="stat:shield"
        icon="shield"
        label={t('shieldShort')}
        tone="#9cd6ff"
        value={character?.stats.shield}
        of={of}
        number={isGoal ? shield : null}
      >
        <StatValue stat="shield" of={character} />
      </Orb>
      <Orb
        ofBuild={isGoal}
        target="mana"
        icon="mana"
        label={t('mana')}
        tone="#abbbff"
        value={more?.mana}
        of={of}
      >
        {more?.mana == null ? <Unknown calculating={character?.calculating} /> : n(more.mana)}
      </Orb>
      <Orb ofBuild={isGoal} target="spirit" icon="spirit" label={t('spiritAsked')} tone="#96e7bf">
        {more?.spirit ? (
          `${n(more.spirit.all - more.spirit.free)} / ${n(more.spirit.all)}`
        ) : (
          <Unknown calculating={character?.calculating} />
        )}
      </Orb>
      <Orb
        ofBuild={isGoal}
        target="stat:damage"
        icon="damage"
        label={t(DAMAGE_LABEL[character?.damageOf ?? 'player'])}
        tone="#ffc182"
        value={character?.stats.damage}
        of={`${of} ${character?.damageOf} ${character?.damageSkill}`}
        under={skill}
        number={isGoal ? damage : null}
      >
        <StatValue stat="damage" of={character} />
      </Orb>
    </div>
  )
}
