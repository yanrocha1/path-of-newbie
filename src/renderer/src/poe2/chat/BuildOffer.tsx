import { useState } from 'react'
import { ArrowRight, FileDown, FolderSearch } from 'lucide-react'
import { importBuild, importFoundBuild, useBuild } from '../build/current-build'
import { useFoundBuildLine, useFoundBuilds } from '../build/FoundBuilds'
import { useText } from '../i18n/use-text'

const FIRST = 5

/** Under an answer that offers it: the builds on this PC, or a file. The AI learns only of the one
 *  the person picks. */
export function BuildOffer(): React.JSX.Element {
  const { t } = useText()
  const line = useFoundBuildLine()
  const found = useFoundBuilds()
  const reading = useBuild((state) => state.reading)
  const [all, setAll] = useState(false)
  const [failed, setFailed] = useState(false)
  const bring = async (read: Promise<boolean>): Promise<void> => {
    setFailed(false)
    // Closing the file picker is not a failure.
    setFailed(!(await read) && useBuild.getState().error !== null)
  }
  const builds = found ?? []
  return (
    <section className="poe2-build-offer" aria-label={t('foundBuilds')} aria-busy={reading}>
      <header>
        <FolderSearch className="size-4" aria-hidden />
        <b>{t('foundBuilds')}</b>
        <small>{t('foundBuildsHow')}</small>
      </header>
      {found?.length === 0 ? <p>{t('noFoundBuilds')}</p> : null}
      {(all ? builds : builds.slice(0, FIRST)).map((build) => (
        <button
          key={build.id}
          type="button"
          className="poe2-menu-row"
          disabled={reading}
          onClick={() => void bring(importFoundBuild(build.id))}
        >
          <span>
            <b>{build.name}</b>
            <small>{line(build)}</small>
          </span>
          <ArrowRight className="size-4" aria-hidden />
        </button>
      ))}
      {!all && builds.length > FIRST ? (
        <button type="button" className="poe2-menu-row is-action" onClick={() => setAll(true)}>
          {t('allFoundBuilds', { n: builds.length })}
        </button>
      ) : null}
      <button
        type="button"
        className="poe2-menu-row is-action"
        disabled={reading}
        onClick={() => void bring(importBuild())}
      >
        <FileDown className="size-4" aria-hidden />
        <span>{t('chooseXml')}</span>
      </button>
      {failed ? <p role="alert">{t('foundBuildFailed')}</p> : null}
    </section>
  )
}
