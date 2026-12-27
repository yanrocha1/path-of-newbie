import { useEffect, useState } from 'react'
import type { Poe2FoundBuild } from '../../../../shared/poe2/build'
import { ClassSymbol } from '../art/ClassSymbol'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { PanelRow } from '../screens/Panel'
import { Icon } from '../shell/Icon'
import { importFoundBuild } from './current-build'
import { keepFoundFiles } from './several-files'
import '../styles/poe2-parts.css'

/** Null while it looks. The app looks, not the AI, and only while a screen shows the result. */
export function useFoundBuilds(): readonly Poe2FoundBuild[] | null {
  const [found, setFound] = useState<readonly Poe2FoundBuild[] | null>(null)
  useEffect(() => {
    let shown = true
    window.api.poe2Build
      .listFound()
      .catch((error: unknown) => {
        console.error('[poe2] the builds on this PC were not listed', error)
        return []
      })
      .then((list) => shown && setFound(list))
    return () => {
      shown = false
    }
  }, [])
  return found
}

/** What tells one build from another, in one line. */
export function useFoundBuildLine(): (build: Poe2FoundBuild) => string {
  const { t } = useText()
  const language = usePoe2Preferences((state) => state.language)
  return (build) =>
    [
      build.origin === 'game-planner' ? t('plannerFile') : 'Path of Building',
      build.ascendancy ?? build.className,
      build.level === null ? null : t('level', { n: build.level }),
      new Date(build.changedAt).toLocaleDateString(language === 'pt' ? 'pt-BR' : 'en-US'),
      build.folder
    ]
      .filter(Boolean)
      .join(' \u00b7 ')
}

/** The builds kept on this PC, newest first; pressing one brings it in. */
export function FoundBuilds(props: {
  builds: readonly Poe2FoundBuild[]
  /** How many show before the person asks for all. */
  first: number
  onFailed?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const line = useFoundBuildLine()
  const [all, setAll] = useState(false)
  const { builds, first } = props
  /** The files marked to become one build; null while pressing one brings it. */
  const [picked, setPicked] = useState<readonly string[] | null>(null)
  const phases = builds.filter(({ origin }) => origin === 'game-planner')
  const bring = async (id: string): Promise<void> => {
    if (!(await importFoundBuild(id))) {
      props.onFailed?.()
    }
  }
  if (picked) {
    return (
      <>
        <p className="muted">{t('partsPickHelp')}</p>
        <div className="panel-grid">
          {phases.map((build) => {
            const isIn = picked.includes(build.id)
            return (
              <button
                key={build.id}
                type="button"
                className="panel-row"
                aria-pressed={isIn}
                onClick={() =>
                  setPicked(isIn ? picked.filter((id) => id !== build.id) : [...picked, build.id])
                }
              >
                <ClassSymbol character={build} size={26} />
                <span>
                  <b>{build.name}</b>
                  <small>{line(build)}</small>
                </span>
                {isIn ? <Icon name="accept" /> : null}
              </button>
            )
          })}
        </div>
        <div className="parts-end">
          <button
            type="button"
            className="primary"
            disabled={picked.length < 2}
            onClick={() => {
              void keepFoundFiles(picked)
              setPicked(null)
            }}
          >
            {t('partsPickDone', { n: picked.length })}
          </button>
          <button type="button" className="action" onClick={() => setPicked(null)}>
            {t('partsPickCancel')}
          </button>
        </div>
      </>
    )
  }
  return (
    <>
      <div className="panel-grid">
        {(all ? builds : builds.slice(0, first)).map((build) => (
          <PanelRow
            key={build.id}
            icon={<ClassSymbol character={build} size={26} />}
            title={build.name}
            text={line(build)}
            end="arrow"
            onPress={() => void bring(build.id)}
          />
        ))}
      </div>
      {!all && builds.length > first ? (
        <button type="button" className="action" onClick={() => setAll(true)}>
          {t('allFoundBuilds', { n: builds.length })}
        </button>
      ) : null}
      {phases.length > 1 ? (
        <button type="button" className="action" onClick={() => setPicked([])}>
          {t('partsPick')}
        </button>
      ) : null}
    </>
  )
}
