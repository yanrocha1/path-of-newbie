// What the index of the pictures takes besides the list it is made from: addresses found by hand, kept in
// docs/path-of-newbie/dados/fotos-achadas.json as "kind|name": "address".
import { packAddress, isOfficial } from '../../../../src/main/poe2/game-pictures/picture-address.ts'

const KINDS = ['gem', 'base', 'unique']
/** What a rune does to a base does not change its drawing. */
const RUNES = /^(?:Runeforged|Runemastered) /
const LEVEL = / (?:I|II|III|IV|V)$/

const sorted = (names) =>
  Object.fromEntries(Object.entries(names).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** The index with what was found. Nothing in it is erased: a name that has a picture only changes when the
 *  new one is of the game's own site and the old one is not. `refused`: what is no picture of either site. */
export function withFound(index, found) {
  const next = Object.fromEntries(KINDS.map((kind) => [kind, { ...index[kind] }]))
  const refused = []
  let added = 0
  for (const [key, address] of Object.entries(found)) {
    const at = key.indexOf('|')
    const kind = key.slice(0, at)
    const name = key.slice(at + 1)
    const packed = KINDS.includes(kind) && name ? packAddress(address) : null
    if (!packed) {
      refused.push(key)
      continue
    }
    const has = next[kind][name]
    if (!has || (isOfficial(packed) && !isOfficial(has))) {
      next[kind][name] = packed
      added += 1
    }
  }
  return { index: { ...index, ...next }, added, refused }
}

/** A name without a picture takes the one of what is drawn the same: the base without its rune, and the
 *  same support at another level. */
export function withAlike(index, { bases, gems, levels }) {
  const base = { ...index.base }
  for (const name of bases) {
    const plain = base[name.replace(RUNES, '')]
    if (!base[name] && plain) {
      base[name] = plain
    }
  }
  const gem = { ...index.gem }
  const groups = new Map(levels.flatMap((names) => names.map((name) => [name, names])))
  for (const name of gems) {
    const alike = [
      ...(groups.get(name) ?? []),
      ...(LEVEL.test(name)
        ? gems.filter((one) => one.replace(LEVEL, '') === name.replace(LEVEL, ''))
        : [])
    ]
    const known = alike.map((one) => index.gem[one]).filter(Boolean)
    const picture = known.find(isOfficial) ?? known[0]
    if (!gem[name] && picture) {
      gem[name] = picture
    }
  }
  return { ...index, gem: sorted(gem), base: sorted(base), unique: sorted(index.unique) }
}

/** The base of each unique, from the texts of Path of Building: with no picture of its own, it shows that. */
export function basesOfUniques(texts, bases) {
  const known = new Set(bases)
  const found = {}
  for (const [, block] of texts.join('\n').matchAll(/\[\[\s*\n([\s\S]*?)\]\]/g)) {
    const [name, ...lines] = block.trim().split(/\r?\n/)
    const base = lines
      .map((line) => line.replace(/^(?:\{[^}]*\})+/, ''))
      .find((line) => known.has(line))
    if (base) {
      found[name] = base
    }
  }
  return sorted(found)
}

/** Kinds of weapon the game does not have yet, though its data already names them. */
export const NOT_YET = ['claw', 'oneHandAxe', 'twoHandAxe', 'axe', 'flail', 'trap']

/** The lists of docs/path-of-newbie/IMAGENS-DO-JOGO.md. */
export function pictureReport(index, { names, types, stacks }) {
  const kindOf = new Map(
    Object.entries(types).flatMap(([kind, all]) => all.map((one) => [one, kind]))
  )
  const isNotYet = (kind, name) =>
    NOT_YET.includes(kindOf.get(kind === 'base' ? name : index.uniqueBase?.[name]))
  const parts = [
    ['gem', 'Gemas e suportes', names.gems],
    ['base', 'Bases de peças', [...kindOf.keys()].toSorted()],
    ['unique', 'Únicos', names.uniques]
  ].map(([kind, title, all]) => {
    const without = all.filter((name) => !index[kind][name])
    const pictures = Object.values(index[kind])
    return {
      title,
      total: all.length,
      without,
      later: kind === 'gem' ? [] : without.filter((name) => isNotYet(kind, name)),
      official: pictures.filter(isOfficial).length,
      wiki: pictures.filter((one) => !isOfficial(one)).length
    }
  })
  const list = (title, all) =>
    all.length > 0 ? ['', title, '', ...all.map((name) => `- ${name}`)] : []
  const text = [
    '# Imagens do jogo',
    '',
    `Escrito por \`config/scripts/poe2/juntar-fotos.mjs\`. A lista de partida é a do ${index.source}.`,
    'O app guarda só endereços. A imagem é buscada quando aparece na tela e fica no PC da pessoa. O endereço oficial ganha; o da PoE2 Wiki (poe2wiki.net) entra no que falta. Nos guias da IA, um item pede primeiro o desenho da wiki, que é maior, e uma imagem de assunto vem dela pelo nome do arquivo ([plano](PAGINAS.md)).',
    'Sem imagem, a peça única mostra a da base dela, e o resto mostra o nosso desenho.',
    'A chave `gamePictures` de `src/shared/poe2/app-identity.json` desliga tudo.',
    '',
    '| O quê | Com imagem | De | Sem | Do site oficial | Da PoE2 Wiki |',
    '|---|---|---|---|---|---|',
    ...parts.map(
      ({ title, total, without, official, wiki }) =>
        `| ${title} | ${total - without.length} | ${total} | ${without.length} | ${official} | ${wiki} |`
    ),
    `| Moedas, runas e o resto que empilha | ${stacks} | ${stacks} | 0 | ${stacks} | 0 |`,
    ...parts.flatMap(({ title, without, later }) => [
      '',
      `## ${title}: sem imagem (${without.length})`,
      ...list(
        later.length > 0 ? '### De peças que já existem no jogo' : 'Sem endereço achado até agora.',
        without.filter((name) => !later.includes(name))
      ),
      ...list('### De armas que o jogo ainda não tem', later)
    ])
  ].join('\n')
  return { text: `${text}\n`, parts }
}
