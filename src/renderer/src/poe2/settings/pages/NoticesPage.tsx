import { useState } from 'react'
import { ChevronRight, Store } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import {
  SETTINGS_GROUP_ROW_BLEED_CLASS,
  SettingsGroup
} from '@/components/settings/section-layout/SettingsGroup'
import { cn } from '@/lib/class-names'
import { useText } from '../../i18n/use-text'
import { backToNotice } from '../../session-help/back-to-notice'
import { useLastNotices } from '../../session-help/last-notices'
import { noticeTime } from '../../session-help/notice-time'
import { askHelp, useSessionHelp } from '../../session-help/session-help-store'
import { OptionRow, RowIcon } from '../rows'

export function NoticesPage(): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const notices = useLastNotices((all) => all.notices)
  const vendors = useSessionHelp(({ state }) => state?.vendors)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <SettingsGroup title={t('noticesLast')}>
        {notices.length === 0 ? (
          <p data-settings-row="" className="py-4 text-sm text-muted-foreground">
            {t('noticesNone')}
          </p>
        ) : (
          notices.map(({ kind, title, at }) => (
            <button
              key={`${kind} ${title}`}
              type="button"
              data-settings-row=""
              aria-label={t('noticesOpen', { title })}
              className={cn(
                SETTINGS_GROUP_ROW_BLEED_CLASS,
                'flex w-[calc(100%+2.5rem)] cursor-pointer items-center gap-3.5 py-2.5 text-left text-sm transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:bg-foreground/10'
              )}
              onClick={() => backToNotice(kind)}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
              <time
                dateTime={new Date(at).toISOString()}
                className="shrink-0 text-settings-detail text-muted-foreground tabular-nums"
              >
                {noticeTime(at, texts)}
              </time>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </button>
          ))
        )}
      </SettingsGroup>
      <SettingsGroup title={t('noticesReminders')}>
        <OptionRow
          icon={<RowIcon icon={Store} />}
          label={t('setVendors')}
          htmlFor="settings-vendors"
          text={
            <>
              {t('setVendorsText')}
              {failed ? (
                <span role="alert" className="mt-1 block text-destructive">
                  {t('sessionHelpFailed')}
                </span>
              ) : null}
            </>
          }
        >
          <Switch
            id="settings-vendors"
            checked={vendors?.on ?? false}
            disabled={!vendors}
            onCheckedChange={(on) =>
              void askHelp((api) => api.setVendors(on)).then((done) => setFailed(!done))
            }
          />
        </OptionRow>
      </SettingsGroup>
    </>
  )
}
