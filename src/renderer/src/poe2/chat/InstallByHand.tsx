import { useState } from 'react'
import { AI_GUIDES } from '../ai/ai-guide'
import type { AiEntry } from '../ai/ai-registry'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon } from '../shell/Icon'
import { checkInstalled, useOnline } from './use-account'

/** An AI whose official program the app does not fetch: the person gets it from the company's page. */
export function InstallByHand(props: {
  ai: AiEntry
  /** Set when the one that is there is too old. */
  onReplaced?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai, onReplaced } = props
  const online = useOnline()
  const [look, setLook] = useState<'none' | 'looking' | 'missing'>('none')
  const { downloadFrom, installPage } = AI_GUIDES[ai.id]
  const check = (): void => {
    setLook('looking')
    onReplaced?.()
    checkInstalled(ai).then(
      (found) => setLook(found ? 'none' : 'missing'),
      (error: unknown) => {
        console.error('[poe2] the program was not looked for', error)
        setLook('missing')
      }
    )
  }
  return (
    <>
      <p>{t(downloadFrom)}</p>
      <button
        type="button"
        className="primary"
        disabled={!online}
        onClick={() => openOutside(installPage)}
      >
        <Icon name="openOutside" size={17} inherit />
        {t('openInstallPage')}
      </button>
      <button type="button" className="secondary" disabled={look === 'looking'} onClick={check}>
        {t(
          look === 'looking' ? 'lookingForConnector' : onReplaced ? 'alreadyUpdated' : 'installedIt'
        )}
      </button>
      {look === 'missing' ? <p role="status">{t('installNotFound', { ai: ai.name })}</p> : null}
    </>
  )
}
