import { useState } from 'react'
import { Store } from 'lucide-react'
import { useText } from '../../i18n/use-text'
import { backToNotice } from '../../session-help/back-to-notice'
import { useLastNotices } from '../../session-help/last-notices'
import { noticeTime } from '../../session-help/notice-time'
import { askHelp, useSessionHelp } from '../../session-help/session-help-store'
import { SettingGroup, SettingNote, SettingOpen, SettingRow } from '../../system/Settings'

export function NoticesPage(): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const notices = useLastNotices((all) => all.notices)
  const vendors = useSessionHelp(({ state }) => state?.vendors)
  const [failed, setFailed] = useState(false)
  return (
    <>
      <SettingGroup title={t('noticesLast')}>
        {notices.length === 0 ? (
          <SettingNote>{t('noticesNone')}</SettingNote>
        ) : (
          notices.map(({ kind, title, at }) => (
            <SettingOpen
              key={`${kind} ${title}`}
              name={title}
              label={t('noticesOpen', { title })}
              end={<time dateTime={new Date(at).toISOString()}>{noticeTime(at, texts)}</time>}
              onOpen={() => backToNotice(kind)}
            />
          ))
        )}
      </SettingGroup>
      <SettingGroup title={t('noticesReminders')}>
        <SettingRow
          symbol={Store}
          name={t('setVendors')}
          text={
            <>
              {t('setVendorsText')}
              {failed ? (
                <span role="alert" data-problem="">
                  {t('sessionHelpFailed')}
                </span>
              ) : null}
            </>
          }
          id="settings-vendors"
          on={vendors?.on ?? false}
          disabled={!vendors}
          onChange={(on) =>
            void askHelp((api) => api.setVendors(on)).then((done) => setFailed(!done))
          }
        />
      </SettingGroup>
    </>
  )
}
