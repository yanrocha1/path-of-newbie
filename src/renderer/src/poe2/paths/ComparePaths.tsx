import { useEffect, useState } from 'react'
import {
  ORIGINAL_PATH,
  type BuildPath,
  type PathNumbers,
  type PathsCompared
} from '../../../../shared/poe2/paths'
import { NumbersCompared } from '../build-tools/NumbersCompared'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useDialog } from '../shell/dialog'
import { PathChangeList } from './PathChangeList'
import { PathHighlights } from './PathHighlights'
import { usePathInUse, usePaths } from './path-store'
import { pathTitle, sinceSaid } from './path-words'
import '../styles/poe2-paths.css'
import '../styles/poe2-to-game.css'

/** On the Build tab, once there are two to compare. */
export function ComparePaths(): React.JSX.Element | null {
  const { t } = useText()
  const { open } = useDialog()
  const isBuild = usePoe2Preferences((state) => state.character === 'build')
  const inUse = usePathInUse()
  const paths = usePaths((state) => state.paths)
  if (!isBuild || !inUse) {
    return null
  }
  const { build, path } = inUse
  // Against the original; from the original, against the last one made.
  const other = path.id === ORIGINAL_PATH ? paths.at(-1)!.id : path.id
  return (
    <button
      type="button"
      className="to-game-open"
      onClick={() =>
        open({
          title: t('pathCompare'),
          body: <PathComparison build={build} paths={paths} first={ORIGINAL_PATH} second={other} />
        })
      }
    >
      {t('pathCompare')}
    </button>
  )
}

type Compared = PathsCompared | 'failed' | null

function useCompared(build: string, before: string, after: string): Compared {
  const [compared, setCompared] = useState<{ of: string; is: Compared }>({ of: '', is: null })
  const of = `${build} ${before} ${after}`
  useEffect(() => {
    let isWanted = true
    window.api.poe2Path.compare(build, before, after).then(
      (is) => isWanted && setCompared({ of, is }),
      (error: unknown) => {
        console.error('[poe2] the paths were not compared', error)
        if (isWanted) {
          setCompared({ of, is: 'failed' })
        }
      }
    )
    return () => {
      isWanted = false
    }
  }, [build, before, after, of])
  return compared.of === of ? compared.is : null
}

function Side(props: {
  label: string
  paths: readonly BuildPath[]
  chosen: BuildPath
  onChoose: (id: string) => void
}): React.JSX.Element {
  const text = useText()
  const { chosen } = props
  return (
    <section className="path-side">
      <label>
        {props.label}
        <select value={chosen.id} onChange={(event) => props.onChoose(event.target.value)}>
          {props.paths.map((path) => (
            <option key={path.id} value={path.id}>
              {pathTitle(text, path)}
            </option>
          ))}
        </select>
      </label>
      {chosen.since ? <p>{sinceSaid(text, chosen.since)}</p> : null}
      {chosen.kind === 'original' ? (
        <p>{text.t('pathOriginalText')}</p>
      ) : (
        <PathChangeList changes={chosen.changes} />
      )}
    </section>
  )
}

/** Two paths of a build, side by side: what each has unlike the original, and their numbers. */
export function PathComparison(props: {
  build: string
  paths: readonly BuildPath[]
  first: string
  second: string
}): React.JSX.Element | null {
  const { build, paths } = props
  const text = useText()
  const { t } = text
  const [chosen, setChosen] = useState({ before: props.first, after: props.second })
  const [before, after] = [chosen.before, chosen.after].map((id) =>
    paths.find((path) => path.id === id)
  )
  const compared = useCompared(build, chosen.before, chosen.after)
  if (!before || !after) {
    return null
  }
  /** Choosing the one on the other side changes their places. */
  const choose = (side: 'before' | 'after', id: string): void => {
    const other = side === 'before' ? 'after' : 'before'
    setChosen({
      ...chosen,
      [side]: id,
      ...(chosen[other] === id ? { [other]: chosen[side] } : {})
    })
  }
  return (
    <div className="path-compare">
      <div className="path-sides">
        <Side
          label={t('pathCompareThis')}
          paths={paths}
          chosen={before}
          onChoose={(id) => choose('before', id)}
        />
        <Side
          label={t('pathCompareWith')}
          paths={paths}
          chosen={after}
          onChoose={(id) => choose('after', id)}
        />
      </div>
      <Numbers
        compared={compared}
        heads={{ before: pathTitle(text, before), after: pathTitle(text, after) }}
      />
    </div>
  )
}

const areBoth = (
  compared: PathsCompared
): compared is { readonly before: PathNumbers; readonly after: PathNumbers } =>
  compared.before !== null && compared.after !== null

function Numbers(props: {
  compared: Compared
  heads: { before: string; after: string }
}): React.JSX.Element {
  const { t } = useText()
  const { compared, heads } = props
  if (compared === null || compared === 'failed' || !areBoth(compared)) {
    return <p role="status">{t(compared === null ? 'pathComparing' : 'pathCompareNothing')}</p>
  }
  return (
    <>
      <PathHighlights before={compared.before} after={compared.after} beforeIs={heads.before} />
      <details className="path-all">
        <summary>{t('pathAllNumbers')}</summary>
        <div className="engine-numbers" data-quiet>
          <NumbersCompared
            table={{ now: compared.before, options: [compared.after] }}
            heads={heads}
          />
        </div>
      </details>
    </>
  )
}
