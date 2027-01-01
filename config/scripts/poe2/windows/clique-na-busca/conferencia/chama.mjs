// Cada rodada abre o app com o jogo na frente, abre a busca sem clicar nela (a janela viva fica com a vez
// dentro do app), fecha com Esc e chama a principal de um jeito só. Depois fecha o app pelo X.
//   node chama.mjs <porta> <jogo.exe> <PathOfNewbie.exe> <alttab|abrir|bandeja|barra>
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { windowOfApp } from '../../janela-do-app.mjs'
import { semVez } from './sem-vez.mjs'
const [porta, programa, app, como] = process.argv.slice(2)
const diz = (ok, t) => console.log(`${ok ? 'certo' : 'ERRADO'} ${como}: ${t}`)
setTimeout(() => { diz(false, 'demorou demais'); process.exit(1) }, 75_000)
const jogo = spawn(programa, [], { stdio: ['pipe', 'pipe', 'inherit'] })
const falas = createInterface({ input: jogo.stdout })[Symbol.asyncIterator]()
const meu = (await falas.next()).value.split(' ')[1]
const pede = async (o) => { jogo.stdin.write(`${o}\n`); return (await falas.next()).value }
await wait(500); await pede('clicar 6 6')
spawn(app, [`--remote-debugging-port=${porta}`], { detached: true, stdio: 'ignore' }).unref()
const w = await windowOfApp(Number(porta)); await wait(5000)
await w(`await window.api.poe2CopiedItem.setOn(true); await window.api.poe2Windows.change({ name: 'copyOpens', value: 'whole' })`)
const todas = async () => JSON.parse(await pede('janelas')); const frente = async () => JSON.parse(await pede('frente')).h
const p = (await todas()).find((j) => j.classe === 'Chrome_WidgetWin_1' && /Path of Newbie/.test(j.titulo) && j.visivel)
console.log('NOTA', await semVez(pede, p.h, meu))
diz((await frente()) === meu, 'o jogo está na frente')
const t = `Item Class: Rings\r\nRarity: Rare\r\nDoom Loop\r\nSapphire Ring\r\n--------\r\nRequires: Level 8\r\n--------\r\nItem Level: 30\r\n--------\r\n+25% to Cold Resistance (implicit)\r\n--------\r\n+${40 + como.length} to maximum Life\r\n+28% to Fire Resistance\r\n+22% to Lightning Resistance\r\n`
await pede(`copiar ${Buffer.from(t).toString('base64')}`)
let aberta = false
for (let n = 0; n < 40 && !aberta; n += 1) { await wait(300); aberta = (await todas()).filter((j) => j.pid === p.pid && j.visivel && j.classe === 'Chrome_WidgetWin_1').length > 1 }
await wait(1200)
const doApp = (await todas()).filter((j) => j.pid === p.pid); const viva = doApp.filter((j) => j.classe === 'Static' && !j.titulo)
diz(aberta && viva.length === 1, `busca aberta ${aberta}, janelas vivas ${viva.length}`)
diz(viva.every((j) => !j.visivel && !j.naBarra) && doApp.filter((j) => j.naBarra).every((j) => j.h === p.h), 'a viva não é vista, nem está na barra ou no Alt+Tab; do app, só a principal')
diz((await frente()) === meu, 'busca aberta, o jogo segue na frente')
if (como === 'mouse') {
  for (let n = 0; n < 40; n += 1) await pede(`mover ${150 + n * 15} ${150 + (n % 8) * 40}`)
  await pede('teclar jogo'); diz((await frente()) === meu && (await pede('letras')) === 'jogo', `40 passadas do mouse por cima: o jogo ficou na frente e recebeu "${await pede('letras')}"`)
}
await pede('tecla 27'); await wait(600)
diz((await frente()) === meu, 'Esc, o jogo segue na frente')
if (como === 'alttab') { let n = 1; do { for (let v = 0; v < 5 && (await frente()) !== meu; v += 1) await pede(`tabs ${v + 1}`); await pede(`tabs ${n}`); n += 1 } while (n < 6 && (await frente()) !== p.h); console.log(`NOTA alttab: a principal é a ${n - 1}ª do Alt+Tab`) }
if (como === 'abrir') await pede(`abrir ${Buffer.from(app).toString('base64')}`)
if (como === 'bandeja') { const b = doApp.find((j) => /NotifyIconHost/.test(j.classe)); for (const id of [1, 2, 3]) for (const m of [0x201, 0x202, 0x400]) await pede(`mensagem ${b.h} 32769 ${id} ${m}`) }
if (como === 'barra') console.log('NOTA barra:', await pede('barra'))
if (como !== 'mouse') {
  await wait(1200)
  diz((await frente()) === p.h, 'a principal veio para a frente')
  diz(await w('return document.hasFocus()'), 'o teclado ficou com ela')
}
w.close(); await pede(`mensagem ${p.h} 16 0 0`)
let fora = false; const ini = Date.now()
while (!fora && Date.now() - ini < 25_000) { await wait(400); fora = (await todas()).every((j) => j.pid !== p.pid) }
diz(fora, `fechado pelo X em ${((Date.now() - ini) / 1000).toFixed(1)} s, com a janela viva`)
jogo.stdin.write('sair\n'); process.exit(0)
