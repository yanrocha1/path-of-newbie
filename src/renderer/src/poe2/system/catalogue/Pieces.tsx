// Read from the reference: a painting enters the app with its screen.
import forge from '../../../../../../docs/path-of-newbie/visual/novo/pinturas/forja.webp'
import { useState } from 'react'
import { ItemImage, type ImageName } from '../../shell/item-images'
import { PlaceSilhouette } from '../../shell/PieceFigure'
import { AmountStrip } from '../Numbers'
import { Block } from '../Block'
import { Button } from '../Button'
import { Choice } from '../Choice'
import { CompareLines, SideBySide } from '../Compare'
import { CopiedCard } from '../CopiedCard'
import { Leather } from '../Leather'
import { PicturePlace } from '../PicturePlace'
import { ScreenTitle } from '../ScreenTitle'
import { PieceBoard, WornOrGoal, type BoardPiece, type Whose } from '../PieceBoard'
import { PieceFrame, type PieceFrameProps } from '../PieceFrame'
import { PointHead, PointOptions } from '../PointColumn'
import { SetMark } from '../SetMark'
import { useAmounts, useLines } from './Numbers'
import { useSay } from './Sheet'

const nothing = (): void => {}
const piece = (
  slot: BoardPiece['slot'],
  image: ImageName,
  more: Partial<PieceFrameProps> = {}
): BoardPiece => ({
  slot,
  name: image.replaceAll('_', ' '),
  picture: <ItemImage name={image} />,
  onPress: nothing,
  ...more
})

export const WORN: readonly BoardPiece[] = [
  piece('weapon', 'Attuned_Wand', { state: 'swap', dark: true }),
  piece('helmet', 'Magus_Tiara', { state: 'swap' }),
  piece('amulet', 'Solar_Amulet'),
  piece('offhand', 'Oracular_Focus'),
  piece('body', 'Vile_Robe', { state: 'swap' }),
  piece('ring1', 'Sapphire_Ring'),
  piece('gloves', 'Adorned_Gloves', { dark: true }),
  piece('belt', 'Fine_Belt', { dark: true }),
  piece('ring2', 'Sapphire_Ring', { state: 'swap' }),
  piece('boots', 'Elaborate_Sandals', { state: 'swap' })
]

const GOAL: readonly BoardPiece[] = [
  piece('weapon', 'Attuned_Wand', { state: 'new', dark: true }),
  piece('helmet', 'Magus_Tiara', { state: 'new' }),
  piece('amulet', 'Solar_Amulet', { state: 'have' }),
  piece('offhand', 'Oracular_Focus', { state: 'have' }),
  piece('body', 'Altar_Robe', { state: 'new', dark: true }),
  piece('ring1', 'Sapphire_Ring', { state: 'have' }),
  piece('gloves', 'Adorned_Gloves', { state: 'have', dark: true }),
  piece('belt', 'Fine_Belt', { state: 'have', dark: true }),
  piece('ring2', 'Amethyst_Ring', { state: 'new' }),
  piece('boots', 'Elaborate_Sandals', { state: 'new' })
]

export function SetChoice(): React.JSX.Element {
  const say = useSay()
  const [set, setSet] = useState<1 | 2>(1)
  return (
    <Choice
      label={say('Conjunto', 'Set')}
      value={set}
      onChange={setSet}
      marksOnly
      options={[
        { value: 1, name: say('Conjunto 1', 'Set 1'), mark: <SetMark set={1} /> },
        { value: 2, name: say('Conjunto 2', 'Set 2'), mark: <SetMark set={2} /> }
      ]}
    />
  )
}

function Board(props: { start: Whose }): React.JSX.Element {
  const say = useSay()
  const [whose, setWhose] = useState(props.start)
  const goal = whose === 'goal'
  const pieces = (goal ? GOAL : WORN).map((one) => ({ ...one, chosen: one.slot === 'weapon' }))
  return (
    <WornOrGoal
      whose={whose}
      onWhose={setWhose}
      title={
        goal
          ? say('O que a build pede', 'What the build asks for')
          : say('O que você usa agora', 'What you wear now')
      }
      counts={
        goal
          ? {
              swap: say('5 você ainda não tem', '5 you do not have yet'),
              stay: say('5 já são suas', '5 are yours')
            }
          : {
              swap: say('5 para trocar', '5 to swap'),
              stay: say('5 ficam como estão', '5 stay as they are')
            }
      }
      pieces={pieces}
      sets={<SetChoice />}
    />
  )
}

/** The pieces in their two states, and the comparison of the chosen one, as in the Build. */
export function Pieces(): React.JSX.Element {
  const say = useSay()
  const amounts = useAmounts()
  return (
    <div className="cat-build">
      <div>
        <Block>
          <AmountStrip label={say('Seus números', 'Your numbers')} amounts={amounts} />
        </Block>
        <Board start="worn" />
        <AmountStrip
          goal
          label={say('Números da build', 'Numbers of the build')}
          amounts={amounts.map(({ name, symbol, value }) => ({
            name,
            symbol,
            value: value.endsWith('%') ? '75%' : value.replace(/^./, '9'),
            note: say(`hoje ${value}`, `today ${value}`)
          }))}
        />
        <Board start="goal" />
      </div>
      <Leather label={say('Comparação da peça', 'Comparison of the piece')}>
        <SideBySide
          label={say('O que muda', 'What changes')}
          before={{
            from: say('Você usa', 'You wear'),
            name: 'Dusk Branch',
            picture: (
              <PieceFrame
                name="Dusk Branch"
                size="tall"
                dark
                picture={<ItemImage name="Attuned_Wand" />}
              />
            )
          }}
          after={{
            from: say('Objetivo', 'Goal'),
            name: 'Hollow Song',
            picture: (
              <PieceFrame
                name="Hollow Song"
                size="tall"
                dark
                state="new"
                picture={<ItemImage name="Attuned_Wand" />}
              />
            )
          }}
          lines={useLines()}
        />
        <div className="cat-after">
          <Button kind="main">{say('O que procurar', 'What to look for')}</Button>
        </div>
      </Leather>
    </div>
  )
}

