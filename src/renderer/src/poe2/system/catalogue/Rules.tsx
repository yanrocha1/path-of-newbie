import { useLayoutEffect, useRef, useState } from 'react'
import { Block } from '../Block'
import { ScreenTitle } from '../ScreenTitle'
import { contrast, painted } from './measure'
import { useSay } from './Sheet'

type Colour = { name: string; use: readonly [string, string]; behind?: readonly string[] }

/** Each word colour against the lightest ground it stands on; what takes words, against its ink. */
const LIGHTEST = ['surface', 'raised-hover']
const WORDS: readonly Colour[] = [
  { name: 'text', use: ['texto', 'text'] },
  { name: 'muted', use: ['apoio', 'support'] },
  { name: 'quiet', use: ['detalhe', 'detail'] },
  { name: 'accent', use: ['fim do título', 'end of the title'], behind: ['background'] },
  { name: 'gain', use: ['ganho, seta sobe', 'gain, arrow up'] },
  { name: 'loss', use: ['perda, seta desce', 'loss, arrow down'] },
  { name: 'goal', use: ['da build, falta ter', 'of the build, not owned'] },
  { name: 'warning', use: ['aviso', 'warning'] }
]
const FILLS: readonly (Colour & { ink: string })[] = [
  { name: 'accent', ink: 'ink', use: ['próximo passo', 'next step'] },
  { name: 'accent-hover', ink: 'ink', use: ['mouse em cima', 'under the mouse'] },
  { name: 'accent-press', ink: 'ink', use: ['apertado', 'pressed'] },
  { name: 'chosen', ink: 'ink', use: ['escolhido', 'chosen'] },
  { name: 'set-1', ink: 'set-ink', use: ['conjunto 1, losango', 'set 1, diamond'] },
  { name: 'set-2', ink: 'set-ink', use: ['conjunto 2, hexágono', 'set 2, hexagon'] }
]
const GROUNDS: readonly Colour[] = [
  { name: 'background', use: ['fundo', 'ground'] },
  { name: 'chat-background', use: ['conversa e janela', 'chat and window'] },
  { name: 'surface', use: ['bloco', 'block'] },
  { name: 'raised', use: ['botão e campo', 'button and field'], behind: ['surface'] },
  { name: 'raised-hover', use: ['mouse em cima', 'under the mouse'], behind: ['surface'] },
  { name: 'leather', use: ['couro, luz', 'leather, light'] },
  { name: 'leather-edge', use: ['couro, beira', 'leather, edge'] },
  { name: 'engraving', use: ['gravura', 'engraving'] }
]
const GAME = ['life', 'shield', 'mana', 'spirit', 'fire', 'cold', 'lightning', 'chaos']

const LETTERS = [
  ['title-5', 'Breath of Fire', ['título da tela', 'title of the screen']],
  ['title-4', 'Voidbound Lich', ['título comprido', 'long title']],
  ['title-3', '12 a 18 Exalted', ['uma coisa', 'one thing']],
  ['title-2', 'Você usa', ['título de bloco', 'title of a block']],
  ['title-1', 'Hollow Song', ['parte de um bloco', 'part of a block']],
  ['letter-5', '+74%', ['o número da tela', 'the number of the screen']],
  ['letter-4', '4.180', ['número', 'number']],
  [
    'letter-3',
    'Troque o elmo ou o segundo anel.',
    ['embaixo do título, chat', 'under a title, chat']
  ],
  ['letter-2', 'Troque o elmo ou o segundo anel.', ['texto e botão', 'text and button']],
  ['letter-1', '11 de 12 pontos', ['detalhe', 'detail']]
] as const

const SPACES = [
  ['space-0', '4', ['linhas da mesma coisa', 'lines of the same thing']],
  ['space-1', '8', ['símbolo e palavra', 'symbol and word']],
  ['space-2', '12', ['botões vizinhos', 'neighbouring buttons']],
  ['space-3', '16', ['dentro do bloco, entre blocos', 'in a block, between blocks']],
  ['space-4', '24', ['entre grupos, dentro da janela', 'between groups, in a window']],
  ['space-5', '32', ['entre seções', 'between sections']]
] as const

