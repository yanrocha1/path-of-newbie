import { useState } from 'react'
import { Bug, ChevronRight, FileText, Gamepad2, Lock, ShieldCheck } from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { cn } from '@/lib/class-names'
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
import { OptionRow, RowIcon } from '../rows'
import { TermsOfUse } from '../TermsOfUse'
import { VersionSetting } from '../VersionSetting'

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
    <div data-settings-row="" className="py-0.5">
      <button
        type="button"
        aria-expanded={open}
        className="-mx-2.5 flex w-[calc(100%+1.25rem)] cursor-pointer items-center gap-3.5 rounded-md px-2.5 py-2 text-left outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-foreground/10"
        onClick={() => setOpen(!open)}
      >
        <RowIcon icon={FileText} />
        <span className="flex-1">
          <span className="block text-sm font-medium">{props.name}</span>
          <span className="block text-settings-detail text-muted-foreground">{props.what}</span>
        </span>
        <ChevronRight
          className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-90')}
          aria-hidden
        />
      </button>
      {open ? (
        <pre className="scrollbar-sleek mb-3 max-h-60 overflow-auto rounded-md border border-border bg-background p-3 font-sans text-xs whitespace-pre-wrap text-muted-foreground select-text">
          {props.text}
        </pre>
      ) : null}
    </div>
  )
}

export function AboutPage(): React.JSX.Element {
  const { t, l } = useText()
  const { open } = useDialog()
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-3">
        <div className="poe2 settings-inset">
          <Brand />
        </div>
        <span className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <Button
            variant="link"
            size="sm"
            onClick={() => open({ title: t('termsOfUse'), body: <TermsOfUse /> })}
          >
            {t('termsOfUse')}
          </Button>
          {t('appVersion', { version: POE2_APP_IDENTITY.version })}
        </span>
      </div>
      <VersionSetting />
      <SettingsGroup title={t('aboutHelp')}>
        <OptionRow
          icon={<RowIcon icon={Bug} />}
          label={t('aboutBroke')}
          text={l(REPORT_TEXT.private)}
        >
          <ReportProblemButton
            className={cn(
              'settings-report',
              buttonVariants({ variant: 'outline-strong', size: 'sm' })
            )}
          />
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('aboutNotices')}>
        <OptionRow
          icon={<RowIcon icon={Gamepad2} />}
          label={t('gameNotice')}
          text={t('gameNoticeText', { app: POE2_APP_IDENTITY.displayName })}
        />
        <OptionRow
          icon={<RowIcon icon={Lock} />}
          label={t('passwordTitle')}
          text={t('passwordText')}
        />
        <OptionRow
          icon={<RowIcon icon={ShieldCheck} />}
          label={t('youDecide')}
          text={t('youDecideText')}
        />
      </SettingsGroup>
      <SettingsGroup title={t('setLicenses')} description={t('licensesText')}>
        {LICENSES.map((license) => (
          <License key={license.name} {...license} what={t(license.what)} />
        ))}
      </SettingsGroup>
    </>
  )
}
