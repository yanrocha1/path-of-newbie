import { useRef, useState } from 'react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import type { CharacterShot } from '../../../../shared/poe2/live'
import { comparedNumbers, type ShotNumber } from '../../../../shared/poe2/live/character-shots'
import { useDamageSkill, useExplosionName } from '../build/damage-skill'
import { keptName, usedText } from '../build/kept-words'
import { useText, type TextKey } from '../i18n/use-text'
import { useOpens } from '../motion/use-opens'
import { Icon } from '../shell/Icon'

const LABELS = {
  life: 'life',
  shield: 'shieldShort',
  damage: 'damagePerSecond',
  explosion: 'damagePerSecond',
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  chaos: 'chaos',
  mana: 'mana'
} as const satisfies Record<ShotNumber, TextKey>
const DAMAGE_OF = {
  player: 'damagePerSecond',
  minions: 'minionsDamagePerSecond',
  oneMinion: 'oneMinionDamagePerSecond'
} as const satisfies Record<CharacterShot['damageOf'], TextKey>
const REASONS = {
  first: 'shotsWhyFirst',
  level: 'shotsWhyLevel',
  build: 'shotsWhyBuild',
  stage: 'shotsWhyStage',
  piece: 'shotsWhyPiece'
} as const satisfies Record<CharacterShot['why'], TextKey>
const PERCENT: readonly ShotNumber[] = ['fire', 'cold', 'lightning', 'chaos']

/** How the character of a build was and is: at most six numbers, and how much each one changed. */
export function BeforeAfter(props: {
  build: Poe2KeptBuild
  /** Oldest first, and at least one. */
  shots: readonly CharacterShot[]
  onBack: () => void
}): React.JSX.Element {
  const { build, shots, onBack } = props
  const text = useText()
  const { t, n } = text
  const now = shots.at(-1)!
  const skill = useDamageSkill(now.damageSkill)
  const explosionName = useExplosionName()
  const earlier = shots.slice(0, -1).toReversed()
  const [asked, setAsked] = useState<number | null>(null)
  // Right before the last change, unless they chose another.
  const before = earlier.find(({ at }) => at === asked) ?? earlier[0]
  const box = useRef<HTMLDivElement>(null)
  useOpens(box)
  const made = ({ level, pieces }: CharacterShot): string =>
    [
      t('level', { n: level }),
      t(pieces === 1 ? 'shotsPieceOne' : 'shotsPieces', { n: pieces })
    ].join(' · ')
  const written = (id: ShotNumber, value: number): string =>
    PERCENT.includes(id) ? `${n(value)}%` : n(value)
  return (
    <div ref={box} className="screen before-after">
      <button type="button" className="action before-back" onClick={onBack}>
        <Icon name="arrow" size={16} inherit />
        {t('shotsBack')}
      </button>
      <header className="screen-title row">
        <div>
          <h1>{t('shots')}</h1>
          <p className="muted">{keptName(text, build)}</p>
        </div>
        {before ? (
          <label className="before-with">
            {t('shotsWith')}
            <select value={before.at} onChange={(event) => setAsked(Number(event.target.value))}>
              {earlier.map((shot) => (
                <option key={shot.at} value={shot.at}>
                  {`${t('level', { n: shot.level })} · ${t(REASONS[shot.why])} · ${usedText(text, shot.at)}`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </header>
      {before ? (
        <>
          <table>
            <thead>
              <tr>
                <td />
                {(
                  [
                    ['shotsBefore', before],
                    ['shotsNow', now]
                  ] as const
                ).map(([label, shot]) => (
                  <th key={label} scope="col">
                    {t(label)}
                    <small>{made(shot)}</small>
                  </th>
                ))}
                <td />
              </tr>
            </thead>
            <tbody>
              {comparedNumbers(before, now).map(({ id, before: was, now: is }) => (
                <tr key={id}>
                  <th scope="row">
                    <span>
                      <Icon name={id === 'explosion' ? 'damage' : id} size={20} />
                      {t(id === 'damage' ? DAMAGE_OF[now.damageOf] : LABELS[id])}
                      {id === 'explosion' ? <small>{explosionName}</small> : null}
                      {id === 'damage' && skill ? <small>{skill}</small> : null}
                    </span>
                  </th>
                  <td>{written(id, was)}</td>
                  <td>{written(id, is)}</td>
                  <td data-change={is === was ? undefined : is > was ? 'gain' : 'loss'}>
                    {is === was ? '=' : `${is > was ? '+' : '−'}${written(id, Math.abs(is - was))}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">
            {t(before.pointsOfBuild || now.pointsOfBuild ? 'shotsMadeSupposed' : 'shotsMade')}
          </p>
        </>
      ) : (
        <p className="muted before-one">{t('shotsOne')}</p>
      )}
    </div>
  )
}
