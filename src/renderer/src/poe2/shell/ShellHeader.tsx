import { useText } from '../i18n/use-text'
import { Brand, BrandFace } from './Brand'
import { Icon } from './Icon'

/** Above the conversation: the app's name and what belongs to the whole app. */
export function ShellHeader(props: {
  /** The open tab, which narrow windows go back to. */
  tabLabel: string
  onBack: () => void
  onWindows: () => void
}): React.JSX.Element {
  const { t } = useText()
  return (
    <header className="brandbar">
      <button type="button" className="back" onClick={props.onBack}>
        <Icon name="undo" />
        {props.tabLabel}
      </button>
      <Brand />
      <BrandFace />
      <div className="icons">
        <button
          type="button"
          aria-label={t('winOpenPanel')}
          title={t('winOpenPanel')}
          onClick={props.onWindows}
        >
          <Icon name="secondScreen" />
        </button>
      </div>
    </header>
  )
}
