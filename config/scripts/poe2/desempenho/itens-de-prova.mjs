// Itens inventados, no formato que o jogo copia. Cada um tem nome e números próprios.
const BASES = [
  ['Rings', 'Sapphire Ring'],
  ['Amulets', 'Jade Amulet'],
  ['Belts', 'Leather Belt'],
  ['Boots', 'Rough Greaves'],
  ['Gloves', 'Stocky Mitts']
]

export function itemDeProva(vez) {
  const [classe, base] = BASES[vez % BASES.length]
  const nome = `Doom ${String.fromCharCode(65 + (vez % 26))}${vez}`
  return {
    nome,
    texto: `Item Class: ${classe}
Rarity: Rare
${nome}
${base}
--------
Requires: Level 8
--------
Item Level: 30
--------
+${20 + vez} to maximum Life
+${10 + (vez % 20)}% to Fire Resistance
+${11 + (vez % 19)}% to Lightning Resistance
`
  }
}
