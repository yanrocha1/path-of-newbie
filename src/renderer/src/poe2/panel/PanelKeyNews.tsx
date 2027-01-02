import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { textsIn } from '../i18n/texts'

/** Said once, in the first game after the update. */
export function PanelKeyNews({ language, shortcut }: GlanceView): React.JSX.Element {
  const { t } = textsIn(language)
  return (
    <div className="poe2 panel-news" role="status" lang={language === 'pt' ? 'pt-BR' : 'en'}>
      <h1>{t('panelKeyNews', { keys: shortcut })}</h1>
      <p>{t('panelKeyNewsText')}</p>
    </div>
  )
}
