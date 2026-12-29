import {
  ArrowLeftRight,
  ArrowUpToLine,
  LayoutPanelTop,
  MessageSquareText,
  Plus,
  RotateCw,
  Search,
  Settings,
  Type,
  X,
  type LucideIcon
} from 'lucide-react'
import { useAtlasOpen } from '../../atlas/atlas-data'
import { useText, type TextKey } from '../../i18n/use-text'
import { tabsShown } from '../../shell/tabs'
import { SettingGroup, SettingRow } from '../../system/Settings'

function Keys({ keys }: { keys: readonly string[] }): React.JSX.Element {
  return (
    <span className="settings-keys">
      {keys.map((key) => (
        <kbd key={key}>{key}</kbd>
      ))}
    </span>
  )
}

type Shortcut = { label: TextKey; icon: LucideIcon; keys: readonly string[] }

const APP_KEYS: readonly Shortcut[] = [
  { label: 'keyAsk', icon: MessageSquareText, keys: ['Ctrl', 'L'] },
  { label: 'keyFindInChat', icon: Search, keys: ['Ctrl', 'F'] },
  { label: 'keyText', icon: Type, keys: ['Ctrl', '+', '−', '0'] },
  { label: 'keySettings', icon: Settings, keys: ['Ctrl', ','] },
  { label: 'keyClose', icon: ArrowUpToLine, keys: ['Esc'] }
]

const WEB_KEYS: readonly Shortcut[] = [
  { label: 'newPage', icon: Plus, keys: ['Ctrl', 'T'] },
  { label: 'keyClosePage', icon: X, keys: ['Ctrl', 'W'] },
  { label: 'findInPage', icon: Search, keys: ['Ctrl', 'F'] },
  { label: 'reloadPage', icon: RotateCw, keys: ['Ctrl', 'R'] },
  { label: 'keyBackForward', icon: ArrowLeftRight, keys: ['Alt', '←', '→'] }
]

function KeyRows({ shortcuts }: { shortcuts: readonly Shortcut[] }): React.JSX.Element[] {
  const { t } = useText()
  return shortcuts.map(({ label, icon, keys }) => (
    <SettingRow key={label} symbol={icon} name={t(label)}>
      <Keys keys={keys} />
    </SettingRow>
  ))
}

export function ShortcutsPage(): React.JSX.Element {
  const { t } = useText()
  const atlasOpen = useAtlasOpen()
  return (
    <>
      <SettingGroup title={t('setInApp')}>
        <KeyRows shortcuts={APP_KEYS} />
      </SettingGroup>
      <SettingGroup title={t('keyTabs')}>
        {tabsShown(atlasOpen).map((tab, index) => (
          <SettingRow key={tab.id} symbol={LayoutPanelTop} name={t(tab.label)}>
            <Keys keys={['Ctrl', String(index + 1)]} />
          </SettingRow>
        ))}
      </SettingGroup>
      <SettingGroup title={t('keyWeb')}>
        <KeyRows shortcuts={WEB_KEYS} />
      </SettingGroup>
    </>
  )
}
