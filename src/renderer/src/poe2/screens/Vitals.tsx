import { useId, useState } from 'react'
import { damageOfSame, type DamageOf } from '../build/calculated'
import { sayDamageSkill, useDamageSkill } from '../build/damage-skill'
import { paceOf, sayDamageFact, sayDamageOwner } from '../build/number-facts-words'
import { useCalculatedWith } from '../build/other-weapons'
import { useIsChecked } from '../check-up/check-light'
import { useGameWords } from '../game-tip/use-game-words'
import { useText, type TextKey } from '../i18n/use-text'
import { OwnBonuses } from '../live/MatchGame'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { BuildNumber } from './BuildNumber'
import { numberOf, useNumbersOf, type NumbersFrom, type NumbersOf } from './numbers-of'
import { useFurtherNumbers, type FurtherNumber } from './more-numbers-shown'
import { Resistances } from './Resistances'
import { StatValue } from './screen-parts'

export const DAMAGE_LABEL = {
  player: 'damagePerSecond',
  minions: 'minionsDamagePerSecond',
  oneMinion: 'oneMinionDamagePerSecond'
} as const satisfies Record<DamageOf, TextKey>

const OF_BUILD: NumbersFrom = { whose: 'goal' }

function Unknown({ calculating }: { calculating: boolean | undefined }): React.JSX.Element {
  const { t } = useText()
  return <small className="unknown">{t(calculating ? 'calculating' : 'notInformed')}</small>
}

/** The numbers of whoever the pieces are, in one row; the ones of the build with the person's of
 *  today under them. */
export function Vitals(props: {
  from?: NumbersFrom
  /** The person has pieces of their own to compare with. */
  hasOwn?: boolean
}): React.JSX.Element {
  const { from = OF_BUILD, hasOwn = false } = props
  const numbers = useNumbersOf(from)
  const isGoal = from.whose === 'goal'
  const today = useNumbersOf({
    whose: isGoal && hasOwn ? 'own' : 'goal',
    weaponSet: from.weaponSet
  }).character
  return (
    <section className="bd-numbers" data-goal={(isGoal && hasOwn) || undefined}>
      <NumbersTitle from={from} numbers={numbers} />
      <Numbers from={from} numbers={numbers} today={isGoal && hasOwn ? today : null} />
      {isGoal ? null : <OwnBonuses weaponSet={from.weaponSet} />}
    </section>
  )
}

