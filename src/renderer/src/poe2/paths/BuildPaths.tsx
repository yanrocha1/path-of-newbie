import { useCallback, useEffect, useRef, useState } from 'react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { LONGEST_PATH_NAME, ORIGINAL_PATH, type BuildPath } from '../../../../shared/poe2/paths'
import { useBuild } from '../build/current-build'
import { keptName, usedText } from '../build/kept-words'
import { useText } from '../i18n/use-text'
import { useOpens } from '../motion/use-opens'
import { takeFocus, useAsked } from '../screens/BuildCardEdit'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { PathComparison } from './ComparePaths'
import { PathChangeList } from './PathChangeList'
import { followPath, type NotFollowed } from './path-store'
import { pathTitle, sinceSaid } from './path-words'
import '../styles/poe2-before-after.css'
import '../styles/poe2-paths.css'

/** Null until read; what is not read stays as it was. */
function usePathsOf(build: string): readonly BuildPath[] | null {
  const [paths, setPaths] = useState<readonly BuildPath[] | null>(null)
  const read = useCallback(async () => {
    try {
      setPaths(await window.api.poe2Path.list(build))
    } catch (error) {
      console.error('[poe2] the paths of a kept build were not listed', error)
      setPaths((known) => known ?? [])
    }
  }, [build])
  useEffect(() => {
    void read()
    return window.api.poe2Path.onChanged(() => void read())
  }, [read])
  return paths
}

/** The paths of one kept build: the original, which stays as the guide made it, and the person's. */
export function BuildPaths(props: { build: Poe2KeptBuild; onBack: () => void }): React.JSX.Element {
  const { build, onBack } = props
  const text = useText()
  const { t } = text
  const paths = usePathsOf(build.id)
  const [failed, setFailed] = useState<NotFollowed | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useOpens(box)
  return (
    <div ref={box} className="screen build-paths">
      <button type="button" className="action before-back" onClick={onBack}>
        <Icon name="arrow" size={16} inherit />
        {t('shotsBack')}
      </button>
      <header className="screen-title row">
        <div>
          <h1>{t('paths')}</h1>
          <p className="muted">{keptName(text, build)}</p>
        </div>
      </header>
      {failed ? <p role="alert">{t(failed)}</p> : null}
      <ul>
        {(paths ?? []).map((path) => (
          <PathRow
            key={path.id}
            build={build}
            path={path}
            paths={paths ?? []}
            onUse={async () => setFailed(await followPath(build.id, path.id))}
          />
        ))}
      </ul>
      {paths && paths.length <= 1 ? <p className="muted">{t('pathOnlyOriginal')}</p> : null}
    </div>
  )
}

function PathRow(props: {
  build: Poe2KeptBuild
  path: BuildPath
  paths: readonly BuildPath[]
  onUse: () => Promise<void>
}): React.JSX.Element {
  const { build, path, paths, onUse } = props
  const text = useText()
  const { t } = text
  const { open } = useDialog()
  const isReading = useBuild((state) => state.reading)
  const [doing, setDoing] = useState<'rename' | 'remove' | null>(null)
  const done = (): void => setDoing(null)
  const name = pathTitle(text, path)
  const isOriginal = path.kind === 'original'
  const isInUse = path.current && build.current
  const made = path.at ? new Date(path.at).getTime() : null
  return (
    <li className="path-row" data-current={path.current || undefined}>
      <header>
        <h2>{name}</h2>
        {path.current ? <small className="is-open">{t('setInUse')}</small> : null}
      </header>
      {isOriginal ? (
        <p>{t('pathOriginalText')}</p>
      ) : (
        <p>
          {[
            made === null ? null : t('pathMade', { when: usedText(text, made) }),
            path.since ? sinceSaid(text, path.since) : null
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}
      {isOriginal ? null : <PathChangeList changes={path.changes} />}
      {doing === 'rename' ? (
        <RenamePath build={build.id} path={path} name={name} onDone={done} />
      ) : doing === 'remove' ? (
        <RemovePath build={build.id} path={path} isInUse={isInUse} onDone={done} />
      ) : (
        <div className="path-tools">
          {isInUse ? null : (
            <button
              type="button"
              className="action"
              aria-label={`${t('pathUseShort')}: ${name}`}
              disabled={isReading}
              onClick={() => void onUse()}
            >
              {t('pathUseShort')}
            </button>
          )}
          {isOriginal ? null : (
            <>
              <button
                type="button"
                className="action"
                aria-label={`${t('pathCompareThis')}: ${name}`}
                onClick={() =>
                  open({
                    title: t('pathCompare'),
                    body: (
                      <PathComparison
                        build={build.id}
                        paths={paths}
                        first={ORIGINAL_PATH}
                        second={path.id}
                      />
                    )
                  })
                }
              >
                {t('pathCompareThis')}
              </button>
              <button
                type="button"
                className="action"
                aria-label={`${t('pathRename')}: ${name}`}
                onClick={() => setDoing('rename')}
              >
                {t('pathRename')}
              </button>
              <button
                type="button"
                className="action"
                aria-label={`${t('pathRemove')}: ${name}`}
                onClick={() => setDoing('remove')}
              >
                {t('pathRemove')}
              </button>
            </>
          )}
        </div>
      )}
    </li>
  )
}

type Edit = { build: string; path: BuildPath; onDone: () => void }

function RenamePath({ build, path, name, onDone }: Edit & { name: string }): React.JSX.Element {
  const { t } = useText()
  const { isDoing, failed, ask } = useAsked(onDone)
  const field = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLFormElement>(null)
  useOpens(form)
  return (
    <form
      ref={form}
      className="path-edit"
      onSubmit={(event) => {
        event.preventDefault()
        const said = field.current?.value.trim() ?? ''
        ask(async () => (await window.api.poe2Path.rename(build, path.id, said)).ok)
      }}
      onKeyDown={(event) => event.key === 'Escape' && onDone()}
    >
      <input
        ref={field}
        className="field"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the person just asked to write here
        autoFocus
        defaultValue={name}
        maxLength={LONGEST_PATH_NAME}
        aria-label={t('pathName')}
        onFocus={({ currentTarget }) => currentTarget.select()}
      />
      {failed ? <p role="alert">{t('pathNotDone')}</p> : null}
      <div>
        <button type="submit" className="action" disabled={isDoing}>
          {t('buildsSave')}
        </button>
        <button type="button" className="action" onClick={onDone}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}

function RemovePath({
  build,
  path,
  isInUse,
  onDone
}: Edit & { isInUse: boolean }): React.JSX.Element {
  const { t } = useText()
  const { isDoing, failed, ask } = useAsked(onDone)
  const box = useRef<HTMLDivElement>(null)
  useOpens(box)
  /** On the screens, the original takes its place before it goes. */
  const remove = async (): Promise<boolean> =>
    (!isInUse || (await followPath(build, ORIGINAL_PATH)) === null) &&
    (await window.api.poe2Path.remove(build, path.id)).ok
  return (
    <div ref={box} className="path-edit" role="group" aria-label={t('pathRemove')}>
      <p role={failed ? 'alert' : undefined} tabIndex={-1} ref={takeFocus}>
        {t(failed ? 'pathNotDone' : 'pathRemoveAsk')}
      </p>
      <div>
        <button
          type="button"
          className="action danger"
          disabled={isDoing}
          onClick={() => ask(remove)}
        >
          {t('pathRemove')}
        </button>
        <button type="button" className="action" onClick={onDone}>
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}
