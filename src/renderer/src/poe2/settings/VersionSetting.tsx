import { useState } from 'react'
import { BellRing, PackageCheck } from 'lucide-react'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import type { VersionAnswer } from '../../../../shared/poe2/app-version'
import { updateView } from '../app-version/update-view'
import {
  askForVersion,
  checkDownloaded,
  downloadVersion,
  turnVersionNotice,
  useVersion
} from '../app-version/version-store'
import { FILE_TEXT, notesFor } from '../app-version/version-words'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Button } from '../system/Button'
import { SettingGroup, SettingRow } from '../system/Settings'

/** Which version is the newest, asked now or known from before. */
function NewestRow(): React.JSX.Element {
  const { t } = useText()
  const language = usePoe2Preferences((all) => all.language)
  const { state, file, notOpened } = useVersion()
  const [asking, setAsking] = useState(false)
  const [answer, setAnswer] = useState<VersionAnswer | null>(null)
  const offer = state?.offer ?? null
  const view = state && updateView(state, t)
  const ask = async (): Promise<void> => {
    setAsking(true)
    setAnswer(await askForVersion())
    setAsking(false)
  }
  return (
    <SettingRow
      symbol={PackageCheck}
      name={
        offer
          ? t('versionOut', { version: offer.version })
          : t('versionYours', { version: POE2_APP_IDENTITY.version })
      }
      text={
        <>
          {offer
            ? notesFor(offer, language).map((note, index) => <span key={index}>{note}</span>)
            : null}
          {view?.percent == null ? null : (
            <span>
              <progress
                className="settings-progress"
                aria-label={t('updateGet')}
                max={100}
                value={view.percent}
              />
            </span>
          )}
          {view?.text ? (
            <span
              role={view.percent === null ? 'status' : undefined}
              data-problem={view.isBad || undefined}
              data-said=""
            >
              {view.text}
            </span>
          ) : null}
          {state?.opened && file !== 'wrong' ? <span>{t('versionThen')}</span> : null}
          <span role="status" data-problem={file === 'wrong' || undefined} data-said="">
            {file
              ? t(FILE_TEXT[file])
              : answer === 'failed'
                ? t('versionFailed')
                : answer === 'same' && !offer
                  ? t('versionSame')
                  : null}
          </span>
          {notOpened ? (
            <span role="status" data-problem="">
              {t('versionNotOpened')}
            </span>
          ) : null}
        </>
      }
    >
      <>
        {offer?.canCheck && state?.opened ? (
          <Button onClick={() => void checkDownloaded()}>{t('versionCheck')}</Button>
        ) : null}
        {view?.actions.map(({ label, press }) => (
          <Button key={label} onClick={press}>
            {t(label)}
          </Button>
        ))}
        {view ? null : offer ? (
          <Button onClick={() => void downloadVersion()}>{t('versionDownload')}</Button>
        ) : (
          <Button disabled={asking || !state} onClick={() => void ask()}>
            {t(asking ? 'versionAsking' : 'versionAsk')}
          </Button>
        )}
      </>
    </SettingRow>
  )
}

export function VersionSetting(): React.JSX.Element {
  const { t } = useText()
  const state = useVersion((all) => all.state)
  const [failed, setFailed] = useState(false)
  return (
    <SettingGroup title={t('setVersion')}>
      <NewestRow />
      <SettingRow
        symbol={BellRing}
        name={t('setNewVersion')}
        text={
          <>
            {t('setNewVersionText')}
            {failed ? (
              <span role="alert" data-problem="">
                {t('setNewVersionFailed')}
              </span>
            ) : null}
          </>
        }
        id="settings-new-version"
        on={state?.on ?? true}
        disabled={!state}
        onChange={(on) => void turnVersionNotice(on).then((done) => setFailed(!done))}
      />
    </SettingGroup>
  )
}
