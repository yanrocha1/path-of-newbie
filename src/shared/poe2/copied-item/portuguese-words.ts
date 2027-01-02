/** What the game's window writes around the mods of an item, in Portuguese and in English. From the
 *  game's own texts as Exiled Exchange 2 (MIT) keeps them, and checked against items really copied. */
export const LABELS_BACK: Readonly<Record<string, string>> = {
  'Nível do Item': 'Item Level',
  Encaixes: 'Sockets',
  Qualidade: 'Quality',
  'Dano Físico': 'Physical Damage',
  'Dano Elemental': 'Elemental Damage',
  'Dano Elétrico': 'Lightning Damage',
  'Dano de Frio': 'Cold Damage',
  'Dano de Fogo': 'Fire Damage',
  'Dano de Caos': 'Chaos Damage',
  'Chance de Golpe Crítico': 'Critical Hit Chance',
  'Ataques por Segundo': 'Attacks per Second',
  'Tempo de Recarga': 'Reload Time',
  Armadura: 'Armour',
  Evasão: 'Evasion Rating',
  'Escudo de Energia': 'Energy Shield',
  'Salvaguarda Rúnica': 'Runic Ward',
  'Chance de Bloqueio': 'Block chance',
  Espírito: 'Spirit',
  'Espaços de Patuás': 'Charm Slots',
  'Tamanho da Pilha': 'Stack Size',
  Nota: 'Note',
  // Of a jewel: not seen in the game yet, and a guess by its other texts.
  'Limitado a': 'Limited to',
  Raio: 'Radius',
  // Of a waystone, as the official site in Portuguese writes them.
  'Nível dos Monstros': 'Monster Level',
  'Renascimentos Disponíveis': 'Revives Available',
  'Raridade de Itens': 'Item Rarity',
  'Tamanho de Grupos de Monstros': 'Pack Size',
  'Raridade de Monstros': 'Monster Rarity',
  'Efetividade dos Monstros': 'Monster Effectiveness',
  'Chance de obtenção de Pedra-guia': 'Waystone Drop Chance',
  // Not seen on the site.
  'Chance de Queda de Pedra-guia': 'Waystone Drop Chance'
}

export const RARITIES_BACK: Readonly<Record<string, string>> = {
  Normal: 'Normal',
  Mágico: 'Magic',
  Raro: 'Rare',
  Único: 'Unique',
  Gema: 'Gem',
  Moeda: 'Currency',
  'Carta de Adivinhação': 'Divination Card',
  Missão: 'Quest'
}

/** Whole lines of their own. */
export const MARKS_BACK: Readonly<Record<string, string>> = {
  Corrompido: 'Corrupted',
  'Corrompido Duas Vezes': 'Twice Corrupted',
  Espelhado: 'Mirrored',
  Santificado: 'Sanctified',
  'Item Rompido': 'Fractured Item',
  'Não Modificável': 'Unmodifiable',
  'Único Metalizado': 'Foil Unique',
  'Sem Identificação': 'Unidentified',
  'Prefixo Profanado': 'Desecrated Prefix',
  'Sufixo Profanado': 'Desecrated Suffix'
}

/** Of the line above a mod, when the person copies with the details. */
export const MOD_KINDS_BACK: Readonly<Record<string, string>> = {
  'Modificador de Prefixo': 'Prefix Modifier',
  'Modificador de Sufixo': 'Suffix Modifier',
  'Modificador Implícito': 'Implicit Modifier',
  'Modificador Único': 'Unique Modifier',
  'Modificador Único Vaal': 'Vaal Unique Modifier',
  'Melhoria de Corrupção': 'Corruption Enhancement',
  Melhoria: 'Enhancement'
}

export const MOD_ORIGINS_BACK: Readonly<Record<string, string>> = {
  'Rompido:': 'Fractured',
  'Profanado:': 'Desecrated',
  Criou: 'Crafted'
}

export const TAGS_BACK: Readonly<Record<string, string>> = {
  Afecção: 'Ailment',
  Armadura: 'Armour',
  Ataque: 'Attack',
  Atributo: 'Attribute',
  Aura: 'Aura',
  Caos: 'Chaos',
  Conjurador: 'Caster',
  Crítico: 'Critical',
  Dano: 'Damage',
  Elemental: 'Elemental',
  Eletricidade: 'Lightning',
  'Escudo de Energia': 'Energy Shield',
  Evasão: 'Evasion',
  Fogo: 'Fire',
  Frio: 'Cold',
  Físico: 'Physical',
  Lacaio: 'Minion',
  Mana: 'Mana',
  Patuá: 'Charm',
  Queda: 'Drop',
  Resistência: 'Resistance',
  Velocidade: 'Speed',
  Vida: 'Life'
}

export const REQUIREMENTS_BACK: Readonly<Record<string, string>> = {
  Nível: 'Level',
  For: 'Str',
  Des: 'Dex',
  Int: 'Int',
  Força: 'Strength',
  Destreza: 'Dexterity',
  Inteligência: 'Intelligence'
}

/** The game's files that the app reads have no relics. As the pretend items of the proof have them: one with
 *  another name stays as it is. */
export const RELICS_BACK: Readonly<Record<string, string>> = {
  'Relíquia Urna': 'Urn Relic',
  'Relíquia Vaso': 'Vase Relic',
  'Relíquia Selo': 'Seal Relic'
}

/** What flasks and charms say of themselves, as in the items really copied: life flasks and one charm. That
 *  of a mana flask was not seen: it is taken to be as that of life. */
export const USES_BACK: readonly (readonly [said: RegExp, english: string])[] = [
  [
    /^Recupera (\S+(?: \(augmented\))?) de Vida em (\S+) Segundos?$/,
    'Recovers $1 Life over $2 Seconds'
  ],
  [
    /^Recupera (\S+(?: \(augmented\))?) de Mana em (\S+) Segundos?$/,
    'Recovers $1 Mana over $2 Seconds'
  ],
  [
    /^Consome (\d+(?: \(augmented\))?) de (\d+(?: \(augmented\))?) Cargas ao usar$/,
    'Consumes $1 of $2 Charges on use'
  ],
  [/^(\d+) Carga\(s\) no Momento$/, 'Currently has $1 Charges'],
  [/^Dura (\S+) Segundos$/, 'Lasts $1 Seconds']
]
