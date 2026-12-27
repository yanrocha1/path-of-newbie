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
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { useAtlasOpen } from '../../atlas/atlas-data'
import { useText, type TextKey } from '../../i18n/use-text'
import { tabsShown } from '../../shell/tabs'
import { OptionRow, RowIcon } from '../rows'

function Keys({ keys }: { keys: readonly string[] }): React.JSX.Element {
  return (
    <span className="flex gap-1">
      {keys.map((key) => (
        <kbd
          key={key}
          className="min-w-7 rounded-md border border-border border-b-2 bg-background px-2 py-0.5 text-center font-sans text-xs text-foreground"
        >
          {key}
        </kbd>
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
    <OptionRow key={label} icon={<RowIcon icon={icon} />} label={t(label)}>
      <Keys keys={keys} />
    </OptionRow>
  ))
}

export function ShortcutsPage(): React.JSX.Element {
  const { t } = useText()
  const atlasOpen = useAtlasOpen()
  return (
    <>
      <SettingsGroup title={t('setInApp')}>
        <KeyRows shortcuts={APP_KEYS} />
      </SettingsGroup>
      <SettingsGroup title={t('keyTabs')}>
        {tabsShown(atlasOpen).map((tab, index) => (
          <OptionRow key={tab.id} icon={<RowIcon icon={LayoutPanelTop} />} label={t(tab.label)}>
            <Keys keys={['Ctrl', String(index + 1)]} />
          </OptionRow>
        ))}
      </SettingsGroup>
      <SettingsGroup title={t('keyWeb')}>
        <KeyRows shortcuts={WEB_KEYS} />
      </SettingsGroup>
    </>
  )
}
