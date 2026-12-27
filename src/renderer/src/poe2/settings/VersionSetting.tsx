import { useState } from 'react'
import { BellRing, PackageCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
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
import { OptionRow, RowIcon } from './rows'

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
    <OptionRow
      icon={<RowIcon icon={PackageCheck} />}
      label={
        offer
          ? t('versionOut', { version: offer.version })
          : t('versionYours', { version: POE2_APP_IDENTITY.version })
      }
      text={
        <>
          {offer
            ? notesFor(offer, language).map((note, index) => (
                <span key={index} className="block">
                  {note}
                </span>
              ))
            : null}
          {view?.percent == null ? null : (
            <span className="guide-progress mt-2 block">
              <progress aria-label={t('updateGet')} max={100} value={view.percent} />
            </span>
          )}
          {view?.text ? (
            <span
              role={view.percent === null ? 'status' : undefined}
              className={view.isBad ? 'mt-1 block text-destructive' : 'mt-1 block text-foreground'}
            >
              {view.text}
            </span>
          ) : null}
          {state?.opened && file !== 'wrong' ? (
            <span className="mt-1 block">{t('versionThen')}</span>
          ) : null}
          <span
            role="status"
            className={file === 'wrong' ? 'block text-destructive' : 'block text-foreground'}
          >
            {file
              ? t(FILE_TEXT[file])
              : answer === 'failed'
                ? t('versionFailed')
                : answer === 'same' && !offer
                  ? t('versionSame')
                  : null}
          </span>
          {notOpened ? (
            <span role="status" className="block text-destructive">
              {t('versionNotOpened')}
            </span>
          ) : null}
        </>
      }
    >
      <div className="flex flex-wrap justify-end gap-2">
        {offer?.canCheck && state?.opened ? (
          <Button variant="outline-strong" size="sm" onClick={() => void checkDownloaded()}>
            {t('versionCheck')}
          </Button>
        ) : null}
        {view?.actions.map(({ label, press }) => (
          <Button key={label} variant="outline-strong" size="sm" onClick={press}>
            {t(label)}
          </Button>
        ))}
        {view ? null : offer ? (
          <Button variant="outline-strong" size="sm" onClick={() => void downloadVersion()}>
            {t('versionDownload')}
          </Button>
        ) : (
          <Button
            variant="outline-strong"
            size="sm"
            disabled={asking || !state}
            onClick={() => void ask()}
          >
            {t(asking ? 'versionAsking' : 'versionAsk')}
          </Button>
        )}
      </div>
    </OptionRow>
  )
}

export function VersionSetting(): React.JSX.Element {
  const { t } = useText()
  const state = useVersion((all) => all.state)
  const [failed, setFailed] = useState(false)
  return (
    <SettingsGroup title={t('setVersion')}>
      <NewestRow />
      <OptionRow
        icon={<RowIcon icon={BellRing} />}
        label={t('setNewVersion')}
        htmlFor="settings-new-version"
        text={
          <>
            {t('setNewVersionText')}
            {failed ? (
              <span role="alert" className="mt-1 block text-destructive">
                {t('setNewVersionFailed')}
              </span>
            ) : null}
          </>
        }
      >
        <Switch
          id="settings-new-version"
          checked={state?.on ?? true}
          disabled={!state}
          onCheckedChange={(on) => void turnVersionNotice(on).then((done) => setFailed(!done))}
        />
      </OptionRow>
    </SettingsGroup>
  )
}
