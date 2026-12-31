import { levelsInName, momentInName } from './build-parts'

/** What authors call the phases of a guide with no act, map or level in the name. */
const OF_PHASE =
  /(?<!\p{L})(?:(?:early|mid|late|end)[\s-]?game|acts?|atos?|akte?|actos?|actes?|campaign|campanha|level?ling|level\s*up|upando|maps?|mapping|mapas?|atlas|aspirational|aspiracional|min[\s-]?max(?:ed)?|starter|budget|endgame|final|finais|in[ií]cio|fim\s+d[eo]\s+jogo|meio\s+d[eo]\s+jogo)(?!\p{L})/iu

/** Whether a name is of a phase of a guide, by itself. */
export function isPhaseName(name: string): boolean {
  const { from, to } = levelsInName(name)
  return from !== null || to !== null || momentInName(name) !== null || OF_PHASE.test(name)
}
