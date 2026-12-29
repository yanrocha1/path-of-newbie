import { useState } from 'react'
import { Bug, FileText, Gamepad2, Image, Lock, ShieldCheck } from 'lucide-react'
import ourLicense from '../../../../../../LICENSE?raw'
import pobLicense from '../../../../../../resources/pob-engine/pob/LICENSE.md?raw'
import exiledExchangeLicense from '../../assets/Exiled-Exchange-2-MIT.txt?raw'
import interLicense from '../../assets/Inter-OFL.txt?raw'
import loraLicense from '../../assets/Lora-OFL.txt?raw'
import { POE2_APP_IDENTITY } from '../../../../../shared/poe2/app-identity'
import { useText, type TextKey } from '../../i18n/use-text'
import { ReportProblemButton } from '../../report/ReportProblemButton'
import { REPORT_TEXT } from '../../report/report-words'
import { Brand } from '../../shell/Brand'
import { useDialog } from '../../shell/dialog'
import { TermsOfUse } from '../TermsOfUse'
import { VersionSetting } from '../VersionSetting'
import { Button } from '../../system/Button'
import { SettingGroup, SettingNote, SettingOpen, SettingRow } from '../../system/Settings'

const LICENSES: readonly { name: string; what: TextKey; text: string }[] = [
  { name: POE2_APP_IDENTITY.displayName, what: 'licOurs', text: ourLicense },
  { name: 'Orca', what: 'licOrca', text: ourLicense },
  { name: 'Path of Building', what: 'licPob', text: pobLicense },
  { name: 'Exiled Exchange 2', what: 'licPictures', text: exiledExchangeLicense },
  { name: 'Inter', what: 'licFont', text: interLicense },
  { name: 'Lora', what: 'licFont', text: loraLicense }
]

function License(props: { name: string; what: string; text: string }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <SettingOpen
        symbol={FileText}
        name={props.name}
        text={props.what}
        expanded={open}
        onOpen={() => setOpen(!open)}
      />
      {open ? (
        <SettingNote>
          <pre className="settings-license">{props.text}</pre>
        </SettingNote>
      ) : null}
    </>
  )
}

export function AboutPage(): React.JSX.Element {
  const { t, l } = useText()
  const { open } = useDialog()
  return (
    <>
      <div className="settings-brand">
        <Brand />
        <span>
          <Button
            kind="word"
            onClick={() => open({ title: t('termsOfUse'), body: <TermsOfUse /> })}
          >
            {t('termsOfUse')}
          </Button>
          {t('appVersion', { version: POE2_APP_IDENTITY.version })}
        </span>
      </div>
      <VersionSetting />
      <SettingGroup title={t('aboutHelp')}>
        <SettingRow symbol={Bug} name={t('aboutBroke')} text={l(REPORT_TEXT.private)}>
          <ReportProblemButton className="settings-report" />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={t('aboutNotices')}>
        <SettingRow
          symbol={Gamepad2}
          name={t('gameNotice')}
          text={t('gameNoticeText', { app: POE2_APP_IDENTITY.displayName })}
        />
        <SettingRow symbol={Image} name={t('picturesFrom')} text={t('picturesFromText')} />
        <SettingRow symbol={Lock} name={t('passwordTitle')} text={t('passwordText')} />
        <SettingRow symbol={ShieldCheck} name={t('youDecide')} text={t('youDecideText')} />
      </SettingGroup>
      <SettingGroup title={t('setLicenses')} about={t('licensesText')}>
        {LICENSES.map((license) => (
          <License key={license.name} {...license} what={t(license.what)} />
        ))}
      </SettingGroup>
    </>
  )
}
