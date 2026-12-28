// Read from the reference: a painting enters the app with its screen.
import traveller from '../../../../../../docs/path-of-newbie/visual/novo/pinturas/viajante.webp'
import { useState } from 'react'
import { useTipAnchor, useTipPiece } from '../../game-tip/use-tip-anchor'
import { GemStone } from '../../shell/GemStone'
import { ItemImage } from '../../shell/item-images'
import { PlaceSilhouette } from '../../shell/PieceFigure'
import { Block } from '../Block'
import { Button } from '../Button'
import { SideBySide } from '../Compare'
import { Leather } from '../Leather'
import { AmountStrip } from '../Numbers'
import { PicturePlace } from '../PicturePlace'
import { WornOrGoal, type BoardPiece, type Whose } from '../PieceBoard'
import { PieceFrame } from '../PieceFrame'
import { ListRow, Rows } from '../Rows'
import { ScreenTitle } from '../ScreenTitle'
import { Gem, Skill, Skills } from '../Skills'
import { goalAmounts, useAmounts, useLines } from './Numbers'
import { GOAL, SetChoice, WORN } from './Pieces'
import { useSay } from './Sheet'

const LOW = ['lifeFlask', 'manaFlask', 'charm1', 'charm2', 'charm3'] as const

const gems = (names: readonly string[]): { key: string; gem: React.ReactNode }[] =>
  names.map((name) => ({
    key: name,
    gem: <Gem name={name} picture={<GemStone name={name} image={null} support />} />
  }))

/** A whole screen made only of the pieces: the numbers, the board and the painting meet, the pieces
 *  have the hint of the game, and what does not fit is scrolled to. Not a screen of the app. */
export function Screen(): React.JSX.Element {
  const say = useSay()
  const [whose, setWhose] = useState<Whose>('goal')
  const amounts = useAmounts()
  const isGoal = whose === 'goal'
  const said = {
    kind: 'words',
    title: 'Hollow Song',
    lines: [say('A dica do jogo abre daqui.', 'The hint of the game opens from here.')]
  } as const
  const tip = useTipAnchor(said)
  const gemTip = useTipPiece({ ...said, title: 'Essence Drain' })
  const flasks: readonly BoardPiece[] = LOW.map((slot) => ({
    slot,
    name: slot.startsWith('charm') ? say('Amuleto', 'Charm') : say('Frasco', 'Flask'),
    picture: <PlaceSilhouette slot={slot} kind={slot.startsWith('charm') ? 'charm' : null} empty />,
    onPress: () => {}
  }))
  const pieces = (isGoal ? GOAL : WORN).map((one) => ({
    ...one,
    chosen: one.slot === 'weapon',
    ...(one.slot === 'weapon' && { tip }),
    ...(one.slot === 'ring2' && { lit: 2 })
  }))
  return (
    <div className="cat-full">
      <div className="cat-column">
        <PicturePlace side="all">
          <img src={traveller} alt="" />
        </PicturePlace>
        <ScreenTitle
          above={say('Sua build, em dia com o jogo', 'Your build, as in the game')}
          title="Voidbound"
          ember="Lich"
          long
          overPicture
        >
          <Button kind="word">{say('Trocar de build', 'Change the build')}</Button>
        </ScreenTitle>
        {isGoal ? (
          <AmountStrip
            goal
            label={say('Números da build', 'Numbers of the build')}
            amounts={goalAmounts(amounts, say)}
          />
        ) : (
          <Block>
            <AmountStrip label={say('Seus números', 'Your numbers')} amounts={amounts} />
          </Block>
        )}
        <WornOrGoal
          whose={whose}
          onWhose={setWhose}
          title={
            isGoal
              ? say('O que a build pede', 'What the build asks for')
              : say('O que você usa', 'What you wear')
          }
          counts={{
            swap: say('5 para trocar', '5 to swap'),
            stay: say('5 ficam', '5 stay')
          }}
          pieces={[...pieces, ...flasks]}
          sets={<SetChoice />}
        />
        <Block title={say('Habilidades', 'Skills')}>
          <Skills label={say('Habilidades', 'Skills')}>
            <Skill supports={gems(['Controlled Destruction', 'Rapid Casting II'])}>
              <Gem
                name="Essence Drain"
                tip={gemTip}
                picture={<GemStone name="Essence Drain" image={null} />}
              />
            </Skill>
            <Skill supports={gems(['Magnified Area II'])}>
              <Gem name="Contagion" picture={<GemStone name="Contagion" image={null} />} />
            </Skill>
          </Skills>
        </Block>
        <Block title={say('Gemas em ordem', 'Gems in order')}>
          <Rows label={say('Gemas em ordem', 'Gems in order')}>
            <ListRow
              tip={tip}
              lit={1}
              title="Contagion"
              text="Magnified Area II"
              picture={<ItemImage name="Contagion" />}
            />
          </Rows>
        </Block>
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
      </Leather>
    </div>
  )
}
