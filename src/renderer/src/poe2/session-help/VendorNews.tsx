import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { slotList } from './help-words'
import { askHelp, useSessionHelp } from './session-help-store'

/** A level came with much better pieces for what the build still looks for. */
export function VendorNews(): React.JSX.Element | null {
  const text = useText()
  const { t } = text
  const reminder = useSessionHelp(({ state }) => state?.vendors.reminder ?? null)
  if (!reminder) {
    return null
  }
  const title = t('vendorTitle', { n: reminder.level })
  return (
    <div className="panel-notice">
      <section className="status-notice" aria-label={title}>
        <Icon name="shop" size={32} />
        <div>
          <h2>{title}</h2>
          {t('vendorText', { slots: slotList(text, reminder.slots) })}
        </div>
        <div className="campaign-answers">
          <button
            type="button"
            className="secondary"
            onClick={() => void askHelp((api) => api.seen('vendors'))}
          >
            {t('vendorDone')}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => void askHelp((api) => api.setVendors(false))}
          >
            {t('vendorNever')}
          </button>
        </div>
      </section>
    </div>
  )
}
