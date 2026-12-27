import { useRef, useState } from 'react'
import { Check, LayoutGrid, Plus, Trash2 } from 'lucide-react'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { ClassSymbol } from '../art/ClassSymbol'
import { startBring } from '../bring/bring-store'
import { useText } from '../i18n/use-text'
import { useMoveOnChange } from '../motion/use-motion'
import { ANOTHER, SHORT, useOpens } from '../motion/use-opens'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { openTab } from '../shell/shell-place'
import { switchToBuild, useBuild } from './current-build'
import { useKeptBuilds } from './kept-builds'
import { keptName, usedText } from './kept-words'
import { levelText } from './level-text'

function RemoveRow(props: {
  build: Poe2KeptBuild
  name: string
  onCancel: () => void
}): React.JSX.Element {
  const { build, name, onCancel } = props
  const { t } = useText()
  const [doing, setDoing] = useState<'remove' | 'failed' | null>(null)
  const row = useRef<HTMLLIElement>(null)
  useOpens(row)
  return (
    <li ref={row} className="kept-build is-asking" role="group" aria-label={name}>
      <b>{name}</b>
      <p role={doing === 'failed' ? 'alert' : undefined}>
        {t(doing === 'failed' ? 'removeKeptFailed' : 'removeKeptAsk')}
      </p>
      <div>
        <button
          type="button"
          className="danger"
          disabled={doing === 'remove'}
          onClick={() => {
            setDoing('remove')
            window.api.poe2Build.removeKept(build.id).catch((error: unknown) => {
              console.error('[poe2] the kept build was not removed', error)
              setDoing('failed')
            })
          }}
        >
          {t('removeKept')}
        </button>
        <button type="button" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </li>
  )
}

function BuildRow(props: { build: Poe2KeptBuild; onDone: () => void }): React.JSX.Element {
  const text = useText()
  const { t } = text
  const { build, onDone } = props
  const [isRemoving, setRemoving] = useState(false)
  const isReading = useBuild((state) => state.reading)
  const isShown = usePoe2Preferences((state) => state.character === 'build') && build.current
  const name = keptName(text, build)
  if (isRemoving) {
    return <RemoveRow build={build} name={name} onCancel={() => setRemoving(false)} />
  }
  return (
    <li className="kept-build" data-current={isShown}>
      <button
        type="button"
        className="poe2-menu-row"
        aria-current={isShown ? 'true' : undefined}
        disabled={isReading}
        onClick={() => {
          if (isShown) {
            onDone()
          } else {
            void switchToBuild(build.id).then((isDone) => (isDone ? onDone() : undefined))
          }
        }}
      >
        <ClassSymbol character={build} size={26} />
        <span>
          <b title={name}>{name}</b>
          <small>
            {[
              build.ascendancy ?? build.className,
              levelText(text, build.level),
              isShown ? null : t('buildUsed', { when: usedText(text, build.usedAt) })
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </span>
        {isShown ? (
          <span className="in-use">
            <Check size={14} aria-hidden />
            {t('setInUse')}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        className="kept-remove"
        aria-label={`${t('removeKept')}: ${name}`}
        title={t('removeKept')}
        onClick={() => setRemoving(true)}
      >
        <Trash2 size={14} aria-hidden />
      </button>
    </li>
  )
}

/** The person's builds, to change which one is on the screens, take one out or bring another. */
export function BuildSwitch({ onDone }: { onDone: () => void }): React.JSX.Element {
  const { t } = useText()
  const kept = useKeptBuilds((state) => state.kept)
  const error = useBuild((state) => state.error)
  const list = useRef<HTMLUListElement>(null)
  const shown = kept.find(({ current }) => current)?.id
  useMoveOnChange(list, shown, ANOTHER, SHORT)
  return (
    <section className="build-switch" aria-label={t('yourBuilds')}>
      <h2 className="poe2-menu-title">{t('yourBuilds')}</h2>
      {kept.length > 0 ? (
        <ul ref={list}>
          {kept.map((build) => (
            <BuildRow key={build.id} build={build} onDone={onDone} />
          ))}
        </ul>
      ) : (
        <p className="poe2-menu-note">{t('noKeptBuilds')}</p>
      )}
      {error ? (
        <p className="poe2-menu-note is-news" role="alert">
          {t('switchFailed')}
        </p>
      ) : null}
      <button
        type="button"
        className="poe2-menu-row is-action"
        onClick={() => {
          onDone()
          openTab('builds')
        }}
      >
        <LayoutGrid size={16} aria-hidden />
        {t('buildsOpen')}
      </button>
      <button
        type="button"
        className="poe2-menu-row is-action"
        onClick={() => {
          onDone()
          startBring()
        }}
      >
        <Plus size={16} aria-hidden />
        {t('bringOneMore')}
      </button>
    </section>
  )
}
