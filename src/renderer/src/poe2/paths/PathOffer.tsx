import { useCallback, useEffect, useRef, useState } from 'react'
import type { OfferedPath, PathDone, PathRefusal } from '../../../../shared/poe2/paths'
import { NumbersCompared } from '../build-tools/NumbersCompared'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useText, type TextKey } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { useSwapDecided } from '../swap/use-swap-moves'
import { PathChangeList } from './PathChangeList'
import { PathHighlights } from './PathHighlights'
import { backToOriginal, followPath, usePaths } from './path-store'
import { pathTitle, sinceSaid } from './path-words'
import '../styles/poe2-paths.css'

type Asked = OfferedPath | 'gone' | null

/** What was offered, as it is now: kept, used or taken out in another place too. */
function useOffered(id: string): readonly [Asked, () => Promise<void>] {
  const [offered, setOffered] = useState<Asked>(null)
  const paths = usePaths((state) => state.paths)
  const read = useCallback(async () => {
    try {
      setOffered((await window.api.poe2Path.get(id)) ?? 'gone')
    } catch (error) {
      console.error('[poe2] the offered path was not read', error)
      setOffered('gone')
    }
  }, [id])
  useEffect(() => void read(), [read, paths])
  return [offered, read]
}

const WHY_NOT_PATH: Readonly<Record<PathRefusal, TextKey>> = {
  gone: 'pathGone',
  'too-many': 'pathTooMany',
  'not-saved': 'pathNotDone',
  'changed-since': 'offerChangedSince'
}
const WHY_NOT_APART: Readonly<Record<PathRefusal, TextKey>> = {
  gone: 'offerGone',
  'too-many': 'offerTooMany',
  'not-saved': 'offerNotSaved',
  'changed-since': 'offerChangedSince'
}

/** The app's one card for a build the AI worked out: a path of the one in use, or a build apart. The
 *  person uses it, keeps it or leaves it; nothing changes before the click. */
export function PathOffer({ id }: { id: string }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const [offered, read] = useOffered(id)
  const [doing, setDoing] = useState(false)
  const [note, setNote] = useState<{ text: TextKey; isProblem: boolean } | null>(null)
  const isReading = useBuild((state) => state.reading)
  const kepts = useKeptBuilds((state) => state.kept)
  const build = kepts.find(({ current }) => current)?.id ?? null
  const box = useRef<HTMLElement>(null)
  const isUsed = offered !== null && offered !== 'gone' && offered.isHere && offered.path.current
  const isKept = offered !== null && offered !== 'gone' && offered.kept
  const isDecided = offered && offered !== 'gone' && offered.apart ? isKept : isUsed
  useSwapDecided(box, isDecided ? 'accepted' : offered ? 'ready' : undefined)
  if (offered === 'gone') {
    return <p className="poe2-swap-past">{t('pathGone')}</p>
  }
  if (!offered) {
    return (
      <p className="poe2-swap-past" role="status">
        {t('pathLoading')}
      </p>
    )
  }
  const { path, kept, before, after, isHere, isOld, apart } = offered
  const isBusy = doing || isReading
  /** Answers with why it was not done. */
  const run = async (what: () => Promise<TextKey | null>, isDone?: TextKey): Promise<void> => {
    setDoing(true)
    const problem = await what().catch((): TextKey => 'pathNotDone')
    setNote(
      problem
        ? { text: problem, isProblem: true }
        : isDone
          ? { text: isDone, isProblem: false }
          : null
    )
    await read()
    setDoing(false)
  }
  const whyNot = apart ? WHY_NOT_APART : WHY_NOT_PATH
  const asked = async (done: Promise<PathDone>): Promise<TextKey | null> => {
    const answer = await done
    return answer.ok ? null : whyNot[answer.reason]
  }
  const copy = async (): Promise<TextKey | null> => {
    const code = await window.api.poe2Path.code(id)
    if (code === null) {
      return whyNot.gone
    }
    try {
      await window.api.ui.writeClipboardText(code)
      return null
    } catch {
      return 'offerNotCopied'
    }
  }
  const status: TextKey | null = apart
    ? kept
      ? kepts.length === 1
        ? 'offerKeptInUse'
        : 'offerKept'
      : 'offerOpen'
    : !isHere
      ? 'pathOtherBuild'
      : isUsed
        ? 'pathNowInUse'
        : kept
          ? 'pathKept'
          : 'pathOpen'
  const isWarning = note ? note.isProblem : !isHere
  return (
    <section ref={box} className="poe2-swap path-offer" aria-label={t('pathOfferTitle')}>
      <header>
        <b>{pathTitle(text, path)}</b>
        {apart ? (
          <small>
            {t('offerAbout', { who: apart.ascendancy ?? apart.className, level: apart.level })}
          </small>
        ) : path.since ? (
          <small>{sinceSaid(text, path.since)}</small>
        ) : null}
      </header>
      {apart && path.changes.list.length === 0 ? null : <PathChangeList changes={path.changes} />}
      {before && after ? (
        <>
          <PathHighlights
            before={before}
            after={after}
            beforeIs={apart ? undefined : t('pathOriginal')}
          />
          <details className="path-all">
            <summary>{t('pathAllNumbers')}</summary>
            <div className="engine-numbers" data-quiet>
              <NumbersCompared
                table={{ now: before, options: [after] }}
                heads={
                  apart
                    ? undefined
                    : { before: t('pathOriginal'), after: t(isUsed ? 'numbersNow' : 'pathColumn') }
                }
              />
            </div>
          </details>
          {isOld ? <p className="swap-warning">{t('pathOld')}</p> : null}
        </>
      ) : apart ? null : (
        <p>{t('pathCompareNothing')}</p>
      )}
      <p role="status" className={isWarning ? 'swap-warning' : undefined}>
        {t(note?.text ?? status)}
      </p>
      <div className="swap-buttons">
        {apart ? (
          <>
            {kept ? (
              <button
                type="button"
                className="secondary"
                disabled={isBusy}
                onClick={() => void run(() => asked(window.api.poe2Path.undo(id)), 'offerUndone')}
              >
                <Icon name="undo" inherit />
                {t('undo')}
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={isBusy}
                onClick={() => void run(() => asked(window.api.poe2Path.keep(id)))}
              >
                <Icon name="accept" inherit />
                {t('offerKeep')}
              </button>
            )}
          </>
        ) : (
          <>
            {isUsed ? (
              <button
                type="button"
                className="secondary"
                disabled={isBusy || build === null}
                onClick={() => void run(() => backToOriginal(build!))}
              >
                <Icon name="undo" inherit />
                {t('pathBack')}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="primary"
                  disabled={isBusy || !isHere || build === null}
                  onClick={() => void run(() => followPath(build!, id))}
                >
                  <Icon name="accept" inherit />
                  {t('pathUse')}
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={isBusy || kept}
                  onClick={() => void run(() => asked(window.api.poe2Path.keep(id)))}
                >
                  {t(kept ? 'pathKeptShort' : 'pathKeep')}
                </button>
              </>
            )}
          </>
        )}
        <button
          type="button"
          className="quiet"
          disabled={isBusy}
          onClick={() => void run(copy, 'offerCopied')}
        >
          <Icon name="copy" inherit />
          {t('offerCode')}
        </button>
      </div>
    </section>
  )
}
