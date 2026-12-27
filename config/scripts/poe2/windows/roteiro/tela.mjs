// O que uma pessoa faz com o app aberto: olhar, apertar, rolar, escrever e tirar foto.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { windowOfApp } from '../janela-do-app.mjs'

/** Os três tamanhos da prova. O primeiro é um notebook de 1366 por 768 em 125%. */
export const TAMANHOS = {
  1093: { width: 1093, height: 614, deviceScaleFactor: 1.25 },
  1440: { width: 1440, height: 900, deviceScaleFactor: 1 },
  1920: { width: 1920, height: 1080, deviceScaleFactor: 1 }
}

export async function abrirTela(porta, pastaDasFotos) {
  const naJanela = await windowOfApp(porta)
  const { command } = naJanela
  mkdirSync(pastaDasFotos, { recursive: true })

  async function tamanho(largura, escala) {
    const medidas = TAMANHOS[largura]
    await command('Emulation.setDeviceMetricsOverride', {
      ...medidas,
      ...(escala ? { deviceScaleFactor: escala } : {}),
      mobile: false
    })
    await wait(600)
  }
  async function foto(nome) {
    const { data } = await command('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(pastaDasFotos, `${nome}.png`), Buffer.from(data, 'base64'))
  }
  /** O meio do que se vê de um elemento, para o mouse. */
  const meio = (seletor) =>
    naJanela(`
      const alvo = document.querySelector(${JSON.stringify(seletor)})
      if (!alvo) throw new Error('não achei ' + ${JSON.stringify(seletor)})
      const { left, top, width, height } = alvo.getBoundingClientRect()
      return { x: left + width / 2, y: top + height / 2, width, height, left, top }
    `)
  const mouse = (type, x, y, mais = {}) =>
    command('Input.dispatchMouseEvent', { type, x, y, ...mais })
  async function clicar(x, y) {
    await mouse('mouseMoved', x, y)
    await mouse('mousePressed', x, y, { button: 'left', clickCount: 1 })
    await mouse('mouseReleased', x, y, { button: 'left', clickCount: 1 })
    await wait(400)
  }
  /** Com o mouse de verdade: os menus não abrem com um clique só de programa. */
  async function apertar(seletor, palavras) {
    const onde = await naJanela(`
      const alvo = await find(${JSON.stringify(seletor)}, ${palavras})
      alvo.scrollIntoView({ block: 'nearest' })
      await wait(150)
      const { left, top, width, height } = alvo.getBoundingClientRect()
      return { x: left + width / 2, y: top + height / 2 }
    `)
    await clicar(onde.x, onde.y)
  }
  async function rolar(x, y, deltaY) {
    await mouse('mouseMoved', x, y)
    await mouse('mouseWheel', x, y, { deltaX: 0, deltaY })
    await wait(500)
  }
  const TECLAS = { Enter: 13, Escape: 27, Control: 17 }
  async function tecla(key, modifiers = 0) {
    const code = /^\d$/.test(key) ? `Digit${key}` : key
    const windowsVirtualKeyCode = TECLAS[key] ?? key.charCodeAt(0)
    const texto = key === 'Enter' ? { text: '\r' } : {}
    for (const type of ['keyDown', 'keyUp']) {
      const dados = { type, key, code, windowsVirtualKeyCode, modifiers }
      await command('Input.dispatchKeyEvent', type === 'keyDown' ? { ...dados, ...texto } : dados)
    }
    await wait(400)
  }
  /** Escreve no campo como quem digita, por cima do que houver. */
  async function escrever(seletor, texto) {
    await naJanela(`
      const campo = document.querySelector(${JSON.stringify(seletor)})
      if (!campo) throw new Error('não achei o campo ' + ${JSON.stringify(seletor)})
      campo.focus(); campo.select()
    `)
    await command('Input.insertText', { text: texto })
    await wait(300)
  }
  const texto = (seletor = 'body') =>
    naJanela(`return document.querySelector(${JSON.stringify(seletor)})?.innerText ?? ''`)

  return { naJanela, command, tamanho, foto, meio, clicar, apertar, rolar, tecla, escrever, texto }
}

export async function ate(segundos, pronto) {
  const fim = Date.now() + segundos * 1000
  for (;;) {
    const valor = await pronto()
    if (valor || Date.now() > fim) {
      return valor
    }
    await wait(300)
  }
}
