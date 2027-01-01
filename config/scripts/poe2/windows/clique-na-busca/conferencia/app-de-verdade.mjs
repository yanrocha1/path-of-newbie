// Com o app instalado e aberto: a busca de verdade por cima do jogo de mentira, com mouse e teclado de verdade.
//   node app-de-verdade.mjs <porta> <saida> <jogo.exe> <sites> <PathOfNewbie.exe>
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { pessoa } from '../../roteiro/pessoa.mjs'
import { abrirTela, ate } from '../../roteiro/tela.mjs'
import { semVez } from './sem-vez.mjs'
const [porta, saida, programa, sites, app] = process.argv.slice(2)
const diz = (ok, t) => console.log(`${ok === null ? 'NOTA ' : ok ? 'certo' : 'ERRADO'} ${t}`)
const b64 = (t) => Buffer.from(t).toString('base64')
const jogo = spawn(programa, [], { stdio: ['pipe', 'pipe', 'inherit'] })
const falas = createInterface({ input: jogo.stdout })[Symbol.asyncIterator]()
const ouvir = async () => (await falas.next()).value
const pede = (o) => (jogo.stdin.write(`${o}\n`), ouvir())
const numeroDoJogo = (await ouvir()).split(' ')[1]
await wait(600)
await pede('clicar 6 6')
// O app abre com o jogo na frente: nunca teve a vez.
spawn(app, [`--remote-debugging-port=${porta}`], { detached: true, stdio: 'ignore' }).unref()
const tela = await abrirTela(Number(porta), join(saida, 'fotos'))
const { naJanela } = tela
const eu = pessoa(tela, '')
await eu.andar('want', 60); await eu.idioma(/^Português/); await eu.andar(null, 150); await eu.limpar()
const estado = await naJanela(`await window.api.poe2CopiedItem.setOn(true); await window.api.poe2Windows.change({ name: 'copyOpens', value: 'whole' }); return (await window.api.poe2Windows.get()).whole`)
console.log('estado', JSON.stringify(estado))

// A principal pode cobrir a tela: a pessoa volta ao jogo pelo Alt+Tab, e só então se confere o resto.
async function clicaNoJogo() {
  for (let n = 0; n < 4 && JSON.parse(await pede('frente')).h !== numeroDoJogo; n += 1) await pede('alttab')
  const ok = JSON.parse(await pede('frente')).h === numeroDoJogo
  if (!ok) diz(null, 'não consegui voltar ao jogo')
  return ok
}
const janelas = async () => JSON.parse(await pede('janelas'))
const frente = async () => JSON.parse(await pede('frente'))
const foto = async (n) => { const f = await pede(`foto ${b64(join(saida, 'fotos', `${n}.png`))}`); console.log(`FOTO ${n} ${f}`) }
let principal
{
  const todas = await janelas()
  principal = todas.find((j) => j.classe === 'Chrome_WidgetWin_1' && j.visivel && /Path of Newbie/.test(j.titulo))
  if (!principal) { console.log(JSON.stringify(todas.filter((j) => j.visivel))); process.exit(1) }
}
const pid = principal.pid
console.log('NOTA', await semVez(pede, principal.h, numeroDoJogo))
const doApp = async () => (await janelas()).filter((j) => j.pid === pid)
const viva = async () => (await doApp()).filter((j) => j.classe === 'Static' && j.titulo === '')
const nome = (j) => (j.h === numeroDoJogo ? 'jogo' : j.h === principal.h ? 'principal' : j.pid === pid ? 'busca' : j.classe)
let letras = ''
const noJogo = async (l, quando) => { await pede(`teclar ${l}`); letras += l; const g = await pede('letras'); diz(g === letras, `${quando}: "${l}" caiu no jogo (${g})`) ; letras = g }
const quemNaFrente = async (q, quando) => { const f = nome(await frente()); diz(f === q, `${quando}: na frente ${f}`); return f === q }
const atras = async (quando) => {
  const v = (await janelas()).filter((j) => j.visivel).map((j) => j.h)
  const fora = v.indexOf(principal.h) < 0 || v.indexOf(principal.h) > v.indexOf(numeroDoJogo)
  diz(fora, `${quando}: a principal ficou atrás do jogo`)
}

