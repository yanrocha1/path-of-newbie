import { useRef, useState } from 'react'
import { LONGEST_BUILD_LABEL, type Poe2KeptBuild } from '../../../../shared/poe2/build'
import { useText } from '../i18n/use-text'
import { useLive } from '../live/live-store'
import { wordsOfAll } from '../live/live-words'
import { useOpens } from '../motion/use-opens'
import { linkCharacter, tellPlaying } from '../live/played'
import { charactersOf } from '../build/seen-characters'
import { useKeptBuilds } from '../build/kept-builds'

type Edit = { build: Poe2KeptBuild; onDone: () => void }

/** Closes when it is done; what failed stays open and says so. */
export function useAsked(onDone: () => void): {
  isDoing: boolean
  failed: boolean
  ask: (what: () => Promise<unknown>) => void
} {
  const [state, setState] = useState<'doing' | 'failed' | null>(null)
  return {
    isDoing: state === 'doing',
    failed: state === 'failed',
    ask: (what) => {
      setState('doing')
      what().then(
        (isDone) => (isDone === false ? setState('failed') : onDone()),
        (error: unknown) => {
          console.error('[poe2] the kept build was not changed', error)
          setState('failed')
        }
      )
    }
  }
}

export const takeFocus = (element: HTMLElement | null): void => element?.focus()

export function RenameBuild({ build, name, onDone }: Edit & { name: string }): React.JSX.Element {
  const { t } = useText()
  const { isDoing, failed, ask } = useAsked(onDone)
  const field = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLFormElement>(null)
  useOpens(form)
  return (
    <form
      ref={form}
      className="build-edit"
      onSubmit={(event) => {
        event.preventDefault()
        const label = field.current?.value.trim() ?? ''
        ask(() => window.api.poe2Build.renameKept(build.id, label))
      }}
      onKeyDown={(event) => event.key === 'Escape' && onDone()}
    >
      <input
        ref={(element) => {
          field.current = element
        }}
        className="field"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the person just asked to write here
        autoFocus
        defaultValue={name}
        maxLength={LONGEST_BUILD_LABEL}
        aria-label={t('buildsName')}
        onFocus={({ currentTarget }) => currentTarget.select()}
      />
      {failed ? <p role="alert">{t('buildsNotDone')}</p> : null}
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

export function LinkBuild({
  build,
  isPlayed,
  onDone
}: Edit & { isPlayed: boolean }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const { isDoing, failed, ask } = useAsked(onDone)
  const box = useRef<HTMLDivElement>(null)
  useOpens(box)
  const state = useLive((all) => all.state)
  const kept = useKeptBuilds((all) => all.kept)
  const seen = state?.characters ?? []
  const words = wordsOfAll(
    text,
    seen.map((one) => ({ ...one, points: null }))
  )
  const own = new Set(charactersOf(build, kept, state).map(({ id }) => id))
  return (
    <div ref={box} className="build-edit" role="group" aria-label={t('buildsLinkWhich')}>
      <p tabIndex={-1} ref={takeFocus}>
        {t(seen.length > 0 ? 'buildsLinkWhich' : 'buildsNobodySeen')}
      </p>
      {failed ? <p role="alert">{t('buildsNotDone')}</p> : null}
      <div>
        {seen.map(({ id }) => {
          const character = words.get(id) ?? ''
          return (
            <button
              key={id}
              type="button"
              className="action"
              disabled={isDoing}
              onClick={() => ask(() => linkCharacter(id, own.has(id) ? null : build.id))}
            >
              {own.has(id) ? t('buildsUnlink', { character }) : character}
            </button>
          )
        })}
        {state?.on && !isPlayed ? (
          <button
            type="button"
            className="action"
            disabled={isDoing}
            onClick={() => ask(() => tellPlaying(build.id))}
          >
            {t('buildsIAmOn')}
          </button>
        ) : null}
        <button type="button" className="action" onClick={onDone}>
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}

export function RemoveBuild({ build, onDone }: Edit): React.JSX.Element {
  const { t } = useText()
  const { isDoing, failed, ask } = useAsked(onDone)
  const box = useRef<HTMLDivElement>(null)
  useOpens(box)
  return (
    <div ref={box} className="build-edit" role="group" aria-label={t('removeKept')}>
      <p role={failed ? 'alert' : undefined} tabIndex={-1} ref={takeFocus}>
        {t(failed ? 'removeKeptFailed' : 'removeKeptAsk')}
      </p>
      <div>
        <button
          type="button"
          className="action danger"
          disabled={isDoing}
          onClick={() => ask(() => window.api.poe2Build.removeKept(build.id))}
        >
          {t('removeKept')}
        </button>
        <button type="button" className="action" onClick={onDone}>
          {t('cancel')}
        </button>
      </div>
    </div>
  )
}
