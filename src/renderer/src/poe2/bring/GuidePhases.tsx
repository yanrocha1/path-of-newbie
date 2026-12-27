import type { Poe2Build } from '../../../../shared/poe2/build'
import { reachOfSource } from '../../../../shared/poe2/build/build-parts'
import { useText } from '../i18n/use-text'
import '../styles/poe2-parts.css'

/** The first level the build is of, when it does not begin with the character. */
const beginsAt = ({ source }: Poe2Build): number => {
  const inUse = source.kind === 'planner' ? (source.parts ?? []).filter(({ used }) => used) : []
  const [first] = inUse
  return first && first.by !== 'points' ? first.level : 1
}

/** The build is only a piece of its guide. */
export const isPart = (build: Poe2Build): boolean =>
  reachOfSource(build.source) !== null || beginsAt(build) > 1

/** The phases a build is made of, and how far it goes. */
export function GuidePhases({ build }: { build: Poe2Build }): React.JSX.Element | null {
  const { t } = useText()
  const { source } = build
  if (source.kind !== 'planner') {
    return null
  }
  const parts = (source.parts ?? []).filter(({ used }) => used)
  const reach = reachOfSource(source)
  const from = beginsAt(build)
  return (
    <>
      {parts.length > 1 ? (
        <ol className="guide-phases" aria-label={t('partsList')}>
          {parts.map(({ id, name, level }) => (
            <li key={id}>
              <small>{t('level', { n: level })}</small>
              <b>{name}</b>
            </li>
          ))}
        </ol>
      ) : null}
      {from > 1 ? <p>{t('partsBegins', { n: from })}</p> : null}
      {reach ? (
        <p className="parts-reach">
          {t(reach.isSure ? 'partsReach' : 'partsReachAbout', { n: reach.level })}
        </p>
      ) : null}
    </>
  )
}
