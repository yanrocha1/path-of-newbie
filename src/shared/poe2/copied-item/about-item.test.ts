import { describe, expect, it } from 'vitest'
import { itemInEnglish } from '../../../main/poe2/item-language'
import { aboutItem, headShown } from './about-item'
import { UNWORN_ITEMS } from './any-item.test-support'
import { inEnglish, inPortuguese, item } from './game-text.test-support'
import { TABLETS } from './tablets.test-support'
import { headOfItem } from './item-text'
import { isPortugueseItem } from './portuguese-item'

const about = async (said: string, showsStory = false) =>
  aboutItem(said, isPortugueseItem(said) ? (await itemInEnglish(said)).text : said, showsStory)

describe('what the card says of a tablet', () => {
  it.each(Object.entries(TABLETS))('of a %s one, in both languages', async (kind, { en, pt }) => {
    const uses = kind === 'corrupted' ? 1 : 10
    expect((await about(en))?.about).toMatchObject({
      type: 'tablet',
      line: `Adds Abysses to a Map · ${uses} use${uses === 1 ? '' : 's'} remaining`
    })
    expect((await about(pt))?.about).toMatchObject({
      type: 'tablet',
      line: `Adiciona Abismos a um mapa · ${uses === 1 ? 'Resta 1 utilização' : 'Restam 10 utilizações'}`
    })
  })

  it('shows its mods in the language of the game, and none of one not identified', async () => {
    const mods = async (said: string) =>
      (await about(said))?.mods.map((one) => (one.is === 'mod' ? one.line : one.is))
    expect(await mods(TABLETS.magic.en)).toEqual([
      '18% increased Quantity of Items found in Map',
      '30% increased Gold found in Map'
    ])
    expect(await mods(TABLETS.rare.pt)).toEqual([
      'Quantidade de itens encontrados no mapa aumentada em 18%',
      'Ouro encontrado no mapa aumentado em 30%',
      'Tamanho de grupos do mapa aumentado em 12%'
    ])
    expect(await mods(TABLETS.unidentified.en)).toEqual([])
    expect((await about(TABLETS.unidentified.pt))?.about.unidentified).toBe(true)
  })

  it('still answers with too many lines, a line too long, or the text cut in the middle', async () => {
    const many = TABLETS.magic.en.replace(
      '30% increased Gold',
      `${'5% increased Pack Size in Map\r\n'.repeat(400)}30% increased Gold`
    )
    expect((await about(many))?.mods).toHaveLength(3)
    const long = TABLETS.magic.en.replace('18% increased', `${'x'.repeat(5000)} 18% increased`)
    expect((await about(long))?.mods).toHaveLength(1)
    for (
      let end = TABLETS.magic.en.indexOf('--------') + 8;
      end < TABLETS.magic.en.length;
      end += 7
    ) {
      expect((await about(TABLETS.magic.en.slice(0, end)))?.about.type).toBe('tablet')
    }
  })
})

