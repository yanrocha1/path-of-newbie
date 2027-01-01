// Abre a busca uma vez, para a janela que fica viva existir, e sai.
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { setTimeout as wait } from 'node:timers/promises'
import { windowOfApp } from '../../janela-do-app.mjs'
import { semVez } from './sem-vez.mjs'
const [porta, programa, app] = process.argv.slice(2)
const jogo = spawn(programa, [], { stdio: ['pipe', 'pipe', 'inherit'] })
const falas = createInterface({ input: jogo.stdout })[Symbol.asyncIterator](); const meu = (await falas.next()).value.split(' ')[1]
const pede = async (o) => { jogo.stdin.write(`${o}\n`); return (await falas.next()).value }
await wait(500); await pede('clicar 6 6')
spawn(app, [`--remote-debugging-port=${porta}`], { detached: true, stdio: 'ignore' }).unref()
const w = await windowOfApp(Number(porta)); await wait(6000)
const q = JSON.parse(await pede('janelas')).find((j) => j.classe === 'Chrome_WidgetWin_1' && j.visivel && /Path of Newbie/.test(j.titulo))
console.log('NOTA', await semVez(pede, q.h, meu)); await pede('tecla 120'); await wait(3000)
const t = JSON.parse(await pede('janelas')); const p = t.find((j) => j.classe === 'Chrome_WidgetWin_1' && /Path of Newbie/.test(j.titulo))?.pid
console.log('NOTA vivas antes de atualizar:', t.filter((j) => j.pid === p && j.classe === 'Static' && !j.titulo).length)
await pede('tecla 27'); jogo.stdin.write('sair\n'); w.close(); process.exit(0)
