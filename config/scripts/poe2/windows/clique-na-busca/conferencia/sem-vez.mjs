// Deixa o app aberto atrás do jogo sem a vez de verdade, mas com a principal ainda ativa dentro dele:
// quando o Windows deixou o app tomar a frente ao abrir, ele é minimizado e volta com o jogo na frente.
import { setTimeout as wait } from 'node:timers/promises'
export async function semVez(pede, principal, jogo) {
  const frente = async () => JSON.parse(await pede('frente')).h
  if ((await frente()) === jogo) return 'o app abriu atrás do jogo'
  await pede(`mensagem ${principal} 274 61472 0 x`); await wait(1000)
  for (let n = 1; n < 6 && (await frente()) !== jogo; n += 1) await pede(`tabs ${n}`)
  await pede('clicar 900 1000'); await wait(300)
  await pede(`mensagem ${principal} 274 61728 0 x`); await wait(1200)
  return `o app tomou a frente ao abrir; minimizado e de volta, na frente ${(await frente()) === jogo ? 'o jogo' : 'outro'}`
}
