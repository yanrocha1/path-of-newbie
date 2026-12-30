// node docs/path-of-newbie/visual/painel/fotos.mjs <pasta de saída>
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const pasta = process.argv[2] ?? '.'
const pagina = new URL('painel.html', import.meta.url).href
const navegador = await chromium.launch({ headless: true })
for (const qual of ['simples', 'medio', 'completo']) {
  for (const [nome, escala] of [['1920', 1], ['celular', 3]]) {
    const aba = await navegador.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: escala
    })
    await aba.goto(`${pagina}?${qual}`)
    await aba.evaluate(() => document.fonts.ready)
    const painel = await aba.locator('.painel').boundingBox()
    const corte = { x: painel.x - 12, y: painel.y - 12, width: painel.width + 24, height: painel.height + 24 }
    await aba.screenshot({
      path: join(pasta, `${qual}-${nome}.png`),
      ...(nome === 'celular' && { clip: corte })
    })
    if (nome === '1920') {
      const cobre = await aba.evaluate(() => {
        const p = document.querySelector('.painel').getBoundingClientRect()
        return [...document.querySelectorAll('.livre')]
          .filter((um) => {
            const l = um.getBoundingClientRect()
            return p.left < l.right && p.right > l.left && p.top < l.bottom && p.bottom > l.top
          })
          .map((um) => um.textContent)
      })
      const letras = await aba.evaluate(() =>
        Math.min(...[...document.querySelectorAll('.painel *')].map((um) => parseFloat(getComputedStyle(um).fontSize))))
      console.log(qual, painel, 'cobre:', cobre.join(', ') || 'nada', 'menor letra:', letras)
    }
    await aba.close()
  }
}
await navegador.close()
