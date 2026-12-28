import { Block } from '../Block'
import { Button } from '../Button'
import { Leather } from '../Leather'
import { AmountStrip, Progress } from '../Numbers'
import { PicturePlace } from '../PicturePlace'
import { PieceBoard } from '../PieceBoard'
import { ScreenTitle } from '../ScreenTitle'
import { Tabs } from '../Tabs'
import { useAmounts } from './Numbers'
import { ExampleBar, ExampleChat } from './People'
import { SetChoice, WORN } from './Pieces'
import { useSay } from './Sheet'

/** The pieces together, as they meet in a screen. Not a screen of the app. */
export function Whole(): React.JSX.Element {
  const say = useSay()
  return (
    <div className="cat-whole">
      <div className="cat-chat">
        <ExampleBar open="one" />
        <ExampleChat />
      </div>
      <div className="cat-screen">
        <PicturePlace side="right" />
        <Tabs
          label={say('Telas', 'Screens')}
          open="playing"
          onOpen={() => {}}
          tabs={[
            { id: 'playing', name: say('Jogando', 'Playing'), symbol: 'playing' },
            { id: 'build', name: 'Build', symbol: 'build' },
            { id: 'tree', name: say('Árvore', 'Tree'), symbol: 'tree' }
          ]}
        />
        <div className="cat-screen-top">
          <ScreenTitle
            above={say('Próximo ponto', 'Next point')}
            title="Breath"
            ember="of Fire"
            long
            overPicture
          >
            <p>15% increased Fire Damage</p>
            <div className="cat-actions">
              <Button kind="main">{say('Mostrar na árvore', 'Show in the tree')}</Button>
              <Button kind="word">{say('Outro ponto', 'Another point')}</Button>
            </div>
            <Progress
              done={say('53 pontos', '53 points')}
              missing={say('faltam 13', '13 missing')}
              value={53}
              of={66}
            />
          </ScreenTitle>
          <Leather label={say('Você usa', 'You wear')}>
            <header className="cat-title">
              <h2>{say('Você usa', 'You wear')}</h2>
              <SetChoice />
            </header>
            <PieceBoard label={say('Você usa', 'You wear')} pieces={WORN} />
          </Leather>
        </div>
        <Block>
          <AmountStrip label={say('Números do personagem', 'Numbers')} amounts={useAmounts()} />
        </Block>
      </div>
    </div>
  )
}