/** The others the engine knows, when asked for. */
export function FurtherNumbers({
  weaponSet
}: Pick<NumbersFrom, 'weaponSet'>): React.JSX.Element | null {
  const { t } = useText()
  const [open, setOpen] = useState(false)
  const list = useId()
  const further = useFurtherNumbers(weaponSet)
  // A notice that points at one of the hidden ones lights the way to it.
  const isChecked = useIsChecked(further.flatMap(({ target }) => target ?? []))
  return further.length === 0 ? null : (
    <section className="bd-further">
      <button
        type="button"
        className={isChecked && !open ? 'numbers-more checked' : 'numbers-more'}
        aria-expanded={open}
        aria-controls={open ? list : undefined}
        onClick={() => setOpen(!open)}
      >
        {t(open ? 'buildFewerNumbers' : 'buildMoreNumbers')}
        <Icon name="arrow" size={15} inherit />
      </button>
      {open ? (
        <dl id={list}>
          {further.map((number) => (
            <Further key={number.label} {...number} />
          ))}
        </dl>
      ) : null}
    </section>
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

/** Only what puts the numbers in doubt: whose they are is said by the pieces under them. */
function NumbersTitle(props: { from: NumbersFrom; numbers: NumbersOf }): React.JSX.Element | null {
  const { t } = useText()
  const { from, numbers } = props
  const { whose, weaponSet } = from
  const { character, note, isCounted } = numbers
  const isExample = usePoe2Preferences((state) => state.character !== 'build')
  const { stats, last } = useCalculatedWith(weaponSet)
  const worked = (stats ?? last?.stats)?.phase.level
  const hasAny = character?.stats.life !== undefined
  const estimatedFor = whose === 'goal' && character?.withoutItems && hasAny && worked
  const isUpdating = character?.calculating === true && hasAny
  if (isExample || !(estimatedFor || character?.weaponsInstead || note || isUpdating)) {
    return null
  }
  const isPlain = isCounted && !character?.weaponsInstead && !isUpdating
  return (
    <p className={isPlain ? 'numbers-title po-said' : 'numbers-title'} data-whose={whose}>
      {estimatedFor ? <b>{t('plannerEstimate', { n: estimatedFor })}</b> : null}
      {character?.weaponsInstead ? (
        <strong>{t('numbersWithSet', { set: character.weaponsInstead })}</strong>
      ) : null}
      {note ? <span className={isCounted ? 'po-said' : undefined}>{note}</span> : null}
      {note && whose === 'goal' ? <TryAgain weaponSet={weaponSet} /> : null}
      {isUpdating ? (
        <small role="status" className="updating">
          {t(whose === 'own' ? 'numbersLast' : 'numbersUpdating')}
        </small>
      ) : null}
    </p>
  )
}

function Numbers(props: {
  from: NumbersFrom
  numbers: NumbersOf
  today: NumbersOf['character']
}): React.JSX.Element | null {
  const { from, numbers, today } = props
  const texts = useText()
  const { t, n } = texts
  const words = useGameWords()
  const { character } = numbers
  const facts = character?.facts
  const isSpecial = facts?.estimate != null || facts?.unknownDamage?.why === 'stored'
  // Beside an explosion the name says which of the two damages it is.
  const isWhole = isSpecial || facts?.beside != null
  const more = character?.more
  const skill = useDamageSkill(character?.damageSkill)
  const ofBuild = from.whose === 'goal'
  const of = numberOf(from)
  const { isFailed } = useCalculatedWith(from.weaponSet)
  if (!ofBuild && !character) {
    return null
  }
  if (ofBuild && isFailed && !more && character?.stats.life === undefined) {
    return <NotCalculated weaponSet={from.weaponSet} />
  }
  const now = (value: number | null | undefined): React.ReactNode =>
    value == null ? undefined : <small>{t('buildToday', { n: n(value) })}</small>
  const stat = (id: 'life' | 'shield', label: string): React.JSX.Element => (
    <BuildNumber
      ofBuild={ofBuild}
      target={`stat:${id}`}
      icon={id}
      label={label}
      value={character?.stats[id]}
      of={of}
      note={now(today?.stats[id])}
    >
      <StatValue stat={id} of={character} />
    </BuildNumber>
  )
  const isTotal = skill === t('numbersTotal')
  const same = today && damageOfSame(character?.damageSkill ?? facts?.unknownDamage?.skill, today)
  const other = sayDamageSkill(same?.other, texts, words)
  const spiritNow = today?.more?.spirit
  return (
    <dl>
      <BuildNumber
        ofBuild={ofBuild}
        target="stat:damage"
        icon="damage"
        label={t(DAMAGE_LABEL[character?.damageOf ?? 'player'])}
        value={character?.stats.damage}
        of={`${of} ${character?.damageOf} ${character?.damageSkill} ${paceOf(facts?.estimate)}`}
        hint={(facts && sayDamageFact(facts, texts, words)) ?? undefined}
        note={
          <>
            {other && same ? (
              <small data-whole>
                {t('buildToday', {
                  n: `${n(same.damage)} (${today.facts ? sayDamageOwner(other, today.facts, texts) : other})`
                })}
              </small>
            ) : (
              now(same?.damage)
            )}
            {skill ? (
              <em
                className={isTotal || (today && !isWhole) ? 'po-said' : undefined}
                data-whole={isWhole || undefined}
                title={isWhole ? undefined : skill}
              >
                {facts ? sayDamageOwner(skill, facts, texts) : skill}
              </em>
            ) : facts?.unknownDamage ? (
              <em>{words.name('gems', facts.unknownDamage.skill)}</em>
            ) : null}
          </>
        }
      >
        <StatValue stat="damage" of={character} />
      </BuildNumber>
      {stat('life', t('life'))}
      {stat('shield', t('shieldShort'))}
      <BuildNumber
        ofBuild={ofBuild}
        target="mana"
        icon="mana"
        label={t('mana')}
        value={more?.mana}
        of={of}
        note={now(today?.more?.mana)}
      >
        {more?.mana == null ? <Unknown calculating={character?.calculating} /> : n(more.mana)}
      </BuildNumber>
      {/* More Spirit asked for is no gain, so its change is not told. */}
      <BuildNumber
        ofBuild={ofBuild}
        target="spirit"
        icon="spirit"
        label={t('tipSpirit')}
        note={spiritNow ? now(spiritNow.all - spiritNow.free) : undefined}
      >
        {more?.spirit ? (
          <>
            {n(more.spirit.all - more.spirit.free)}
            <small>/{n(more.spirit.all)}</small>
          </>
        ) : (
          <Unknown calculating={character?.calculating} />
        )}
      </BuildNumber>
      {character ? <Resistances from={from} character={character} today={today} /> : null}
    </dl>
  )
}
