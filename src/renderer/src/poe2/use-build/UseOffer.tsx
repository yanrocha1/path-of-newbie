import { useCallback, useEffect, useRef, useState } from 'react'
import type { BuildToUse, UseBuildDone } from '../../../../shared/poe2/use-build'
import { useBuild } from '../build/current-build'
import { ChangeLine } from '../chat/ChangeLine'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { useSwapDecided } from '../swap/use-swap-moves'
import '../styles/poe2-use-build.css'

type Asked = BuildToUse | 'gone' | null

function useToUse(id: string): readonly [Asked, () => Promise<void>] {
  const [asked, setAsked] = useState<Asked>(null)
  const read = useCallback(async () => {
    try {
      setAsked((await window.api.poe2UseBuild.get(id)) ?? 'gone')
    } catch (error) {
      console.error('[poe2] the build to use was not read', error)
      setAsked('gone')
    }
  }, [id])
  useEffect(() => {
    void read()
    return window.api.poe2UseBuild.onChanged(() => void read())
  }, [read])
  return [asked, read]
}

const problemOf = (done: UseBuildDone): TextKey | null =>
  done.ok
    ? null
    : done.reason === 'too-many'
      ? 'offerTooMany'
      : done.reason === 'gone'
        ? 'useRemoved'
        : 'useNotDone'

/** A build the AI brought to the conversation: one click puts it in use, and one takes it back. */
export function UseOffer({
  id,
  isDone = false
}: {
  id: string
  /** Put in use at once, because the person asked for it. */
  isDone?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const [asked, read] = useToUse(id)
  const [doing, setDoing] = useState(false)
  const [problem, setProblem] = useState<TextKey | null>(null)
  const isReading = useBuild((state) => state.reading)
  const box = useRef<HTMLElement>(null)
  const state = asked && asked !== 'gone' ? asked.state : undefined
  useSwapDecided(box, state === 'used' ? 'accepted' : state && 'ready')
  if (asked === 'gone') {
    return <p className="poe2-swap-past">{t('useGone')}</p>
  }
  if (!asked) {
    return (
      <p className="poe2-swap-past" role="status">
        {t('pathLoading')}
      </p>
    )
  }
  const { name, character, level, stages, before, isNewer } = asked
  const isUsed = state === 'used'
  const isWaiting = state === 'waiting'
  const run = async (what: Promise<UseBuildDone>): Promise<void> => {
    setDoing(true)
    setProblem(await what.then(problemOf).catch((): TextKey => 'useNotDone'))
    await read()
    setDoing(false)
  }
  const said = isWaiting
    ? before
      ? t('useKeeps', { before })
      : t('useFirst')
    : isUsed
      ? before
        ? t('useDone', { before })
        : t('useDoneFirst')
      : state === 'undone' && before
        ? t('useUndone', { before })
        : t('useReplaced')
  if (isDone && !isWaiting) {
    return (
      <ChangeLine
        icon="build"
        said={isUsed && before ? t('useDoneLine', { name, before }) : said}
        undo={
          isUsed && before
            ? { words: t('docUndo'), press: () => void run(window.api.poe2UseBuild.goBack(id)) }
            : null
        }
        disabled={doing || isReading}
        problem={problem && t(problem)}
      />
    )
  }
  return (
    <section ref={box} className="poe2-swap use-build" aria-label={t('useTitle')}>
      <header>
        <b>{name}</b>
        <small>
          {level === null ? character : t('useWho', { who: character, level })}
          {stages > 1 ? ` · ${t('useStages', { count: stages })}` : ''}
        </small>
      </header>
      {before && (isWaiting || isUsed) ? (
        <dl className="use-sides">
          <div>
            <dt>{t(isUsed ? 'useWas' : 'useNow')}</dt>
            <dd>{before}</dd>
          </div>
          <div data-next>
            <dt>{t(isUsed ? 'useIs' : 'useNext')}</dt>
            <dd>{name}</dd>
          </div>
        </dl>
      ) : null}
      <p role="status">{said}</p>
      {isNewer && isWaiting ? <p>{t('useAlong')}</p> : null}
      {problem ? (
        <p role="alert" className="swap-warning">
          {t(problem)}
        </p>
      ) : null}
      {isWaiting || state === 'undone' ? (
        <div className="swap-buttons">
          <button
            type="button"
            className="primary"
            disabled={doing || isReading}
            onClick={() => void run(window.api.poe2UseBuild.use(id))}
          >
            <Icon name="accept" inherit />
            {t('useThis')}
          </button>
        </div>
      ) : isUsed && before ? (
        <div className="swap-buttons">
          <button
            type="button"
            className="secondary"
            disabled={doing || isReading}
            onClick={() => void run(window.api.poe2UseBuild.goBack(id))}
          >
            <Icon name="undo" inherit />
            {t('useBack')}
          </button>
        </div>
      ) : null}
    </section>
  )
}
