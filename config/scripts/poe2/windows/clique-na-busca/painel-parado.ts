// O app ou a página do painel para com o painel aberto: o clique tem de chegar ao jogo.
import type { WebContents } from 'electron'

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

export async function proveStopped(proof: {
  readonly stops: 'app' | 'page'
  readonly game: { readonly ask: (order: string) => Promise<string[]> }
  readonly panel: { readonly toggle: () => Promise<void>; readonly isOpen: () => boolean }
  readonly page: () => WebContents
  readonly press: (times: number) => Promise<void>
  /** A página não fala mais com o app. */
  readonly hushed: (isHushed: boolean) => void
  readonly say: (what: string, isFine: boolean) => void
}): Promise<void> {
  const { stops, game, panel, page, press, hushed, say } = proof
  const clicks = async (): Promise<number> => Number((await game.ask('cliques'))[1])
  await panel.toggle()
  await wait(800)
  await press(1)
  const before = await clicks()
  if (stops === 'app') {
    // As ordens vão antes: com o app parado, ninguém as daria.
    const answers = [game.ask('esperar 4200'), game.ask('clicar 200 300'), game.ask('cliques')]
    await wait(200)
    const until = Date.now() + 8000
    while (Date.now() < until) {
      // O app parou.
    }
    const got = Number((await Promise.all(answers))[2]![1])
    say(`com o app parado, o jogo recebeu ${got - before} clique(s)`, got === before + 1)
    await wait(1500)
  } else {
    hushed(true)
    void page()
      .executeJavaScript('for (;;) {}')
      .catch(() => {})
    await wait(10_000)
    await game.ask('clicar 200 300')
    const got = await clicks()
    say(`com a página parada, o jogo recebeu ${got - before} clique(s)`, got === before + 1)
  }
  say('o painel que parou se fechou', !panel.isOpen())
  if (!panel.isOpen()) {
    hushed(false)
    await panel.toggle()
    await wait(800)
    await press(1)
  }
}
