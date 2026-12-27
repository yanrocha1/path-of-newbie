import { tradePage } from '../../../../shared/poe2/web'
import { useShownCharacter } from '../build/shown-character'
import { useText } from '../i18n/use-text'
import { IntroScreen, PanelRow, RuledTitle } from '../screens/Panel'
import { Icon } from '../shell/Icon'
import { useBrowser } from './browser-store'
import { GAME_PAGES, SHORTCUTS } from './game-pages'
import { openPage } from './open-page'
import { REFUSED_WORDS } from './page-trouble'

/** The first page is ours. It opens no site by itself. */
export function BrowserStart(): React.JSX.Element {
  const { t } = useText()
  const character = useShownCharacter()
  const refused = useBrowser((state) => state.refused)
  return (
    <IntroScreen
      art={character}
      label={t('web')}
      heading={t('webTitle')}
      text={t(refused ? REFUSED_WORDS[refused] : 'webText')}
    >
      <RuledTitle>{t('webShortcuts')}</RuledTitle>
      <div className="panel-grid web-shortcuts">
        {SHORTCUTS.map(({ page, icon, title, text }) => (
          <PanelRow
            key={page}
            icon={<Icon name={icon} size={26} />}
            title={t(title)}
            text={`${t(text)} · ${GAME_PAGES[page].name}`}
            end={tradePage(GAME_PAGES[page].url) ? 'openOutside' : 'arrow'}
            onPress={() => openPage(GAME_PAGES[page].url)}
          />
        ))}
      </div>
      <p className="muted web-login">
        <Icon name="locked" size={18} />
        {t('webLogin')}
      </p>
      <p className="muted">{t('webSpoilers')}</p>
    </IntroScreen>
  )
}