async function paginaDaBusca() {
  const alvo = await ate(15, async () => (await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json())).find(({ url }) => /glance\.html#whole/.test(url)))
  if (!alvo) return null
  const fio = new WebSocket(alvo.webSocketDebuggerUrl)
  await new Promise((a, b) => { fio.onopen = a; fio.onerror = b })
  let n = 0; const espera = new Map()
  fio.onmessage = ({ data }) => { const m = JSON.parse(data); espera.get(m.id)?.(m); espera.delete(m.id) }
  const manda = (method, params = {}) => new Promise((ok) => { n += 1; espera.set(n, ok); fio.send(JSON.stringify({ id: n, method, params })); setTimeout(() => ok({}), 8000).unref() })
  const js = async (corpo) => { const r = await manda('Runtime.evaluate', { expression: `(async()=>{${corpo}})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result?.result?.value }
  return { js, fim: () => fio.close(), foto: async (q) => { const r = await manda('Page.captureScreenshot', { format: 'png' }); if (r.result) writeFileSync(join(saida, 'fotos', `${q}.png`), Buffer.from(r.result.data, 'base64')) } }
}
const ANEL = (n) => `Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nRequires: Level 8\n--------\nItem Level: 30\n--------\n+25% to Cold Resistance (implicit)\n--------\n+${n} to maximum Life\n+28% to Fire Resistance\n+22% to Lightning Resistance\n`.replaceAll('\n', '\r\n')
const copia = (n) => pede(`copiar ${b64(ANEL(n))}`)
const pedidos = () => (existsSync(join(sites, 'pedidos.jsonl')) ? readFileSync(join(sites, 'pedidos.jsonl'), 'utf8').split('\n').filter((l) => l.includes('/search/')).length : 0)

// Quem chama a principal de propósito: o app aberto de novo, a bandeja, o Alt+Tab.
async function chamar(quando) {
  for (const [como, faz] of [
    ['Alt+Tab', () => pede('alttab')],
    ['abrir o app de novo', () => pede(`abrir ${b64(app)}`)],
    ['clique na bandeja', async () => {
      const b = (await doApp()).find((j) => /NotifyIconHost/i.test(j.classe))
      if (!b) { diz(null, 'não achei a janela da bandeja'); return }
      for (const id of [1, 2, 3]) for (const m of [0x201, 0x202, 0x400]) await pede(`mensagem ${b.h} ${0x8001} ${id} ${m}`)
      await wait(600)
    }]
  ]) {
    await clicaNoJogo()
    diz(null, `${quando}, ${como}: antes, na frente ${nome(await frente())}`); await faz(); await wait(900)
    const veio = await quemNaFrente('principal', `${quando}, ${como}`)
    const tem = await naJanela('return document.hasFocus()')
    diz(tem, `${quando}, ${como}: o teclado ficou com a principal`)
    if (!veio) await foto(`nao-veio-${quando}-${como}`.replace(/\W+/g, '-'))
  }
  await clicaNoJogo()
}
console.log('janelas do app no começo', JSON.stringify((await doApp()).filter((j) => j.visivel || j.classe === 'Static')))
await quemNaFrente('jogo', 'começo')
diz((await viva()).length === 0, 'antes da primeira busca, a janela que fica viva ainda não existe')
const pesoAntes = JSON.parse(await pede(`peso ${pid}`))

async function busca(forma, n) {
  console.log(`== ${forma}`)
  const antes = pedidos()
  await copia(n)
  const p = await paginaDaBusca()
  if (!p) {
    diz(false, `${forma}: a busca não abriu`); await foto(`nao-abriu-${forma}`)
    console.log('alvos', JSON.stringify((await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json())).map(({ type, url }) => `${type} ${url.slice(-60)}`)))
    console.log('cartão', JSON.stringify(await naJanela(`const s = await window.api.poe2CopiedItem.get(); return { ...s, card: s.card && { ...s.card, text: undefined, result: undefined } }`)).slice(0, 1500))
    console.log('janelas', JSON.stringify(await naJanela(`return await window.api.poe2Windows.get()`)).slice(0, 900))
    console.log('frente', JSON.stringify(await frente()), 'do app', JSON.stringify(await doApp()).slice(0, 2500)); return
  }
  const pronta = await ate(20, () => p.js(`return document.querySelectorAll('.search-by-lines input[inputmode]').length`))
  await wait(1500)
  diz(pronta > 0, `${forma}: a busca do app abriu, com ${pronta} campos`)
  await quemNaFrente('jogo', `${forma} aberta`); await atras(`${forma} aberta`)
  await p.foto(`busca-${forma}`); await foto(`tela-${forma}`)
  const v = await viva(); diz(v.length === 1, `${forma}: janelas vivas que ninguém vê: ${v.length}, visível ${v[0]?.visivel}, na barra ou no Alt+Tab ${v[0]?.naBarra}`)
  diz((await doApp()).filter((j) => j.naBarra).every((j) => j.h === principal.h), `${forma}: do app, só a principal está na barra e no Alt+Tab`)
  await ate(25, () => p.js(`return !/Buscando no site|vendo no site/.test(document.body.innerText)`)); await wait(600)
  console.log('medidas', JSON.stringify(await p.js(`const e = [...document.querySelectorAll('button')].find((b) => /^Buscar/.test(b.innerText.trim())); const r = e?.getBoundingClientRect(); return { dentro: [innerWidth, innerHeight], tela: [screen.width, screen.height], util: screen.availHeight, em: [screenX, screenY], escala: devicePixelRatio, buscar: r && [Math.round(r.top), Math.round(r.bottom)] }`)))
  await p.foto(`pronta-${forma}`); await foto(`pronta-${forma}`)
  // O mouse só passa por cima.
  const campos = await p.js(`return [...document.querySelectorAll('.search-by-lines input[inputmode]')].map((e, i) => { const r = e.getBoundingClientRect(); return { i, morto: e.disabled, v: e.value, x: (screenX + r.left + r.width / 2) * devicePixelRatio, y: (screenY + r.top + r.height / 2) * devicePixelRatio } })`)
  for (const c of campos.slice(0, 6)) await pede(`mover ${Math.round(c.x)} ${Math.round(c.y)}`)
  await quemNaFrente('jogo', `${forma}, mouse por cima`); await noJogo('q', `${forma}, mouse por cima`)
  // Digitar em cada campo.
  const ligados = campos.filter((c) => !c.morto)
  for (const [vez, { i: qual }] of ligados.slice(0, 4).entries()) {
    const c = await p.js(`const e = document.querySelectorAll('.search-by-lines input[inputmode]')[${qual}]; e.scrollIntoView({ block: 'nearest' }); await new Promise((d) => setTimeout(d, 300)); const r = e.getBoundingClientRect(); return { i: ${qual}, v: e.value, x: (screenX + r.left + r.width / 2) * devicePixelRatio, y: (screenY + r.top + r.height / 2) * devicePixelRatio }`)
    await pede(`clicar ${Math.round(c.x)} ${Math.round(c.y)}`)
    await quemNaFrente('busca', `${forma}, campo ${c.i} clicado`); await atras(`${forma}, campo ${c.i} clicado`)
    await pede('tecla 36'); await pede('tecla 46'); for (let k = 0; k < 4; k += 1) await pede('tecla 46')
    const numero = String(11 + vez)
    await pede(`teclar ${numero}`)
    const ficou = await p.js(`return document.querySelectorAll('.search-by-lines input[inputmode]')[${c.i}].value`)
    diz(ficou === numero, `${forma}, campo ${c.i}: tinha "${c.v}", digitei ${numero}, ficou "${ficou}"`)
    diz((await pede('letras')) === letras, `${forma}, campo ${c.i}: nada caiu no jogo`)
  }
  await p.foto(`digitada-${forma}`)
  await foto(`digitada-${forma}`)
  const b = await p.js(`const e = [...document.querySelectorAll('button')].find((b) => /^Buscar/.test(b.innerText.trim())); if (!e) return null; const r = e.getBoundingClientRect(); return { morto: e.disabled || e.ariaDisabled, x: (screenX + r.left + r.width / 2) * devicePixelRatio, y: (screenY + r.top + r.height / 2) * devicePixelRatio }`)
  const jaForam = pedidos()
  if (b) { await pede(`clicar ${Math.round(b.x)} ${Math.round(b.y)}`); await ate(12, () => pedidos() > jaForam); diz(pedidos() > jaForam, `${forma}: Buscar mandou ${pedidos() - jaForam} busca ao site de mentira (antes ${jaForam - antes})`) } else diz(null, `${forma}: não achei o botão Buscar`)
  await wait(1200); await p.foto(`buscou-${forma}`); await atras(`${forma}, depois de Buscar`)
  await pede('tecla 27'); await wait(500)
  await quemNaFrente('jogo', `${forma}, Esc`); await noJogo('w', `${forma}, depois do Esc`)
  p.fim()
}
const passo = async (t, f) => { try { await f() } catch (e) { diz(false, `${t}: parou em ${e.message}`); await foto(`parou-${t}`) } }
await passo('inteira', () => busca('whole', 45))
await passo('depois', () => chamar('depois da busca'))
await naJanela(`await window.api.poe2Windows.change({ name: 'copyOpens', value: 'column' })`)
await passo('coluna', () => busca('column', 46))
// O app não deixa ligar "fechar para a bandeja" (ipc-guard.ts): fechar é sair. O que existe é minimizar.
console.log('== principal minimizada')
await passo('minimizada', async () => {
  await pede(`mensagem ${principal.h} 274 61472 0`); await wait(1200); await clicaNoJogo()
  diz((await doApp()).find((j) => j.h === principal.h)?.minimizada, 'a principal está minimizada')
  await pede('tecla 120'); const p = await paginaDaBusca(); await wait(1500)
  diz(!!p, 'F9 abre a busca'); await pede('clicar 400 300'); await atras('minimizada, clique na busca'); p?.fim()
  await pede('tecla 27'); await wait(500); await clicaNoJogo()
  await chamar('minimizada')
})
console.log('== memória')
await passo('memoria', async () => {
  const peso = async () => JSON.parse(await pede(`peso ${pid}`))
  await clicaNoJogo(); await wait(3000)
  const p1 = await peso()
  const abre = async (vezes) => { for (let n = 0; n < vezes; n += 1) { await pede('tecla 120'); await wait(450); await pede('tecla 120'); await wait(150) } await wait(3000) }
  await abre(20); const p2 = await peso(); await abre(20); const p3 = await peso()
  diz((await viva()).length === 1, `40 aberturas: ${(await viva()).length} janela viva`)
  diz(null, `processo principal: começo ${JSON.stringify(pesoAntes)}; antes ${JSON.stringify(p1)}; +20 ${JSON.stringify(p2)}; +40 ${JSON.stringify(p3)}`)
})
console.log('== a janela viva recebe um pedido de fechar (taskkill sem /F manda a todas)')
await passo('wmclose', async () => {
  await clicaNoJogo(); const [v] = await viva(); await pede(`mensagem ${v.h} 16 0 0`); await wait(500)
  diz(null, `sobrou viva: ${(await viva()).length}`)
  await chamar('sem a janela viva').catch(() => {})
  await pede('tecla 120'); const p = await paginaDaBusca(); await wait(1500); await pede('clicar 400 300'); await atras('sem a janela viva, clique na busca'); p?.fim(); await pede('tecla 27')
})
jogo.stdin.write('sair\n'); naJanela.close()
console.log('FIM'); process.exit(0)
