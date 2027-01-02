// O que se repete no roteiro: passar pelo primeiro uso, abrir Ajustes, começar uma conversa e perguntar.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { RAIZ } from './combinados.mjs'
import { conferir } from './livro.mjs'
import { ate } from './tela.mjs'

const exemplo = () => {
  const testes = readFileSync(join(RAIZ, 'src/main/poe2/engine/pob-engine.test.ts'), 'utf8')
  const xml = /SAMPLE_RANGER_XML = `([\s\S]*?)`/.exec(testes)?.[1]
  conferir(xml, 'não achei a build de exemplo nos testes do motor')
  return xml
}
/** A build que os testes do motor usam. */
export const xmlDaBuild = exemplo
export const PERGUNTA = 'textarea[aria-label^="Pergunte"]'
/** O nome que a pessoa dá ao bot no primeiro uso. */
export const BOT = 'Botinho'

export function pessoa(tela, pastaDaIa) {
  const { naJanela } = tela
  const passoAtual = () => naJanela(`return document.querySelector('.setup')?.dataset.step ?? null`)
  /** Só no passo que foi visto: alguns passam sozinhos, e o clique pularia o seguinte. Enquanto o app
   *  procura o programa da IA, o botão diz Pular, e quem quer a IA espera. */
  const continuar = (passo) =>
    naJanela(`
      if ((document.querySelector('.setup')?.dataset.step ?? null) !== ${JSON.stringify(passo)}) return
      const botao = document.querySelector('.setup main > footer > button')
      const pularia = ${passo === 'connector'} && botao?.dataset.kind === 'plain'
      if (botao && !botao.disabled && !pularia) botao.click()
      await wait(700)
    `)

  /** O que o app não deixa passar sem resposta. */
  const responder = {
    want: () => naJanela(`await click('.setup-two button', /^Criar meu assistente/)`),
    bot: () => tela.escrever('.setup-bot input:not([type])', BOT)
  }

  /** O idioma fica atrás de um botão do primeiro uso, junto dos spoilers e do apelido. */
  async function idioma(qual) {
    await tela.apertar('.setup button', /^(Idioma e spoilers|Language and spoilers)/)
    await naJanela(`
      const lista = await find('dialog[open] select', /./)
      const opcao = [...lista.options].find((e) => ${qual}.test(e.text))
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(lista, opcao.value)
      lista.dispatchEvent(new Event('change', { bubbles: true })); await wait(500)
    `)
    await tela.tecla('Escape')
  }

  /** Anda no primeiro uso até o passo pedido (null: até o fim). O que cada passo pede vem em `fazer`. */
  async function andar(alvo, segundos, fazer = {}) {
    const vistos = []
    await ate(segundos, async () => {
      const passo = await passoAtual()
      if (passo === alvo) {
        return true
      }
      if (vistos.at(-1) !== passo) {
        vistos.push(passo)
        await (fazer[passo] ?? responder[passo])?.()
      }
      await continuar(passo)
      return false
    })
    conferir(
      (await passoAtual()) === alvo,
      `parou no passo ${await passoAtual()}: ${vistos.join(', ')}`
    )
    return vistos
  }

  /** Fecha o que estiver aberto por cima da tela. */
  async function limpar() {
    for (let vez = 0; vez < 4; vez += 1) {
      const aberto = await naJanela(
        `return !!document.querySelector('dialog[open], [role=dialog], [role=menu]:not([popover]), [popover]:popover-open')`
      )
      if (!aberto) {
        return
      }
      await tela.tecla('Escape')
    }
  }
  const aba = (nome) =>
    naJanela(`
      const aba = document.querySelector('.tab-band [data-tab="${nome}"]')
      if (!aba) throw new Error('não há a aba ${nome}')
      aba.click(); await wait(1500)
    `)
  async function ajustes(pagina) {
    await tela.apertar('.po-bar button', /^Ajustes/)
    await naJanela(`await click('nav button', ${pagina}); await wait(500)`)
  }

  /** A conversa começa fechada: o bot da barra a abre. */
  async function abrirConversa() {
    if (await naJanela(`return !document.querySelector('.shell.talking')`)) {
      await tela.apertar('.po-bar .po-bot-button', /./)
      await naJanela('await wait(700)')
    }
  }
  /** O que fica nos três pontos da conversa. */
  async function daConversa(qual) {
    await tela.apertar('.chat-top button[data-more]', /./)
    await tela.apertar('.chat-top [role=menuitem]', qual)
  }

  async function novaConversa(acessoTotal) {
    await abrirConversa()
    // Logo depois de trocar de build, o app ainda volta para a conversa de antes.
    const vazia = await ate(20, async () => {
      if (!/Por onde começamos\?/.test(await tela.texto('.chat-stage'))) {
        await daConversa(/^Nova conversa/).catch(() => tela.tecla('Escape'))
        await naJanela('await wait(1200)')
      }
      return /Por onde começamos\?/.test(await tela.texto())
    })
    conferir(vazia, 'a conversa nova não abriu')
    if (acessoTotal) {
      await tela.apertar('form button', /^Permissões/)
      await tela.apertar('[role^=menuitem]', /^Acesso total/)
      await tela.apertar('dialog button, [role=alertdialog] button', /^Ligar Acesso total/)
    }
  }
  async function perguntar(texto) {
    await abrirConversa()
    await tela.escrever(PERGUNTA, texto)
    await tela.tecla('Enter')
  }

  /** Manda a IA de mentira usar estas ferramentas. `antes` é o que a pessoa faz enquanto ela espera. */
  async function mandar(ordens, antes = async () => {}) {
    const respostas = join(pastaDaIa, 'respostas.json')
    rmSync(respostas, { force: true })
    writeFileSync(join(pastaDaIa, 'ordens.parte'), JSON.stringify(ordens))
    renameSync(join(pastaDaIa, 'ordens.parte'), join(pastaDaIa, 'ordens.json'))
    await perguntar('Faça a próxima parte da prova.')
    await antes()
    conferir(
      await ate(90, async () => existsSync(respostas)),
      'a IA de mentira não terminou em 90 s'
    )
    await naJanela('await wait(1500)')
    return JSON.parse(readFileSync(respostas, 'utf8'))
  }

  async function trazerBuild() {
    const campo = '.bring-link input'
    if (!(await naJanela(`return !!document.querySelector('${campo}')`))) {
      await aba('build')
    }
    await tela.escrever(campo, deflateSync(Buffer.from(exemplo())).toString('base64url'))
    await tela.tecla('Enter')
    // Com o personagem já reconhecido pelo registro do jogo, o app não pergunta o nível.
    await naJanela(`
      const proximo = await find('button', /^(Ainda não comecei|Me apresente a build|Ver a build)/)
      if (/^Ainda/.test(proximo.innerText.trim())) proximo.click()
      await wait(1500)
    `)
    await aba('build')
  }

  return {
    andar,
    idioma,
    limpar,
    aba,
    ajustes,
    abrirConversa,
    daConversa,
    novaConversa,
    perguntar,
    mandar,
    trazerBuild
  }
}
