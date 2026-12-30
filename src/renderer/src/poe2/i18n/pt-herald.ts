/** The explosion the app estimates, what it cannot calculate, and whoever takes no chaos damage. */
export const ptHerald = {
  chaosImmune: 'Imune',
  chaosImmuneWhy: 'Com Chaos Inoculation, dano de caos não faz nada em você.',
  estimate: 'estimativa',
  estimateTitle: '{skill}, estimativa',
  partTitle: '{skill}, só uma parte',
  heraldBeside: '{skill}, estimativa: {damage} por segundo, fora do dano mostrado',
  heraldBesideWhy: 'O dano mostrado é o do ataque, que é maior. O app não soma os dois.',
  heraldLine: '{skill}, estimativa: uma explosão a cada {cycle} s, {hits} acertos por segundo',
  heraldHits:
    'Cada acerto de {source} põe {each} de Decay: {decay} da gema no nível {level}, vezes {increased} de aumento.',
  heraldStored:
    'Em {cycle} s, com {hits} acertos por segundo, juntam {stored} de Decay. A explosão leva {rest} s, sem acertos.',
  heraldExplosion:
    'A explosão dá {explosion} de dano de caos: {stored} de Decay, vezes {scale}. O dano por segundo é ela dividida pelos {cycle} s.',
  heraldMissing:
    "Não entram na conta: os acertos do próprio ataque, dano fixo dos itens, outros inimigos na explosão, a explosão de quem morre, o Decay que sobra e um limite de Decay no inimigo, que os dados não dizem. Num inimigo vivo, a explosão só vem quando você usa Dreamer's Wrath; sem ele, só quando o ataque mata. Conta não conferida no jogo.",
  heraldCycle: 'Segundos entre explosões',
  heraldHitsField: 'Acertos por segundo',
  heraldStart:
    'Valores do app: {hits} acertos por segundo, da velocidade do ataque e da chance de acertar; e {cycle} s, o tempo para juntar {full} de Decay, quando o jogo marca o inimigo.',
  heraldBetween: 'De {min} a {max}',
  heraldUse: 'Usar estes valores',
  heraldReset: 'Voltar aos valores do app',
  heraldFailed: 'Não consegui guardar. Tente de novo.',
  heraldNoRate: 'O motor não diz quantos acertos por segundo o ataque dá. Escreva quantos são.',
  damageCannot: 'O app não sabe calcular',
  damageCannotOf: 'O app não sabe calcular o dano de {skill}.',
  damageStored:
    '{skill} junta algo e devolve como dano. O motor só conta o acerto dela; o que volta como dano o app não sabe calcular.',
  damageZero: 'O motor não tem número de dano para {skill}.',
  numbersEstimate: 'O dano de {skill} é uma estimativa do app, não conferida no jogo.'
}
