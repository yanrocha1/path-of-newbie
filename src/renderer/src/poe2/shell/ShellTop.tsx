import { useRef } from 'react'
import { ArrowDownToLine } from 'lucide-react'
import { useVersion } from '../app-version/version-store'
import { useText } from '../i18n/use-text'
import { useCharacterLine } from '../settings/character-line'
import { openSettings } from '../settings/settings-place'
import { TabBand } from './band/TabBand'
import { Brand, BrandFace } from './Brand'
import type { ShellTab, TabId } from './tabs'
import { useOverChat } from './use-over-chat'
import './shell.css'

/** Its notice waits for its turn after the others; this stays until the person updates. */
export function NewVersionSign(): React.JSX.Element | null {
  const { t } = useText()
  const offer = useVersion(({ state }) => (state?.on ? state.offer : null))
  return offer ? (
    <button
      type="button"
      className="new-version"
      title={t('versionOut', { version: offer.version })}
      onClick={() => openSettings('about')}
    >
      <ArrowDownToLine size={16} aria-hidden />
      <span>{t('versionNew')}</span>
    </button>
  ) : null
}

/** Over the picture of the screen, from side to side: the logo, the screens and who is playing. */
export function ShellTop(props: {
  tabs: readonly ShellTab[]
  tab: TabId
  onOpen: (tab: TabId) => void
}): React.JSX.Element {
  const { t } = useText()
  const line = useCharacterLine({ onlyKnown: true })
  const top = useRef<HTMLElement>(null)
  useOverChat(top)
  return (
    <header ref={top} className="shell-top">
      <Brand />
      <BrandFace />
      <TabBand {...props} />
      <NewVersionSign />
      <button
        type="button"
        className="who"
        title={t('setProfile')}
        onClick={() => openSettings('profile')}
      >
        {line || t('setProfile')}
      </button>
    </header>
  )
}
