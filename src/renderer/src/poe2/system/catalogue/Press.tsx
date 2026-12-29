import { useState } from 'react'
import { Block } from '../Block'
import { Button, IconButton } from '../Button'
import { Choice } from '../Choice'
import { Field } from '../Field'
import { MoreMenu } from '../MoreMenu'
import { NameTip } from '../NameTip'
import { Pick } from '../Pick'
import { SetMark } from '../SetMark'
import { Switch } from '../Switch'
import { Tabs } from '../Tabs'
import { States, useSay } from './Sheet'

const LOOKS = [
  { pt: 'parado', en: 'at rest', props: {} },
  { pt: 'mouse em cima', en: 'under the mouse', props: { 'data-look': 'hover' } },
  { pt: 'apertado', en: 'pressed', props: { 'data-look': 'press' } },
  { pt: 'foco do teclado', en: 'keyboard focus', props: { 'data-look': 'focus' } },
  { pt: 'desligado', en: 'off', props: { disabled: true } },
  { pt: 'esperando', en: 'waiting', props: { waiting: true } }
] as const

const nothing = (): void => {}

export function Press(): React.JSX.Element {
  const say = useSay()
  const [set, setSet] = useState<1 | 2>(1)
  const states = (
    piece: (look: (typeof LOOKS)[number]['props']) => React.ReactNode
  ): React.JSX.Element => (
    <States
      states={LOOKS.map(({ pt, en, props }) => ({ name: say(pt, en), piece: piece(props) }))}
    />
  )
  const sets = [1, 2].map((value) => ({
    value: value as 1 | 2,
    name: `${say('Conjunto', 'Set')} ${value}`,
    mark: <SetMark set={value as 1 | 2} />
  }))
  return (
    <div className="cat-columns">
      <div>
        <Block
          title={say('Botão principal', 'Main button')}
          aside={say('uma vez por tela', 'once in a screen')}
        >
          {states((look) => (
            <Button kind="main" {...look}>
              {say('Ver preço', 'See price')}
            </Button>
          ))}
        </Block>
        <Block title={say('Botão comum', 'Plain button')}>
          {states((look) => (
            <Button {...look}>{say('Objetivo', 'Goal')}</Button>
          ))}
        </Block>
        <Block title={say('Botão de palavra', 'Word button')}>
          {states((look) => (
            <Button kind="word" {...look}>
              {say('Mostrar onde', 'Show where')}
            </Button>
          ))}
        </Block>
        <Block
          title={say('Três pontos', 'Three dots')}
          aside={say('o que se usa pouco', 'what is seldom used')}
        >
          <MoreMenu
            name={say('Mais', 'More')}
            items={[
              { symbol: 'copy', name: say('Copiar', 'Copy'), onPress: nothing },
              { symbol: 'book', name: say('Abrir', 'Open'), onPress: nothing }
            ]}
          />
        </Block>
        <Block
          title={say('Botão de símbolo', 'Symbol button')}
          aside={say('sempre com dica', 'always with its name')}
        >
          {states((look) => (
            <IconButton symbol="copy" name={say('Copiar', 'Copy')} raised {...look} />
          ))}
        </Block>
        <Block title={say('Chave', 'Switch')}>
          {states((look) => (
            <span className="cat-pair">
              <Switch name={say('Som', 'Sound')} on onChange={nothing} {...look} />
              <Switch name={say('Som', 'Sound')} on={false} onChange={nothing} {...look} />
            </span>
          ))}
        </Block>
      </div>
      <div>
        <Block title={say('Abas', 'Tabs')}>
          <Tabs
            label={say('Telas', 'Screens')}
            open="playing"
            onOpen={nothing}
            tabs={[
              { id: 'playing', name: say('Jogando', 'Playing'), symbol: 'playing' },
              { id: 'build', name: 'Build', symbol: 'build', 'data-look': 'hover' },
              { id: 'tree', name: say('Árvore', 'Tree'), symbol: 'tree', 'data-look': 'focus' },
              { id: 'one', name: say('Já feito', 'Done'), done: true },
              { id: 'off', name: say('Desligada', 'Off'), disabled: true }
            ]}
          />
        </Block>
        <Block title={say('Escolha', 'Choice')}>
          <div className="cat-stack">
            <Choice label={say('Conjunto', 'Set')} options={sets} value={set} onChange={setSet} />
            <div className="cat-pair">
              <Choice
                label={say('Só os sinais', 'Only the marks')}
                options={sets}
                value={set}
                onChange={setSet}
                marksOnly
              />
              <NameTip
                name={say('A dica fica assim', 'The name shows like this')}
                side="right"
                open
              >
                <IconButton symbol="find" name={say('Procurar', 'Search')} />
              </NameTip>
            </div>
            <Choice
              label={say('Como mostrar', 'How to show')}
              value="road"
              onChange={nothing}
              options={[
                { value: 'road', name: say('Estrada', 'Road') },
                { value: 'list', name: say('Mouse', 'Mouse'), 'data-look': 'hover' },
                { value: 'press', name: say('Apertado', 'Pressed'), 'data-look': 'press' },
                { value: 'focus', name: say('Foco', 'Focus'), 'data-look': 'focus' },
                { value: 'off', name: say('Desligada', 'Off'), disabled: true }
              ]}
            />
          </div>
        </Block>
        <Block title={say('Campo', 'Field')}>
          <div className="cat-two">
            <Field
              label={say('Parado', 'At rest')}
              symbol="find"
              placeholder={say('Procurar um ponto', 'Search a point')}
            />
            <Field
              label={say('Foco do teclado', 'Keyboard focus')}
              data-look="focus"
              defaultValue="Fire"
            />
            <Field
              label={say('Com problema', 'With a problem')}
              defaultValue="guia-de-exemplo"
              problem={say('Falta o começo: https://', 'The start is missing: https://')}
            />
            <Field label={say('Esperando', 'Waiting')} defaultValue="Hollow Song" waiting />
            <Field
              label={say('Mouse em cima', 'Under the mouse')}
              data-look="hover"
              defaultValue="Voidbound"
            />
            <Field
              label={say('Desligado', 'Off')}
              disabled
              defaultValue={say('Abra o jogo antes', 'Open the game first')}
            />
          </div>
        </Block>
        <Block title={say('Escolha fechada', 'Closed choice')}>
          <span className="cat-pair">
            <Pick
              label={say('Idioma', 'Language')}
              value="pt"
              onChange={nothing}
              options={[
                { value: 'pt', name: 'Português (Brasil)' },
                { value: 'en', name: 'English' }
              ]}
            />
            <Pick
              label={say('Foco', 'Focus')}
              value="a"
              data-look="focus"
              onChange={nothing}
              options={[{ value: 'a', name: say('Foco', 'Focus') }]}
            />
            <Pick
              label={say('Desligada', 'Off')}
              value="a"
              disabled
              onChange={nothing}
              options={[{ value: 'a', name: say('Desligada', 'Off') }]}
            />
          </span>
        </Block>
      </div>
    </div>
  )
}
