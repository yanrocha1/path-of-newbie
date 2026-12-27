import { useLayoutEffect, useState } from 'react'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { BringGuide, GuideFound } from './BringGuide'
import { BUILD_ERRORS } from './build-error-text'
import {
  forgetImportError,
  importBuild,
  linkIn,
  switchToImportedBuild,
  useBuild
} from './current-build'
import { guideOf } from './guide-links'
import { useShownCharacter } from './shown-character'

/** Brings the person's build in: a pasted link or code, or a file. */
export function BuildImport(): React.JSX.Element {
  const { t } = useText()
  const [pasted, setPasted] = useState('')
  const [guide, setGuide] = useState<ReturnType<typeof guideOf>>(null)
  const { build, reading, error } = useBuild()
  const showsBuild = usePoe2Preferences((state) => state.character === 'build')
  const character = useShownCharacter()
  useLayoutEffect(forgetImportError, [])
  const read = async (): Promise<void> => {
    setGuide(guideOf(linkIn(pasted) ?? ''))
    if (pasted.trim() && (await importBuild(pasted))) {
      setPasted('')
    }
  }
  const found = error === 'link-not-accepted' && !reading ? guide : null
  return (
    <form
      className="import"
      aria-busy={reading}
      onSubmit={(event) => {
        event.preventDefault()
        void read()
      }}
    >
      {/* Not a one-line field: a pasted XML keeps its line breaks, which separate item properties. */}
      <textarea
        rows={2}
        aria-label={t('buildCode')}
        placeholder={t('buildCode')}
        value={pasted}
        spellCheck={false}
        disabled={reading}
        onChange={(event) => setPasted(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            void read()
          }
        }}
      />
      <div className="buttons">
        <button type="submit" className="primary" disabled={reading || !pasted.trim()}>
          {t('readBuild')}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={reading}
          onClick={() => void importBuild()}
        >
          {t('chooseFile')}
        </button>
      </div>
      <div role="status" className="import-status">
        {reading ? (
          <>
            <Ember moving size={48} />
            {t('readingBuild')}
          </>
        ) : found ? null : error ? (
          <span className="loss">{t(BUILD_ERRORS[error])}</span>
        ) : showsBuild && character ? (
          <>
            <Icon name="accept" />
            {t(character.level === null ? 'buildReadyNoLevel' : 'buildReady', {
              name: character.ascendancy || character.className || t('yourBuild'),
              n: character.level ?? ''
            })}
          </>
        ) : (
          <span className="muted">{t('buildCodeNote')}</span>
        )}
      </div>
      {/* Where the explanation goes, and instead of it: both answer the same question. */}
      {found ? (
        <div className="help">
          <GuideFound {...found} />
        </div>
      ) : (
        <details>
          <summary>{t('pobWhat')}</summary>
          <div className="help">
            <p>{t('pobIs')}</p>
            <BringGuide />
            <p>{t('pobFromFile')}</p>
            <p>{t('pobNone')}</p>
          </div>
        </details>
      )}
      {build && !showsBuild && !reading ? (
        <button type="button" className="action" onClick={switchToImportedBuild}>
          {t('useMyBuild')}
        </button>
      ) : null}
    </form>
  )
}