const STATES: readonly (Partial<PieceFrameProps> & {
  image?: ImageName
  stateName: readonly [string, string]
})[] = [
  { image: 'Magus_Tiara', stateName: ['parada', 'at rest'] },
  { image: 'Vile_Robe', state: 'swap', stateName: ['a build troca', 'the build swaps it'] },
  { image: 'Solar_Amulet', 'data-look': 'hover', stateName: ['mouse em cima', 'under the mouse'] },
  { image: 'Attuned_Wand', chosen: true, dark: true, stateName: ['escolhida', 'chosen'] },
  { image: 'Adorned_Gloves', 'data-look': 'focus', dark: true, stateName: ['foco', 'focus'] },
  { image: 'Amethyst_Ring', state: 'new', stateName: ['ainda não tem', 'not owned yet'] },
  { image: 'Sapphire_Ring', state: 'have', stateName: ['já é sua', 'already yours'] },
  { stateName: ['vazia', 'empty'] },
  { waiting: true, stateName: ['esperando a imagem', 'waiting for its picture'] }
]

export function PlaceAndPoint(): React.JSX.Element {
  const say = useSay()
  return (
    <div className="cat-pieces">
      <div className="cat-picture">
        <PicturePlace side="all">
          <img src={forge} alt="" />
        </PicturePlace>
        <ScreenTitle
          above={say('Fundo da tela', 'Background of a screen')}
          title={say('O que', 'What to')}
          ember={say('melhorar', 'improve')}
          overPicture
        >
          <p>
            {say(
              'A pintura fica à direita; a letra, no escuro.',
              'Painting right, words on the dark.'
            )}
          </p>
        </ScreenTitle>
      </div>
      <Leather>
        <h2 className="cat-title">{say('Lugar da peça', 'Place of a piece')}</h2>
        <p>
          {say(
            'Um desenho só, atrás do quadro inteiro. A peça não tem fundo próprio.',
            'One drawing, behind the whole board. A piece has no ground of its own.'
          )}
        </p>
        <div className="cat-places">
          {STATES.map(({ image, stateName: [pt, en], ...state }) => (
            <div key={pt}>
              <PieceFrame
                {...state}
                name={image?.replaceAll('_', ' ') ?? say('Cinto', 'Belt')}
                onPress={nothing}
                picture={
                  image ? (
                    <ItemImage name={image} />
                  ) : (
                    <PlaceSilhouette slot="belt" kind="belt" empty={!state.waiting} />
                  )
                }
              />
              {say(pt, en)}
            </div>
          ))}
        </div>
      </Leather>
      <Leather>
        <h2 className="cat-title">
          {say('Quadro pequeno, só o sinal', 'Small board, marks only')}
        </h2>
        <PieceBoard label={say('Você usa', 'You wear')} pieces={WORN} />
      </Leather>
      <Block title={say('Coluna do ponto', 'Column of a point')}>
        <div className="cat-stack">
          <PointHead
            picture={<ItemImage name="Chaos_Attunement" />}
            shape="six"
            next
            above={say('Este ponto tem 3 opções', 'This point has 3 choices')}
            title={say('Pegue a 3', 'Take the 3rd')}
          />
          <PointOptions
            label={say('Opções do ponto', 'Choices of the point')}
            pick={3}
            options={[
              {
                title: '10% increased Pack Size',
                text: say('se você já limpa mapas sem morrer', 'if you clear maps without dying')
              },
              {
                title: '25% increased Effectiveness of Monsters in your Maps',
                text: say('deixa os mapas mais perigosos', 'makes the maps more dangerous')
              },
              {
                title: '15% increased Rarity of Items found',
                text: say('cai coisa melhor, sem mais perigo', 'better drops, no more danger')
              }
            ]}
          />
          <PointHead
            picture={<ItemImage name="Despair" />}
            above={say('Já é seu', 'Already yours')}
            title="Despair"
          />
        </div>
      </Block>
      <div>
        <CopiedCard
          picture={
            <PieceFrame
              size="small"
              dark
              name="Hollow Song"
              picture={<ItemImage name="Attuned_Wand" />}
            />
          }
          name="Hollow Song"
          base="Attuned Wand"
          onClose={nothing}
          price={{
            value: say('12 a 18 Exalted', '12 to 18 Exalted'),
            text: say('Pedido por parecidos, 137 à venda', 'Asked for similar ones, 137 for sale')
          }}
          verdict={{
            good: true,
            title: say('Vale usar', 'Worth wearing'),
            text: say('No lugar de Dusk Branch.', 'In the place of Dusk Branch.')
          }}
        >
          <CompareLines label={say('O que muda', 'What changes')} lines={useLines()} />
        </CopiedCard>
      </div>
    </div>
  )
}
