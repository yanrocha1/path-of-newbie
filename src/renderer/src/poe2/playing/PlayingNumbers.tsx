import type { PlayingNumber } from '../../../../shared/poe2/windows/playing'
import type { TextKey } from '../i18n/texts'
import { NumberChange } from '../motion/NumberChange'
import type { Gesture } from '../motion/symbol-gestures'
import { LivingIcon } from '../shell/LivingIcon'
import { Button } from '../system/Button'
import type { PlayingPart } from './playing-part'

const LABELS = {
  life: 'life',
  shield: 'shieldShort',
  mana: 'mana',
  spirit: 'spiritAsked',
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  chaos: 'chaos',
  damage: 'damagePerSecond'
} as const satisfies Record<PlayingNumber['id'], TextKey>
const DAMAGE_OF = {
  minions: 'minionsDamagePerSecond',
  oneMinion: 'oneMinionDamagePerSecond'
} as const satisfies Record<NonNullable<PlayingNumber['whose']>, TextKey>
const labelOf = ({ id, whose }: PlayingNumber): TextKey => (whose ? DAMAGE_OF[whose] : LABELS[id])
const RESISTANCES: readonly PlayingNumber['id'][] = ['fire', 'cold', 'lightning', 'chaos']

/** A resistance only comes alive when it falls short. */
function gestureOf({ id, value, short }: PlayingNumber): Gesture | undefined {
  if (value === null) {
    return undefined
  }
  return id === 'life' || id === 'shield' || id === 'mana' || id === 'spirit' || id === 'damage'
    ? id
    : short
      ? 'heat'
      : undefined
}

/** Tells the panel how tall they are: what is right over them on the map follows. */
function tellHeight(numbers: HTMLElement | null): (() => void) | undefined {
  const panel = numbers?.parentElement
  if (!numbers || !panel) {
    return undefined
  }
  const tell = (): void => panel.style.setProperty('--numbers', `${numbers.offsetHeight}px`)
  tell()
  const observer = new ResizeObserver(tell)
  observer.observe(numbers)
  return () => {
    observer.disconnect()
    panel.style.removeProperty('--numbers')
  }
}

