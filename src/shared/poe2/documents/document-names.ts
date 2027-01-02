import type { ListKind, Subject } from './document-types'

export const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')

export type HeadKind = 'page' | 'tab' | 'compare' | 'sources' | ListKind

// The first of each is the one the AI is taught; the others are what it writes by mistake.
const HEADS: Record<HeadKind, readonly string[]> = {
  page: ['pagina', 'page', 'abertura', 'capa', 'documento', 'document', 'opening'],
  tab: ['aba', 'tab', 'parte', 'ato', 'act'],
  steps: ['passos', 'steps', 'passo', 'step', 'passoapasso', 'lista'],
  aside: ['lado', 'aside', 'side', 'aolado', 'coluna', 'naoesquecer', 'lembretes', 'checklist'],
  items: ['itens', 'items', 'item', 'gemas', 'gems', 'pecas', 'itensegemas'],
  cards: ['cartoes', 'cards', 'cartao', 'card', 'blocos'],
  flow: ['sequencia', 'sequence', 'ordem', 'order', 'flow', 'fluxo'],
  compare: ['comparacao', 'compare', 'comparison', 'comparar', 'tabela', 'table'],
  care: ['cuidados', 'cuidado', 'care', 'warnings', 'warning', 'avisos', 'atencao', 'erros'],
  feature: ['destaque', 'feature', 'highlight', 'destaques'],
  band: ['faixa', 'band', 'banner', 'strip'],
  gallery: ['galeria', 'gallery', 'vitrine', 'showcase'],
  timeline: ['linhadotempo', 'timeline', 'cronologia', 'linha'],
  sources: ['fontes', 'sources', 'fonte', 'source', 'referencias', 'references', 'links']
}

const SUBJECT_NAMES: Record<Exclude<Subject, 'other'>, readonly string[]> = {
  campaign: ['campanha', 'campaign', 'leveling', 'atos', 'historia'],
  build: ['build', 'personagem', 'character', 'classe'],
  items: ['itens', 'items', 'item', 'equipamento', 'gear', 'pecas'],
  crafting: ['criacao', 'crafting', 'craft', 'criacaodeitens', 'forja'],
  gems: ['gemas', 'gems', 'habilidades', 'skills'],
  tree: ['arvore', 'tree', 'passivas', 'passives', 'ascendencia'],
  maps: ['mapas', 'maps', 'endgame', 'atlas', 'fimdejogo'],
  currency: ['moedas', 'currency', 'economia', 'economy', 'dinheiro', 'trocas', 'trade']
}

export const FIELDS = {
  title: ['titulo', 'title', 'nome', 'name'],
  about: ['promessa', 'resumo', 'about', 'summary', 'promise', 'descricao', 'description'],
  version: ['versao', 'version', 'versaodojogo', 'gameversion', 'patch'],
  className: ['classe', 'class', 'ascendencia', 'ascendancy'],
  subject: ['assunto', 'subject', 'tema', 'topic'],
  numbers: ['numeros', 'numbers'],
  bonus: ['bonus', 'bonuspermanente'],
  skip: ['pule', 'skip', 'pular'],
  where: ['onde', 'where'],
  gain: ['ganho', 'gain', 'ganha', 'recompensa', 'reward'],
  hint: ['dica', 'hint', 'tip'],
  level: ['nivel', 'level', 'nv'],
  picture: ['imagem', 'image', 'picture', 'figura'],
  columns: ['colunas', 'columns'],
  spoiler: ['spoiler', 'spoilers'],
  unsure: ['naoconfirmado', 'unconfirmed', 'incerto']
} as const satisfies Record<string, readonly string[]>
export type Field = keyof typeof FIELDS

const pairsOf = <Of extends string>(names: Readonly<Record<Of, readonly string[]>>) =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the record's own keys.
  (Object.entries(names) as [Of, readonly string[]][]).flatMap(([of, all]) =>
    all.map((name) => [name, of] as const)
  )

const HEAD_BY_NAME = new Map(pairsOf(HEADS))
const FIELD_BY_NAME: ReadonlyMap<string, Field> = new Map(pairsOf(FIELDS))
const SUBJECT_BY_NAME = new Map(pairsOf(SUBJECT_NAMES))

/** How many letters to change, add, drop or swap; anything over `most` is only more than it. */
function lettersApart(one: string, other: string, most: number): number {
  if (Math.abs(one.length - other.length) > most) {
    return most + 1
  }
  let row = Array.from({ length: other.length + 1 }, (_, at) => at)
  let above: number[] = []
  for (let i = 1; i <= one.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= other.length; j += 1) {
      const isSwap = i > 1 && j > 1 && one[i - 1] === other[j - 2] && one[i - 2] === other[j - 1]
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + (one[i - 1] === other[j - 1] ? 0 : 1),
        isSwap ? above[j - 2]! + 1 : most + 1
      )
    }
    above = row
    row = next
  }
  return row[other.length]!
}

function nearest<Of>(names: ReadonlyMap<string, Of>, written: string): Of | null {
  const asked = fold(written)
  const known = names.get(asked)
  if (known !== undefined || asked.length < 4 || asked.length > 24) {
    return known ?? null
  }
  const most = asked.length > 6 ? 2 : 1
  let best: { of: Of; apart: number } | null = null
  for (const [name, of] of names) {
    const apart = name.length < 4 ? most + 1 : lettersApart(asked, name, most)
    if (apart <= most && (best === null || apart < best.apart)) {
      best = { of, apart }
    }
  }
  return best?.of ?? null
}

export const headKind = (written: string): HeadKind | null => nearest(HEAD_BY_NAME, written)
/** Without guessing: in a sentence, "Nota: ..." is no field. */
export const fieldNamed = (written: string): Field | null =>
  FIELD_BY_NAME.get(fold(written)) ?? null
export const subjectNamed = (written: string): Subject =>
  nearest(SUBJECT_BY_NAME, written) ??
  written.split(/[\s,/]+/).flatMap((word) => SUBJECT_BY_NAME.get(fold(word)) ?? [])[0] ??
  'other'