describe('what the card says of each other kind of item nobody wears', () => {
  it.each([
    ['waystone', 'waystone', 'Can be used in a Map Device', 'Pode ser usada em um Dispositivo'],
    ['currency', 'currency', 'Upgrades a Normal item', 'Transforma um item Normal'],
    ['essence', 'essence', 'Upgrades a Magic item', 'Transforma um item Mágico'],
    ['rune', 'rune', null, null],
    ['omen', 'omen', 'While this item is active', 'Enquanto este item estiver ativo'],
    ['fragment', 'fragment', 'Can be used in a personal', 'Pode ser usado em um Dispositivo'],
    ['breachstone', 'breachstone', 'Travel to a pretend domain', 'Viaje a um domínio'],
    ['logbook', 'logbook', 'Take this item', 'Leve este item'],
    ['relic', 'relic', 'Place this item', 'Coloque este item'],
    ['gem', 'gem', 'Launches unpredictable sparks', 'Lança faíscas'],
    ['supportGem', 'support', 'Supports skills', 'Reforça habilidades'],
    ['uncutGem', 'uncut', 'Creates a Skill Gem', 'Cria uma Gema'],
    ['quest', 'quest', 'A rusty key', 'Uma chave enferrujada'],
    ['unknown', 'unknown', 'Does something', 'Faz algo']
  ] as const)('of a %s, in both languages', async (kind, type, english, portuguese) => {
    const both = UNWORN_ITEMS[kind]
    for (const [said, line] of [
      [both.en, english],
      [both.pt, portuguese]
    ] as const) {
      expect((await about(said, true))?.about).toEqual({
        type,
        line: line === null ? null : expect.stringMatching(new RegExp(`^${line}`)),
        ...(kind === 'quest' && { bound: true })
      })
    }
  })

  it('lists what a rune does in each kind of piece, and what a waystone has', async () => {
    const mods = async (said: string) => (await about(said))?.mods
    expect(await mods(UNWORN_ITEMS.rune.en)).toMatchObject([
      { line: 'Martial Weapon: 18% increased Physical Damage' },
      { line: 'Armour: 18% increased Armour, Evasion and Energy Shield' }
    ])
    expect(await mods(UNWORN_ITEMS.waystone.pt)).toMatchObject([
      { line: 'Quantidade de itens encontrados no mapa aumentada em 25%' },
      { line: 'Monstros causam 28% do dano como dano de frio adicional' }
    ])
  })

  it('tells what others are paid with from the rest of the currency', async () => {
    const orb = (name: string) =>
      item(inEnglish('Stackable Currency', 'Currency', name), ['Pretend.'])
    expect((await about(orb('Divine Orb')))?.about.type).toBe('coin')
    expect((await about(orb('Perfect Exalted Orb')))?.about.type).toBe('currency')
  })

  it('leaves what is worn to the engine, also of a class that is new', async () => {
    for (const itemClass of ['Rings', 'Pretend Loops']) {
      const head = inEnglish(itemClass, 'Rare', 'Pretend Loop', 'Sapphire Ring')
      expect(await about(item(head, ['+5 to Strength']))).toBeNull()
    }
  })

  it('answers whatever is left of a damaged text, and with too many lines', async () => {
    for (const { en, pt } of Object.values(UNWORN_ITEMS)) {
      for (const said of [en, pt]) {
        const start = said.indexOf('--------') + 8
        for (let end = start; end < said.length; end += 23) {
          expect(await about(said.slice(0, end))).not.toBeNull()
        }
        const long = `${said}\r\n--------\r\n${`${'?'.repeat(40)}\r\n`.repeat(300)}`
        const found = await about(long)
        expect(found?.mods.length).toBeLessThanOrEqual(3)
        expect(found?.about.line?.length ?? 0).toBeLessThanOrEqual(160)
      }
    }
  })
})

it('does not hold the app for seconds with a text of thousands of empty lines', () => {
  const head = 'Item Class: Stackable Currency\nRarity: Currency\nPretend Orb\n--------'
  const said = `${head}\n${'\n'.repeat(19_900)}Pretend.`
  const start = performance.now()
  for (let copy = 0; copy < 5; copy += 1) {
    expect(aboutItem(said, said)?.about).toEqual({ type: 'currency', line: 'Pretend.' })
  }
  // Each took a fifth of a second when the empty lines were read again from every one of them.
  expect(performance.now() - start).toBeLessThan(400)
})

describe('the names of the campaign', () => {
  const HEAD = item(inEnglish('Quest Items', 'Quest', "Count Geonor's Pretend Ring"), [
    'It was worn by Count Geonor.'
  ])
  const headOf = (said: string, showsStory: boolean) =>
    headShown(headOfItem(said), aboutItem(said, said, showsStory)?.about)

  it('are not shown to who wants none, neither in the name nor in what it does', async () => {
    expect((await about(HEAD))?.about).toEqual({
      type: 'quest',
      line: null,
      hidden: true,
      bound: true
    })
    expect(headOf(HEAD, false).name).toBeNull()
  })

  it('are shown to who asked for them', async () => {
    expect((await about(HEAD, true))?.about.line).toBe('It was worn by Count Geonor.')
    expect(headOf(HEAD, true).name).toBe("Count Geonor's Pretend Ring")
  })

  it('are not shown either when only the name in English has one', async () => {
    const said = item(
      inPortuguese('Chaves do Cofre', 'Normal', 'Chave do Relicário do Mestre das Provações'),
      ['Abre um cofre.']
    )
    const { text } = await itemInEnglish(said)
    const found = aboutItem(said, text)
    expect(found?.about.hidden).toBe(true)
    const { name, base } = headOfItem(said)
    expect(headShown({ ...headOfItem(text), said: { name, base } }, found?.about)).toMatchObject({
      name: null,
      said: { name: null }
    })
  })

  it('cannot be told in Portuguese, so what a quest item says stays hidden', async () => {
    expect((await about(UNWORN_ITEMS.quest.pt))?.about).toMatchObject({ line: null, hidden: true })
  })
})