/** Only the numbers: red when the check-up says that it falls short. */
export function PlayingNumbers({ view, texts, act }: PlayingPart): React.JSX.Element {
  const { t, n } = texts
  const { otherStage, numbers, numbersNote, numbersAre, calculating, unsaid } = view
  const written = ({ id, value, of, immune, is }: PlayingNumber): React.ReactNode =>
    immune ? (
      t('chaosImmune')
    ) : is === 'beyond' ? (
      <small>{t('damageCannot')}</small>
    ) : value === null ? (
      <small>{calculating && isFirst ? '…' : t('notInformed')}</small>
    ) : RESISTANCES.includes(id) ? (
      `${n(value)}%`
    ) : (
      <>
        {n(value)}
        {id === 'spirit' && of !== null ? <small> / {n(of)}</small> : null}
      </>
    )
  // The person's and the build's differ, and so do those with the other weapons: none is a gain.
  const owner = `${numbersAre} ${view.board?.weaponSet}`
  const isFirst = numbers.every(({ value }) => value === null)
  // What comes from pieces the file does not bring is said once, under them.
  const isGoal = view.board?.whose === 'goal' && numbersAre === 'target'
  const isKnown = ({ value, immune, is }: PlayingNumber): boolean =>
    value !== null ||
    immune === true ||
    is === 'beyond' ||
    calculating ||
    !(unsaid?.pieces || isGoal)
  /** The Spirit is in the Build tab, and here only while it is a problem. */
  const isWanted = ({ id, short }: PlayingNumber): boolean => id !== 'spirit' || short
  /** Of a resistance, how much is missing to its limit. */
  const missing = ({ id, value, of, immune }: PlayingNumber): React.ReactNode =>
    !immune && RESISTANCES.includes(id) && value !== null && of !== null ? (
      <small className="pl-missing" data-full={value >= of ? '' : undefined}>
        {value >= of ? t('atLimit') : t('playLeft', { n: of - value })}
      </small>
    ) : null
  // What was counted is told to who asks for it; a doubt about it is always in sight.
  const isPlain = numbersAre === 'mine' && view.isCounted === true
  return (
    <section
      ref={tellHeight}
      title={isPlain ? (numbersNote ?? undefined) : undefined}
      className="pl-numbers"
      data-whose={isGoal ? 'goal' : undefined}
      aria-label={t('playNumbers')}
    >
      {isGoal ? (
        <b>{t('gearNumbersBuild')}</b>
      ) : numbersNote ? (
        <p className={isPlain ? 'pl-counted' : undefined}>{numbersNote}</p>
      ) : null}
      {view.numbersSet ? (
        <p className="other-weapons">{t('numbersWithSet', { set: view.numbersSet })}</p>
      ) : null}
      {/* Once: there is no room for the word in each place. */}
      {calculating ? (
        <p role="status" className="updating">
          {t(isFirst ? 'calculating' : numbersAre === 'mine' ? 'numbersLast' : 'numbersUpdating')}
        </p>
      ) : null}
      {numbersAre === 'no-pieces' && !unsaid?.pieces ? (
        <button
          type="button"
          className="action"
          onClick={() => act({ name: 'playing-open', place: 'pieces' })}
        >
          {t('unsaidPiecesBring')}
        </button>
      ) : null}
      <dl>
        {numbers
          .filter((one) => isKnown(one) && isWanted(one))
          .map((number) => (
            <div
              key={number.id}
              title={number.immune ? t('chaosImmuneWhy') : (number.why ?? t(labelOf(number)))}
              data-short={number.short ? '' : undefined}
              data-gesture={gestureOf(number)}
            >
              <dt>
                <LivingIcon name={number.id} size={20} />
                <span>
                  {t(labelOf(number))}
                  {number.id === 'spirit' ? null : (
                    <NumberChange
                      value={number.value}
                      n={n}
                      of={`${owner} ${number.whose} ${number.skill}`}
                    />
                  )}
                </span>
              </dt>
              <dd>{written(number)}</dd>
              {missing(number)}
              {number.skill && number.skill !== t('numbersTotal') ? (
                <small title={number.why ?? number.skill}>
                  {number.is === 'estimate' || number.is === 'part'
                    ? t(number.is === 'part' ? 'partTitle' : 'estimateTitle', {
                        skill: number.skill
                      })
                    : number.skill}
                </small>
              ) : null}
            </div>
          ))}
      </dl>
      {view.bonusesNote || view.socketsNote ? (
        <div className="pl-bonuses">
          {view.bonusesNote ? <span>{view.bonusesNote}</span> : null}
          {view.canMatch ? (
            <Button kind="word" onClick={() => act({ name: 'playing-open', place: 'match-game' })}>
              {t('matchGame')}
            </Button>
          ) : null}
          {view.socketsNote ? (
            <Button kind="word" onClick={() => act({ name: 'playing-open', place: 'tree' })}>
              {view.socketsNote}
            </Button>
          ) : null}
          {!view.socketsNote ? null : view.copied === 'off' || view.jewels?.off ? (
            <Button
              kind="word"
              onClick={() => act({ name: 'playing-open', place: 'copied-setting' })}
            >
              {t('liveJewelGestureOff')}
            </Button>
          ) : (
            <span>{t('liveJewelGesture')}</span>
          )}
        </div>
      ) : null}
      {view.spirit ? (
        <p className="pl-spirit" data-sure={view.spirit.sure ? '' : undefined}>
          {view.spirit.text}
        </p>
      ) : null}
      {otherStage && numbersAre === 'target' ? (
        <button type="button" className="action" onClick={() => act({ name: 'playing-stage' })}>
          {t('playNumbersOf', { phase: otherStage })}
        </button>
      ) : null}
    </section>
  )
}
