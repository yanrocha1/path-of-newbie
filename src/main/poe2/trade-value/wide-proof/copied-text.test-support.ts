import { hasPortuguese, inPortuguese, NAMES_PT, shapeOf } from './game-data.test-support'
import {
  itemClassOf,
  levelOf,
  numbersOf,
  rolled,
  shownOf,
  type Affix,
  type Piece
} from './pieces.test-support'
import { RELICS, TABLETS } from './unworn-mods.test-support'

/** How the person copies: the language of the game, with the details or not, and the order of the lines. */
export type Copy = {
  readonly language: 'en' | 'pt'
  readonly isDetailed: boolean
  readonly isTurned?: boolean
}

const RULE = '--------'
const TAGS: Readonly<Record<string, readonly [en: string, pt: string]>> = {
  damage: ['Damage', 'Dano'],
  elemental: ['Elemental', 'Elemental'],
  fire: ['Fire', 'Fogo'],
  cold: ['Cold', 'Frio'],
  lightning: ['Lightning', 'Eletricidade'],
  chaos: ['Chaos', 'Caos'],
  physical: ['Physical', 'Físico'],
  attack: ['Attack', 'Ataque'],
  caster: ['Caster', 'Conjurador'],
  speed: ['Speed', 'Velocidade'],
  critical: ['Critical', 'Crítico'],
  life: ['Life', 'Vida'],
  mana: ['Mana', 'Mana'],
  attribute: ['Attribute', 'Atributo'],
  resistance: ['Resistance', 'Resistência'],
  armour: ['Armour', 'Armadura'],
  evasion: ['Evasion', 'Evasão'],
  energy_shield: ['Energy Shield', 'Escudo de Energia'],
  minion: ['Minion', 'Lacaio'],
  aura: ['Aura', 'Aura'],
  ailment: ['Ailment', 'Afecção'],
  drop: ['Drop', 'Queda']
}
const MADE = {
  explicit: ['', ''],
  fractured: ['Fractured ', 'Rompido: '],
  crafted: ['Crafted ', 'Criou '],
  desecrated: ['Desecrated ', 'Profanado: ']
} as const
const RARITIES = { Normal: 'Normal', Magic: 'Mágico', Rare: 'Raro', Unique: 'Único' } as const
const ELEMENTS = ['fire', 'cold', 'lightning'] as const
const CLASSES: Readonly<Record<string, string>> = {
  Tablet: 'Tábua',
  Waystones: 'Pedras-guia',
  Relics: 'Relíquias'
}
const UNWORN_BASES = new Map<string, string>(
  [...TABLETS, ...RELICS].map(({ base, pt }) => [base, pt])
)
const HEADER: readonly (readonly [name: string, en: string, pt: string])[] = [
  ['map_iir', 'Item Rarity', 'Raridade de Itens'],
  ['map_packsize', 'Pack Size', 'Tamanho de Grupos de Monstros'],
  ['map_rare_monsters', 'Monster Rarity', 'Raridade de Monstros'],
  ['map_magic_monsters', 'Monster Effectiveness', 'Efetividade dos Monstros'],
  ['map_bonus', 'Waystone Drop Chance', 'Chance de obtenção de Pedra-guia']
]

