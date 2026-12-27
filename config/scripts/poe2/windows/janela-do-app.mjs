// Fala com a janela do app já aberto, pela porta de inspeção.
import { setTimeout as wait } from 'node:timers/promises'

async function appPage(port) {
  for (let second = 0; second < 60; second += 1) {
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`)
      .then((response) => response.json())
      .catch(() => [])
    const page = targets.find(
      // A janelinha por cima do jogo (glance.html) também é uma página do app.
      ({ type, url }) => type === 'page' && !/^devtools|\/glance\.html/.test(url)
    )
    if (page) {
      return page
    }
    await wait(1000)
  }
  throw new Error('o app não abriu a porta de inspeção em 60 s')
}

export async function windowOfApp(port) {
  const socket = new WebSocket((await appPage(port)).webSocketDebuggerUrl)
  await new Promise((opened, failed) => {
    socket.onopen = opened
    socket.onerror = () => failed(new Error('não consegui falar com a janela do app'))
  })
  const waiting = new Map()
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)
    waiting.get(message.id)?.(message)
    waiting.delete(message.id)
  }
  let sent = 0
  /** One command of the inspection port, as the browser names it. */
  async function command(method, params = {}) {
    sent += 1
    const id = sent
    const answer = new Promise((done) => waiting.set(id, done))
    socket.send(JSON.stringify({ id, method, params }))
    const { result, error } = await Promise.race([
      answer,
      wait(90_000, null, { ref: false }).then(() => ({
        error: { message: 'sem resposta em 90 s' }
      }))
    ])
    if (error) {
      throw new Error(error.message)
    }
    return result
  }
  /** Runs in the window. `button` and `label` find by the start of the words on them, in either language. */
  async function inWindow(body) {
    const expression = `(async () => {
      const wait = (ms) => new Promise((done) => setTimeout(done, ms))
      const named = (selector, words) => [...document.querySelectorAll(selector)].find(
        (element) => words.test((element.ariaLabel ?? element.innerText).trim()) && !element.disabled
      )
      const find = async (selector, words) => {
        for (let turn = 0; turn < 60; turn += 1) {
          const found = named(selector, words)
          if (found) return found
          await wait(250)
        }
        throw new Error('não achei ' + words + ' em: ' + document.body.innerText.slice(0, 300))
      }
      const click = async (selector, words) => { (await find(selector, words)).click(); await wait(500) }
      ${body}
    })()`
    const result = await command('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    })
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description)
    }
    return result.result.value
  }
  return Object.assign(inWindow, { command, close: () => socket.close() })
}
