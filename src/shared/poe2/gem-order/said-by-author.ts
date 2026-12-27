import { otherSkillIn } from './gem-facts'

export type SaidOfGem = 'main' | 'boss' | null

const CLAUSES = /[\n.;!?]+/
const NOT =
  /(?<!\p{L})(?:not|no|never|don['’]?t|without|except|n[ãa]o|nunca|sem|exceto|instead|swap|replace|remove|drop|troque|trocar|troca|substitua|tire|em vez)(?!\p{L})/iu
/** Only at the beginning: "boosts your main attack" is said of a gem that is not it. */
const MAIN =
  /^\s*(?:(?:this|it|esta|essa|isso|this one)\s+(?:is|é)\s+)?(?:(?:the|your|our|a|o|sua|seu)\s+)?(?:(?:main|primary)\s+(?:attack|skill|spell|damage|dps)|(?:ataque|skill|habilidade|magia|dano)\s+principal)(?!\p{L})(?!['’]s|\s+(?:is|are|comes?|will|can|gets?|uses?|supports?|é|s[ãa]o|vem|usa|fica)(?!\p{L}))/iu
const BOSS =
  /(?<!\p{L})(?:(?:for|against|vs\.?|on|para|contra|em|nos)\s+(?:the\s+|os\s+|big\s+)?(?:boss|bosses|chefe|chefes)|boss(?:ing)?\s+(?:skill|damage|dps|killer)|(?:single[- ]target|alvo\s+[úu]nico))(?!\p{L})/iu

/** All that was written: a group the author only called "Boss". */
const BOSS_ALONE = /^\s*(?:boss(?:es)?|chefes?)\s*$/iu

/** What the author's words on one gem leave no doubt about. Anything else is nothing: their text is
 *  free, and only these two words of ours ever come out of it. */
export function saidOfGem(notes: readonly string[], own = ''): SaidOfGem {
  const clauses = notes.flatMap((note) => note.split(CLAUSES)).filter((clause) => !NOT.test(clause))
  return clauses.some((clause) => MAIN.test(clause))
    ? 'main'
    : clauses.some(
          (clause) => BOSS_ALONE.test(clause) || (BOSS.test(clause) && !otherSkillIn(clause, own))
        )
      ? 'boss'
      : null
}
