import { useMemo, useState } from 'react'
import { useKeptBuilds } from '../build/kept-builds'
import { useText } from '../i18n/use-text'
import { answeredOnce } from '../live/answered-once'
import { Icon } from '../shell/Icon'
import { joinKept } from './bring-parts'
import { apartOf } from './parts-apart'
import '../styles/poe2-parts.css'

const answers = answeredOnce('poe2.apart.answered')

/** Phases of one guide that an older version kept as builds of their own: one press makes them one. */
export function JoinApart(): React.JSX.Element | null {
  const { t } = useText()
  const kept = useKeptBuilds((state) => state.kept)
  const [answered, setAnswered] = useState(answers.read)
  const apart = useMemo(() => apartOf(kept), [kept])
  const question = apart
    .map(({ id }) => id)
    .toSorted()
    .join()
  if (apart.length === 0 || answered === question) {
    return null
  }
  return (
    <section className="join-apart" aria-label={t('partsApart', { n: apart.length })}>
      <Icon name="build" size={28} />
      <div>
        <h2>{t('partsApart', { n: apart.length })}</h2>
        <p>{apart.map(({ label, name }) => label || name).join(' \u00b7 ')}</p>
      </div>
      <div>
        <button type="button" className="primary" onClick={() => void joinKept(apart)}>
          {t('partsJoinYes')}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            answers.keep(question)
            setAnswered(question)
          }}
        >
          {t('partsJoinNo')}
        </button>
      </div>
    </section>
  )
}
