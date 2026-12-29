import type { Piece } from './kinds.test-support'
import { shownOf } from './pieces.test-support'

const ELEMENTS = ['fire', 'cold', 'lightning'] as const
const HEADER: readonly (readonly [name: string, en: string, pt: string])[] = [
  ['map_iir', 'Item Rarity', 'Raridade de Itens'],
  ['map_packsize', 'Pack Size', 'Tamanho de Grupos de Monstros'],
  ['map_rare_monsters', 'Monster Rarity', 'Raridade de Monstros'],
  ['map_magic_monsters', 'Monster Effectiveness', 'Efetividade dos Monstros'],
  ['map_bonus', 'Waystone Drop Chance', 'Chance de obtenção de Pedra-guia']
]

/** What the game writes of the piece as a whole: damage, defences and what its flask gives. */
export function aboveTheLines(
  piece: Piece,
  say: (en: string, pt: string) => string,
  line: (text: string, at: number, hasRange?: boolean) => string
): string[] {
  const { base, header, kind } = piece
  const { damage, totals } = shownOf(piece)
  const plain = shownOf({ ...piece, affixes: [], corruption: undefined, rune: 0 }, 0)
  const marked = (name: string, value: string): string =>
    value + (totals[name] === plain.totals[name] ? '' : ' (augmented)')
  const shows: string[] = []
  if (kind === 'waystone') {
    shows.push(
      `${say('Waystone Tier', 'Nível da Pedra-guia')}: ${header.tier}`,
      `${say('Revives Available', 'Renascimentos Disponíveis')}: 3`,
      ...HEADER.flatMap(([name, en, pt]) =>
        header[name] ? [`${say(en, pt)}: +${header[name]}% (augmented)`] : []
      )
    )
  }
  if (piece.quality > 0) {
    shows.push(`${say('Quality', 'Qualidade')}: +${piece.quality}% (augmented)`)
  }
  if (damage.physical) {
    shows.push(
      `${say('Physical Damage', 'Dano Físico')}: ${damage.physical.join('-')}${totals.pdps === plain.totals.pdps ? '' : ' (augmented)'}`
    )
  }
  const elements = ELEMENTS.flatMap((one) =>
    damage[one] ? [`${damage[one].join('-')} (${one})`] : []
  )
  if (elements.length > 0) {
    shows.push(`${say('Elemental Damage', 'Dano Elemental')}: ${elements.join(', ')}`)
  }
  if (damage.chaos) {
    shows.push(`${say('Chaos Damage', 'Dano de Caos')}: ${damage.chaos.join('-')} (chaos)`)
  }
  if (totals.aps) {
    shows.push(
      `${say('Critical Hit Chance', 'Chance de Golpe Crítico')}: ${marked('crit', `${totals.crit.toFixed(2)}%`)}`,
      `${say('Attacks per Second', 'Ataques por Segundo')}: ${marked('aps', totals.aps.toFixed(2))}`
    )
  }
  if (totals.block) {
    shows.push(`${say('Block chance', 'Chance de Bloqueio')}: ${totals.block}%`)
  }
  for (const [name, en, pt] of [
    ['ar', 'Armour', 'Armadura'],
    ['ev', 'Evasion Rating', 'Evasão'],
    ['es', 'Energy Shield', 'Escudo de Energia'],
    ['spirit', 'Spirit', 'Espírito']
  ] as const) {
    if (totals[name]) {
      shows.push(`${say(en, pt)}: ${marked(name, String(totals[name]))}`)
    }
  }
  if (kind === 'flask') {
    const { flask } = base
    const [name, pt] = base.sub === 'Life' ? ['Life', 'Vida'] : ['Mana', 'Mana']
    const recovers = Math.floor((flask[name.toLowerCase()] ?? 0) * (1 + piece.quality / 100))
    const augmented = piece.quality > 0 ? ' (augmented)' : ''
    shows.push(
      say(
        `Recovers ${recovers}${augmented} ${name} over ${flask.duration.toFixed(2)} Seconds`,
        `Recupera ${recovers}${augmented} de ${pt} em ${flask.duration.toFixed(2)} Segundos`
      ),
      say(
        `Consumes ${flask.chargesUsed} of ${flask.chargesMax} Charges on use`,
        `Consome ${flask.chargesUsed} de ${flask.chargesMax} Cargas ao usar`
      ),
      say(`Currently has ${flask.chargesMax} Charges`, `${flask.chargesMax} Carga(s) no Momento`)
    )
  }
  if (kind === 'charm') {
    const { charm } = base
    shows.push(
      say(
        `Lasts ${charm.duration.toFixed(2)} Seconds`,
        `Dura ${charm.duration.toFixed(2)} Segundos`
      ),
      say(
        `Consumes ${charm.chargesUsed} of ${charm.chargesMax} Charges on use`,
        `Consome ${charm.chargesUsed} de ${charm.chargesMax} Cargas ao usar`
      ),
      say('Currently has 0 Charges', '0 Carga(s) no Momento'),
      ...base.charmGives.map((text) => line(text, 0.5, false))
    )
  }
  return shows
}
