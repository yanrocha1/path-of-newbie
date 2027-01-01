import { useState } from 'react'
import { useText } from '../../i18n/use-text'
import { SETTINGS_GROUPS, SETTINGS_PAGES } from '../../settings/settings-pages'
import type { SettingsPageId } from '../../settings/settings-place'
import { Block } from '../Block'
import { Bot, BOT_LOOKS } from '../Bot'
import { Button, IconButton } from '../Button'
import { Bubble, ChatColumn, WriteBox } from '../Chat'
import { Field } from '../Field'
import { BotButton, LeftBar } from '../LeftBar'
import { Pick } from '../Pick'
import { SettingGroup, SettingRow } from '../Settings'
import { SideMenu, WindowFrame } from '../WindowFrame'
import { States, useSay } from './Sheet'

const nothing = (): void => {}

export function ExampleChat(): React.JSX.Element {
  const say = useSay()
  const [words, setWords] = useState('')
  const name = say('Meu bot', 'My bot')
  return (
    <ChatColumn
      name={name}
      onClose={nothing}
      tools={<IconButton symbol="note" name={say('Anotações', 'Notes')} />}
      write={
        <WriteBox
          label={say('Pergunte ao seu bot', 'Ask your bot')}
          value={words}
          onChange={setWords}
          onSend={() => setWords('')}
          tools={<IconButton symbol="attach" name={say('Anexar', 'Attach')} tip="top" />}
        />
      }
    >
      <Bubble>{say('O que eu faço agora?', 'What do I do now?')}</Bubble>
      <Bubble from={name}>
        <p>
          {say('Coloque o próximo ponto em ', 'Put the next point in ')}
          <b>Breath of Fire</b>.
        </p>
        <p>
          {say(
            'Frio já está no limite. Suba fogo agora: troque o elmo ou o segundo anel.',
            'Cold is at its limit. Raise fire now: change the helmet or the second ring.'
          )}
        </p>
      </Bubble>
      <Bubble>{say('Qual primeiro?', 'Which one first?')}</Bubble>
      <Bubble from={name}>{say('O anel. Custa menos.', 'The ring. It costs less.')}</Bubble>
    </ChatColumn>
  )
}

export function ExampleBar(props: { alone?: boolean; open?: string }): React.JSX.Element {
  const say = useSay()
  const bots = [
    { id: 'one', look: 'candle', name: say('Meu bot', 'My bot') },
    { id: 'two', look: 'stone', name: say('Bot da loja', 'Shop bot') }
  ] as const
  return (
    <LeftBar
      bots={props.alone ? [] : bots}
      open={props.open ?? null}
      onOpen={nothing}
      add={{ name: say('Criar um bot', 'Create a bot'), onPress: nothing }}
      onReport={nothing}
      onSettings={nothing}
    />
  )
}

export function People(): React.JSX.Element {
  const say = useSay()
  const [hidden, setHidden] = useState(true)
  const [page, setPage] = useState<SettingsPageId>('general')
  const { t } = useText()
  const name = say('Meu bot', 'My bot')
  const bot = { look: 'candle', name, onPress: nothing } as const
  return (
    <div className="cat-people">
      <div className="cat-bars">
        <div>
          <ExampleBar open="one" />
        </div>
        <div>
          <ExampleBar alone />
        </div>
      </div>
      <div className="cat-chat">
        <ExampleChat />
      </div>
      <div>
        <Block
          title={say('Os oito bots', 'The eight bots')}
          aside={say('quem dá o nome é a pessoa', 'the person gives the name')}
        >
          <div className="cat-bots">
            {BOT_LOOKS.map((look) => (
              <button key={look} type="button">
                <Bot look={look} size={96} />
                <Bot look={look} size={40} silent />
              </button>
            ))}
          </div>
        </Block>
        <Block title={say('Bot na barra', 'Bot in the bar')}>
          <States
            states={[
              { name: say('parado', 'at rest'), piece: <BotButton {...bot} /> },
              {
                name: say('mouse em cima', 'under the mouse'),
                piece: <BotButton {...bot} data-look="hover" />
              },
              { name: say('foco', 'focus'), piece: <BotButton {...bot} data-look="focus" /> },
              { name: say('aberto', 'open'), piece: <BotButton {...bot} open /> },
              { name: say('respondendo', 'answering'), piece: <BotButton {...bot} answering /> },
              { name: say('desligado', 'off'), piece: <BotButton {...bot} disabled /> }
            ]}
          />
        </Block>
        <div className="cat-window">
          <WindowFrame
            above={say('Ajustes', 'Settings')}
            title={t(SETTINGS_PAGES.find(({ id }) => id === page)?.title ?? 'settings')}
            onClose={nothing}
            menu={
              <SideMenu
                label={say('Ajustes', 'Settings')}
                open={page}
                onOpen={setPage}
                search={
                  <Field
                    label={say('Buscar nos ajustes', 'Search the settings')}
                    labelHidden
                    symbol="find"
                    placeholder={say('Buscar', 'Search')}
                  />
                }
                groups={SETTINGS_GROUPS.map((group) => ({
                  name: t(group.title),
                  pages: group.pages.map(({ id, title, icon }) => ({
                    id,
                    name: t(title),
                    symbol: icon
                  }))
                }))}
              />
            }
          >
            <p>{say('Idioma, spoilers e segunda tela.', 'Language, spoilers, second screen.')}</p>
            <SettingGroup>
              <SettingRow
                symbol="flag"
                name={say('Recursos enquanto você joga', 'Features while you play')}
                text={say('O que ajuda enquanto você joga.', 'What helps while you play.')}
              >
                <Button>{say('Abrir', 'Open')}</Button>
              </SettingRow>
            </SettingGroup>
            <SettingGroup title={say('No app', 'In the app')}>
              <SettingRow
                symbol="chat"
                name={say('Idioma', 'Language')}
                text={say('Vale para o app e para a IA.', 'For the app and the AI.')}
              >
                <Pick
                  label={say('Idioma', 'Language')}
                  value="pt"
                  onChange={nothing}
                  options={[
                    { value: 'pt', name: 'Português (Brasil)' },
                    { value: 'en', name: 'English' }
                  ]}
                />
              </SettingRow>
              <SettingRow
                symbol="locked"
                name={say('Esconder spoilers', 'Hide spoilers')}
                text={say('Sem nomes de chefes nem lugares.', 'No names of bosses or places.')}
                on={hidden}
                onChange={setHidden}
              />
              <SettingRow
                symbol="flag"
                name={say('Já terminei a campanha', 'I finished the campaign')}
                on={false}
                onChange={nothing}
              />
            </SettingGroup>
          </WindowFrame>
        </div>
      </div>
    </div>
  )
}