function Swatch(props: Colour & { ink?: string }): React.JSX.Element {
  const say = useSay()
  const { name, use, ink, behind } = props
  const ref = useRef<HTMLElement>(null)
  const [found, setFound] = useState('')
  useLayoutEffect(() => {
    if (ref.current && (ink || !GROUNDS.some((ground) => ground.name === name) || !behind)) {
      const ground = ink ? [name] : (behind ?? LIGHTEST)
      const front = painted([...ground, ink ?? name], ref.current)
      setFound(contrast(front, painted(ground, ref.current)).toFixed(1))
    }
  }, [behind, ink, name])
  return (
    <figure ref={ref} className="cat-colour">
      <i
        style={{
          background: behind?.includes('surface')
            ? `linear-gradient(var(--poe2-${name}), var(--poe2-${name})), var(--poe2-surface)`
            : `var(--poe2-${name})`,
          color: ink ? `var(--poe2-${ink})` : undefined
        }}
      >
        {ink ? 'Aa' : null}
      </i>
      <figcaption>
        <b>{name}</b>
        {say(use[0], use[1])}
        {GROUNDS.some((ground) => ground.name === name) ? null : <span>{found}:1</span>}
      </figcaption>
    </figure>
  )
}

export function Rules(): React.JSX.Element {
  const say = useSay()
  return (
    <div className="cat-columns">
      <div>
        <ScreenTitle
          above={say('O sistema visual', 'The look of the app')}
          title={say('A imagem', 'The picture')}
          ember={say('manda', 'leads')}
        >
          <p>
            {say(
              'Brasa cheia só no próximo passo. Escolhido fica creme.',
              'Full ember only on the next step. What is chosen is cream.'
            )}
          </p>
        </ScreenTitle>
        <Block
          title={say('Cores de letra', 'Colours of words')}
          aside={say('contraste no pior fundo', 'contrast on the worst ground')}
        >
          <div className="cat-colours">
            {WORDS.map((colour) => (
              <Swatch key={colour.name} {...colour} />
            ))}
          </div>
        </Block>
        <Block
          title={say('Cores cheias', 'Full colours')}
          aside={say('contraste da letra em cima', 'contrast of the words on it')}
        >
          <div className="cat-colours">
            {FILLS.map((colour) => (
              <Swatch key={colour.name} {...colour} />
            ))}
          </div>
        </Block>
        <Block title={say('Fundos e couro', 'Grounds and leather')}>
          <div className="cat-colours">
            {GROUNDS.map((colour) => (
              <Swatch key={colour.name} {...colour} />
            ))}
          </div>
        </Block>
        <Block title={say('Símbolos do jogo', 'Symbols of the game')}>
          <div className="cat-colours">
            {GAME.map((name) => (
              <Swatch key={name} name={name} use={['símbolo', 'symbol']} />
            ))}
          </div>
        </Block>
      </div>
      <div>
        <Block title={say('Letras', 'Letters')}>
          {LETTERS.map(([name, words, use]) => (
            <div key={name} className="cat-letter">
              <span style={{ font: `var(--poe2-${name})` }} data-title={name.startsWith('title')}>
                {words}
              </span>
              <small>
                <b>{name}</b> {say(use[0], use[1])}
              </small>
            </div>
          ))}
        </Block>
        <Block title={say('Espaços', 'Spaces')}>
          {SPACES.map(([name, size, use]) => (
            <div key={name} className="cat-space">
              <i style={{ width: `var(--poe2-${name})` }} />
              <small>
                <b>{name}</b> {size} px, {say(use[0], use[1])}
              </small>
            </div>
          ))}
        </Block>
        <Block title={say('Cantos e sombras', 'Corners and shadows')}>
          <div className="cat-corners">
            <small data-corner="corner">
              <b>corner</b> {say('quase reto, no resto', 'almost straight, all else')}
            </small>
            <small data-corner="cut">
              <b>cut</b>{' '}
              {say(
                'botão principal, item copiado e Ajustes',
                'main button, copied item and Settings'
              )}
            </small>
            <small data-corner="words">
              <b>shadow-words</b> {say('letra sobre pintura', 'words over a painting')}
            </small>
          </div>
        </Block>
      </div>
    </div>
  )
}
