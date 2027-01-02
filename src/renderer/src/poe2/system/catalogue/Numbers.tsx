import { Block } from '../Block'
import { Button } from '../Button'
import { CompareLines, type CompareLine } from '../Compare'
import { AmountStrip, Change, Progress, type AmountProps } from '../Numbers'
import { ListRow, Moment, Notice, Rows } from '../Rows'
import { ItemImage } from '../../shell/item-images'
import { Phases } from '../Phases'
import { SetMark } from '../SetMark'
import { useSay } from './Sheet'

/** The same numbers in the build, over the ones of today. */
export const goalAmounts = (
  amounts: readonly AmountProps[],
  say: ReturnType<typeof useSay>
): AmountProps[] =>
  amounts.map(({ name, symbol, value }) => ({
    name,
    symbol,
    value: value.endsWith('%') ? '75%' : value.replace(/^./, '9'),
    note: say(`hoje ${value}`, `today ${value}`)
  }))

export function useAmounts(): readonly AmountProps[] {
  const say = useSay()
  const missing = (n: number): string => say(`faltam ${n}`, `${n} missing`)
  return [
    { name: say('Dano/s', 'Damage/s'), value: say('4.180', '4,180'), symbol: 'damage' },
    { name: say('Vida', 'Life'), value: say('1.284', '1,284'), symbol: 'life' },
    { name: say('Escudo', 'Shield'), value: '647', symbol: 'shield' },
    { name: 'Mana', symbol: 'mana', value: '806' },
    { name: 'Spirit', value: '60', of: '100', symbol: 'spirit' },
    { name: say('Fogo', 'Fire'), value: '58%', symbol: 'fire', note: missing(17) },
    {
      name: say('Frio', 'Cold'),
      value: '75%',
      symbol: 'cold',
      note: say('no limite', 'at the limit'),
      full: true
    },
    { name: say('Elétrico', 'Lightning'), value: '66%', symbol: 'lightning', note: missing(9) },
    { name: say('Caos', 'Chaos'), value: '19%', symbol: 'chaos', note: missing(56) }
  ]
}

export function useLines(): readonly CompareLine[] {
  const say = useSay()
  return [
    {
      name: say('Dano/s', 'Damage/s'),
      symbol: 'damage',
      before: say('4.180', '4,180'),
      after: say('5.560', '5,560'),
      turn: 'better'
    },
    { name: 'Mana', symbol: 'mana', before: '806', after: '806', turn: 'same' },
    {
      name: say('Vida', 'Life'),
      symbol: 'life',
      before: say('1.284', '1,284'),
      after: say('1.237', '1,237'),
      turn: 'worse'
    }
  ]
}

export function NumbersSheet(): React.JSX.Element {
  const say = useSay()
  const phase = (levels: string, length: number, name: string, file: number) => ({
    levels,
    length,
    name,
    from: say(`fase-${file}.build`, `phase-${file}.build`)
  })
  return (
    <div className="cat-columns">
      <div>
        <Block title={say('Faixa de números', 'Row of numbers')}>
          <AmountStrip label={say('Números do personagem', 'Numbers')} amounts={useAmounts()} />
        </Block>
        <Block title={say('Ganho, perda e progresso', 'Gain, loss and progress')}>
          <div className="cat-stack">
            <span className="cat-pair">
              <Change turn="better" big>
                74%
              </Change>
              <Change turn="better">{say('5.560', '5,560')}</Change>
              <Change turn="worse">12%</Change>
              <Change turn="same">806</Change>
            </span>
            <Progress
              done={say('53 pontos', '53 points')}
              missing={say('faltam 13 para a build', '13 missing for the build')}
              value={53}
              of={66}
            />
          </div>
        </Block>
        <Block title={say('Antes e depois', 'Before and after')}>
          <CompareLines label={say('O que muda', 'What changes')} lines={useLines()} />
        </Block>
        <Block title={say('Marca do conjunto', 'Mark of a set')}>
          <span className="cat-pair">
            <SetMark set={1} size="small" />
            <SetMark set={1} />
            <SetMark set={1} size="big" />
            <SetMark set={2} size="small" />
            <SetMark set={2} />
            <SetMark set={2} size="big" />
          </span>
        </Block>
        <Block title={say('Aviso de uma linha', 'Notice in one line')}>
          <div className="cat-stack">
            <Notice
              tone="warning"
              title={say('Filtro desatualizado.', 'Old filter.')}
              text={say('Saiu uma versão nova.', 'There is a new one.')}
              action={<Button>{say('Atualizar', 'Update')}</Button>}
            />
            <Notice tone="good" title={say('Build atualizada.', 'Build updated.')} />
            <Notice
              tone="bad"
              title={say('O preço não veio.', 'No price came.')}
              text={say('O site não respondeu.', 'The site did not answer.')}
              action={<Button kind="word">{say('Tentar de novo', 'Try again')}</Button>}
            />
            <Notice
              title={say('Pegue no jogo:', 'Take it in the game:')}
              text={say('o app marca sozinho.', 'the app marks it.')}
            />
          </div>
        </Block>
      </div>
      <div>
        <Block title={say('Lista', 'List')}>
          <Rows label={say('Gemas', 'Gems')}>
            <ListRow
              picture={<ItemImage name="Essence_Drain" />}
              title="Essence Drain"
              text={say('nível 14', 'level 14')}
              aside={<Change turn="better">12%</Change>}
              onPress={() => {}}
            />
            <ListRow
              picture={<ItemImage name="Contagion" />}
              title="Contagion"
              text={say('mouse em cima', 'under the mouse')}
              data-look="hover"
              onPress={() => {}}
            />
            <ListRow
              picture={<ItemImage name="Despair" />}
              title="Despair"
              text={say('escolhida', 'chosen')}
              chosen
              onPress={() => {}}
            />
            <ListRow
              picture={<ItemImage name="Withering_Presence" />}
              title="Withering Presence"
              text={say('foco do teclado', 'keyboard focus')}
              data-look="focus"
              onPress={() => {}}
            />
            <ListRow
              picture={<ItemImage name="Convalescence" />}
              title="Convalescence"
              text={say('desligada', 'off')}
              disabled
              onPress={() => {}}
            />
            <ListRow order={19} title="Water Adept" aside={say('só para ler', 'only to read')} />
          </Rows>
        </Block>
        <Block title={say('Fases da build', 'Phases of the build')}>
          <Phases
            label={say('Fases, em ordem de nível', 'Phases, in order of level')}
            phases={[
              phase(say('1 a 30', '1 to 30'), 30, say('Começo', 'Start'), 1),
              phase(say('31 a 52', '31 to 52'), 22, say('Meio da campanha', 'Mid campaign'), 2),
              {
                levels: say('53 a 67', '53 to 67'),
                length: 15,
                name: say('Falta esta fase', 'This stage is missing'),
                missing: true,
                action: <Button>{say('Achar no guia', 'Find in the guide')}</Button>
              },
              phase(say('68 a 100', '68 to 100'), 33, say('Mapas', 'Maps'), 4)
            ]}
          />
        </Block>
        <div className="cat-three">
          <Moment kind="waiting" title={say('Lendo a build', 'Reading the build')} />
          <Moment
            kind="empty"
            title={say('Sem desejos', 'No wishes')}
            text={say('Guarde uma peça para ver aqui.', 'Keep a piece to see it here.')}
          />
          <Moment
            kind="failed"
            title={say('Não abriu', 'It did not open')}
            text={say('O arquivo está vazio.', 'The file is empty.')}
            action={<Button>{say('Escolher outro', 'Choose another')}</Button>}
          />
        </div>
      </div>
    </div>
  )
}