/** The text of the piece just as the game copies it. */
export function copiedText(piece: Piece, { language, isDetailed, isTurned = false }: Copy): string {
  const { base, affixes, unique, rarity, header, kind } = piece
  const isPt = language === 'pt'
  const say = (en: string, pt: string): string => (isPt ? pt : en)
  const { damage, totals } = shownOf(piece)

  function line(text: string, at: number, hasRange = isDetailed): string {
    const shown = numbersOf(text, at).map(({ said, range }) =>
      hasRange && range ? `${said}(${range})` : said
    )
    if (isPt && hasPortuguese(text)) {
      return inPortuguese(text, shown)
    }
    const next = shown[Symbol.iterator]()
    return text.replaceAll(
      /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g,
      () => next.next().value ?? ''
    )
  }

  const className = itemClassOf(piece)
  const baseName = isPt
    ? (UNWORN_BASES.get(base.name) ??
      NAMES_PT.bases.get(base.name) ??
      base.name.replace(/^Waystone \(Tier/, 'Pedra-guia (Nível'))
    : base.name
  const affixName = (type: string): string => {
    const name = affixes.find(({ mod }) => mod.type === type)?.mod.affix ?? ''
    return isPt ? (NAMES_PT.affixes.get(name) ?? name) : name
  }
  const isNamed = !piece.isUnidentified
  const names =
    rarity === 'Magic' && isNamed
      ? [
          (isPt
            ? [baseName, affixName('Prefix'), affixName('Suffix')]
            : [affixName('Prefix'), baseName, affixName('Suffix')]
          )
            .filter(Boolean)
            .join(' ')
        ]
      : rarity === 'Rare' && isNamed
        ? [say('Pretend Whisper', 'Sussurro Inventado'), baseName]
        : unique && isNamed
          ? [say(unique.name, NAMES_PT.uniques.get(unique.name) ?? unique.name), baseName]
          : [baseName]
  const parts: string[][] = [
    [
      `${say('Item Class', 'Classe do Item')}: ${say(className, CLASSES[className] ?? NAMES_PT.classes.get(className) ?? className)}`,
      `${say('Rarity', 'Raridade')}: ${say(rarity, RARITIES[rarity])}`,
      ...names
    ]
  ]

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
  if (shows.length > 0) {
    parts.push(shows)
  }

  const level = piece.isUnidentified ? (base.requires.level ?? 0) : levelOf(piece)
  const requires = [
    ...(level > 0 ? [`${say('Level', 'Nível')} ${level}`] : []),
    ...(
      [
        ['str', 'Str', 'For'],
        ['dex', 'Dex', 'Des'],
        ['int', 'Int', 'Int']
      ] as const
    ).flatMap(([name, en, pt]) =>
      base.requires[name] ? [`${base.requires[name]} ${say(en, pt)}`] : []
    )
  ]
  if (requires.length > 0) {
    parts.push([`${say('Requires', 'Requer')}: ${requires.join(', ')}`])
  }
  if (piece.sockets > 0) {
    parts.push([`${say('Sockets', 'Encaixes')}: ${'S '.repeat(piece.sockets)}`])
  }
  parts.push([`${say('Item Level', 'Nível do Item')}: ${piece.itemLevel}`])
  if (piece.corruption) {
    parts.push([
      ...(isDetailed ? [say('{ Corruption Enhancement }', '{ Melhoria de Corrupção }')] : []),
      ...piece.corruption.mod.lines.map(
        ({ text }) => line(text, piece.corruption!.at) + (isDetailed ? '' : ' (enchant)')
      )
    ])
  }
  if (piece.rune) {
    const what = totals.pdps
      ? 'Physical Damage'
      : `${['ar', 'ev', 'es']
          .filter((one) => totals[one])
          .map((one) => ({ ar: 'Armour', ev: 'Evasion', es: 'Energy Shield' })[one])
          .join(', ')
          .replace(/, ([^,]*)$/, ' and $1')}`
    parts.push([
      `${line(`${piece.rune}% increased ${what === 'Evasion' ? 'Evasion Rating' : what}`, 0, false)} (rune)`
    ])
  }

  const grants = base.implicits.filter((one) => one.startsWith('Grants Skill'))
  const implicits = base.implicits.filter((one) => !one.startsWith('Grants Skill'))
  if (kind === 'tablet') {
    const uses = `${base.implicits[0]}\n${header.uses} ${header.uses === 1 ? 'use' : 'uses'} remaining`
    const said = inPortugueseOfTablet(uses, String(header.uses))
    parts.push(
      isDetailed
        ? [
            say('{ Implicit Modifier }', '{ Modificador Implícito }'),
            ...say(uses, said).split('\n')
          ]
        : say(uses, said)
            .split('\n')
            .map((one) => `${one} (implicit)`)
    )
  } else if (implicits.length > 0) {
    parts.push(
      implicits.flatMap((text, at) => [
        ...(isDetailed && at === 0
          ? [say('{ Implicit Modifier }', '{ Modificador Implícito }')]
          : []),
        line(text, piece.implicitAt) + (isDetailed ? '' : ' (implicit)')
      ])
    )
  }
  for (const text of grants) {
    const skill = /Level (?:\((\d+)-(\d+)\)|(\d+)) (.*)$/.exec(text)
    const at = skill?.[3] ?? String(Math.max(1, Math.min(19, Math.round(piece.itemLevel / 4.3))))
    const name = skill?.[4] ?? text.replace('Grants Skill: ', '')
    parts.push([
      say(
        `Grants Skill: Level ${at} ${name}`,
        `Concede Habilidade: ${NAMES_PT.skills.get(name) ?? name} nível ${at}`
      )
    ])
  }

  if (piece.isUnidentified) {
    parts.push([say('Unidentified', 'Sem Identificação')])
  } else if (affixes.length > 0) {
    const sorted = affixes.toSorted(
      (one, other) => Number(other.mod.type === 'Prefix') - Number(one.mod.type === 'Prefix')
    )
    parts.push(
      (isTurned ? sorted.toReversed() : sorted).flatMap((one) =>
        written(one, line, isDetailed, say)
      )
    )
  }
  if (kind === 'jewel') {
    parts.push([
      say(
        'Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.',
        'Coloque em um engaste de joia atribuído na árvore de habilidades passivas. Clique com o botão direito para remover do engaste.'
      )
    ])
  }
  if (affixes.some(({ made }) => made === 'fractured') && !piece.isUnidentified) {
    parts.push([say('Fractured Item', 'Item Rompido')])
  }
  if (piece.isCorrupted) {
    parts.push([say('Corrupted', 'Corrompido')])
  }
  return parts
    .flatMap((part, at) => (at === 0 ? part : [RULE, ...part]))
    .map((one) => one.split('\n').join('\r\n'))
    .map((one) => one + (/^\{.*\}$/.test(one) ? '\n' : '\r\n'))
    .join('')
}

/** The game writes how many uses are left under what the tablet adds, as one line of its files. */
function inPortugueseOfTablet(text: string, uses: string): string {
  const known = text.replace('\n', ' \n')
  return inPortuguese(hasPortuguese(known) ? known : text, [uses])
}

function written(
  { mod, tier, at, made }: Affix,
  line: (text: string, at: number) => string,
  isDetailed: boolean,
  say: (en: string, pt: string) => string
): readonly string[] {
  const lines = mod.lines.map(({ text }) => line(text, at))
  if (!isDetailed) {
    return lines.map((one) => one + (made === 'explicit' ? '' : ` (${made})`))
  }
  const tags = [...new Set(mod.tags.flatMap((tag) => (TAGS[tag] ? [say(...TAGS[tag])] : [])))]
  const after = tags.length > 0 ? ` — ${tags.join(', ')} }` : ' }'
  if (mod.type === 'Unique') {
    return [say('{ Unique Modifier', '{ Modificador Único') + after, ...lines]
  }
  const [en, pt] = MADE[made]
  const kind = say(`${en}${mod.type}`, mod.type === 'Prefix' ? 'Prefixo' : 'Sufixo')
  const affix = say(mod.affix, NAMES_PT.affixes.get(mod.affix) ?? mod.affix)
  return [
    say(
      `{ ${kind} Modifier "${affix}" (Tier: ${tier})`,
      `{ ${pt}Modificador de ${kind} "${affix}"(Nível: ${tier})`
    ) + after,
    ...lines
  ]
}
export const sampleShape = shapeOf
export { rolled }
