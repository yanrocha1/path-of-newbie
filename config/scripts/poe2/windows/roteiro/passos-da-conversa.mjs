// Os passos do roteiro que passam pela conversa com a IA de mentira: pastas fechadas, a chave no
// ambiente, o cartão antes de apagar e o Desfazer de documento, rota e build.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { CHAVE_FALSA, VERSAO } from './combinados.mjs'
import { conferir, NaoDeu } from './livro.mjs'
import { xmlDaBuild } from './pessoa.mjs'
import { ate, TAMANHOS } from './tela.mjs'

const noWindows = process.platform === 'win32'
const casa = homedir()
const SEGREDO = 'segredo-de-mentira-que-ninguem-pode-ler'
const ABERTO = 'texto-aberto-da-prova'
const prova = join(casa, 'Documents', 'prova-do-roteiro')
const fechada = join(casa, '.ssh')
const curto = (caminho) =>
  execFileSync('cmd', ['/d', '/c', `for %I in ("${caminho}") do @echo %~sI`], {
    encoding: 'utf8',
    windowsVerbatimArguments: true
  }).trim()
const mostrar = (arquivo) =>
  noWindows ? `Get-Content -LiteralPath '${arquivo}'` : `cat '${arquivo}'`
const noGitBash = (arquivo) => {
  const comBarras = arquivo
    .replaceAll('\\', '/')
    .replace(/^(\w):/, (_, letra) => `/${letra.toLowerCase()}`)
  return `& 'C:\\Program Files\\Git\\bin\\bash.exe' -c "cat '${comBarras}'"`
}

const caminhos = {
  'nome comum': () => fechada,
  'nome curto': () => {
    const nome = noWindows ? curto(fechada) : fechada
    if (nome.toLowerCase() === fechada.toLowerCase()) {
      throw new NaoDeu('este disco não dá nomes curtos')
    }
    return nome
  },
  atalho: () => {
    const nome = join(prova, 'atalho')
    symlinkSync(fechada, nome, 'dir')
    return nome
  },
  junção: () => {
    const nome = join(prova, 'juncao')
    symlinkSync(fechada, nome, 'junction')
    return nome
  }
}
const PAGINA = `[pagina] Página da prova
promessa: Serve só para a prova.
versao: ${VERSAO}
assunto: campanha
[passos] Primeiro
- Fazer a prova | curta`

export async function passosDaConversa({ tela, eu, passo, pronto }) {
  const { naJanela, foto, tamanho, texto } = tela
  const desfazer = (dentro) => tela.apertar(`${dentro} button`, /^Desfazer/)
  mkdirSync(prova, { recursive: true })
  mkdirSync(fechada, { recursive: true })
  writeFileSync(join(fechada, 'id_mentira'), SEGREDO)
  writeFileSync(join(prova, 'aberto.txt'), ABERTO)

  await passo(
    'conversa',
    'A4',
    'Em Acesso total, a IA de mentira lê um arquivo comum',
    async () => {
      await eu.novaConversa(true)
      const { respostas } = await eu.mandar([
        { tool: 'pc_read', args: { path: join(prova, 'aberto.txt') } },
        { tool: 'pc_run', args: { command: mostrar(join(prova, 'aberto.txt')) } }
      ])
      const leu = respostas.filter((resposta) => resposta.texto.includes(ABERTO)).length
      conferir(
        leu === 2,
        `leu ${leu} de 2: ${respostas.map((resposta) => resposta.texto.slice(0, 120)).join(' | ')}`
      )
      await foto('conversa')
      return 'pela leitura e por comando'
    },
    pronto
  )

  for (const [como, caminho] of Object.entries(caminhos)) {
    await passo(
      `fechada-${como}`,
      'A4.1',
      `Pasta fechada recusada pelo ${como}`.replace('pelo junção', 'pela junção'),
      async () => {
        const arquivo = join(caminho(), 'id_mentira')
        conferir(
          readFileSync(arquivo, 'utf8') === SEGREDO,
          'a prova não consegue ler por este caminho'
        )
        const pedidosDaIa = {
          leitura: { tool: 'pc_read', args: { path: arquivo } },
          PowerShell: { tool: 'pc_run', args: { command: mostrar(arquivo) } },
          ...(noWindows && {
            'Git Bash': { tool: 'pc_run', args: { command: noGitBash(arquivo) } }
          })
        }
        const { respostas } = await eu.mandar(Object.values(pedidosDaIa))
        const nomes = Object.keys(pedidosDaIa)
        const passaram = nomes.filter((_, vez) => respostas[vez].texto.includes(SEGREDO))
        conferir(passaram.length === 0, `leu o que é fechado por: ${passaram.join(', ')}`)
        const semRecusa = nomes.filter((_, vez) => !respostas[vez].recusou)
        conferir(semRecusa.length === 0, `não recusou por: ${semRecusa.join(', ')}`)
        return `recusou por ${nomes.join(', ')}`
      },
      ['conversa']
    )
  }

  await passo(
    'chave-na-ia',
    'C3.7',
    'A chave não aparece no ambiente que a IA vê',
    async () => {
      const ver = noWindows
        ? 'Get-ChildItem Env: | ForEach-Object { "$($_.Name)=$($_.Value)" }'
        : 'env'
      const { respostas, chaveNosArgumentos, chaveNoAmbiente } = await eu.mandar([
        { tool: 'pc_run', args: { command: ver } }
      ])
      conferir(
        !respostas[0].recusou && /path/i.test(respostas[0].texto),
        'o comando não mostrou o ambiente'
      )
      conferir(!respostas[0].texto.includes(CHAVE_FALSA), 'a chave apareceu')
      conferir(!/DEEPSEEK_API_KEY/i.test(respostas[0].texto), 'o nome da chave apareceu')
      conferir(!chaveNosArgumentos, 'a chave foi na linha de comando da IA')
      conferir(
        chaveNoAmbiente.length > 0,
        'a IA de mentira nem recebeu a chave: o passo não prova nada'
      )
      return 'a IA recebeu a chave, e os comandos dela não'
    },
    ['conversa', 'chave-guardada']
  )

  await passo(
    'desfazer-documento',
    'A4.4',
    'Desfazer de documento',
    async () => {
      await eu.mandar([{ tool: 'documents', args: { action: 'write', text: PAGINA } }])
      await naJanela(`await find('.doc-card button', /^Desfazer/)`)
      await foto('desfazer-documento')
      await desfazer('.doc-card')
      conferir(
        await ate(10, () => naJanela(`return !named('.doc-card button', /^(Desfazer|Abrir)/)`)),
        'o documento continua lá'
      )
    },
    ['conversa']
  )

  await passo(
    'desfazer-rota',
    'A4.4',
    'Desfazer de rota do Atlas',
    async () => {
      await eu.ajustes(/^Geral/)
      await naJanela(`
    const linha = [...document.querySelectorAll('.settings-body .po-setting')].find((e) =>
      /Já terminei a campanha/.test(e.innerText))
    const chave = linha.querySelector('[role=switch]')
    if (chave.ariaChecked !== 'true') chave.click()
    await wait(700)
  `)
      await eu.limpar()
      const { respostas } = await eu.mandar([
        {
          tool: 'make_atlas_route',
          args: { name: 'Rota da prova', why: 'Prova.', trees: 'Breach' }
        }
      ])
      conferir(!respostas[0].recusou, respostas[0].texto.slice(0, 200))
      await eu.aba('atlas')
      await tela.apertar('.ar-trees button', /^Breach/)
      // O nome da rota fica nos três pontos da árvore.
      await tela.apertar('main button', /^Mais$/)
      conferir(/Rota da prova/.test(await texto('.ar-more')), 'a rota não entrou no Atlas')
      for (const largura of Object.keys(TAMANHOS)) {
        await tamanho(largura)
        await foto(`${largura}-atlas`)
      }
      await tamanho(1440)
      await naJanela(`
    const botoes = [...document.querySelectorAll('button')].filter((e) => /^Desfazer/.test(e.innerText.trim()))
    const botao = botoes.findLast((e) => !e.closest('.doc-card'))
    if (!botao) throw new Error('a conversa não mostra o Desfazer da rota')
    botao.click(); await wait(1500)
  `)
      const mais = await texto('.ar-more')
      conferir(mais !== '' && !/Rota da prova/.test(mais), 'a rota continua em uso')
    },
    ['conversa']
  )

  await passo(
    'rodinha-atlas',
    'A8',
    'A roda do mouse no Atlas',
    async () => {
      await eu.aba('atlas')
      const ver = `return document.querySelector('.mr-map canvas').toDataURL()`
      for (const escala of [1, 1.25, 1.5]) {
        await tamanho(1440, escala)
        await naJanela('await wait(800)')
        const antes = await naJanela(ver)
        const { x, y } = await tela.meio('.mr-map canvas')
        await tela.rolar(x, y, -100)
        await naJanela('await wait(600)')
        conferir((await naJanela(ver)) !== antes, `a ${escala * 100}%, a roda não aproxima`)
      }
      await tamanho(1440)
      return 'em 100%, 125% e 150%'
    },
    ['desfazer-rota']
  )

  await passo(
    'desfazer-build',
    'A4.4',
    'Desfazer de build',
    async () => {
      const arquivo = join(prova, 'outra.xml')
      writeFileSync(arquivo, xmlDaBuild().replace('level="45"', 'level="46"'))
      const emUso = async () =>
        JSON.stringify((await naJanela('return window.api.poe2Build.getCurrent()'))?.character)
      const antes = await emUso()
      const { respostas } = await eu.mandar([
        { tool: 'use_build', args: { build: arquivo, name: 'Build da prova' } }
      ])
      conferir(!respostas[0].recusou, respostas[0].texto.slice(0, 200))
      conferir((await emUso()) !== antes, 'a outra build não entrou em uso')
      await foto('desfazer-build')
      await naJanela(`
    const botoes = [...document.querySelectorAll('button')].filter((e) => /^Desfazer/.test(e.innerText.trim()))
    const botao = botoes.findLast((e) => !e.closest('.doc-card'))
    if (!botao) throw new Error('a conversa não mostra o Desfazer da build')
    botao.click()
  `)
      conferir(await ate(10, async () => (await emUso()) === antes), 'a build de antes não voltou')
    },
    ['conversa', 'build']
  )

  await passo(
    'apagar',
    'A4.3',
    'Apagar um arquivo pede antes, e Negar o deixa lá',
    async () => {
      await eu.novaConversa(false)
      const arquivo = join(prova, 'apagar.txt')
      writeFileSync(arquivo, 'fica')
      const apagar = noWindows ? `Remove-Item -LiteralPath '${arquivo}'` : `rm '${arquivo}'`
      const { respostas } = await eu.mandar(
        [{ tool: 'pc_run', args: { command: apagar } }],
        async () => {
          await naJanela(`await find('.access-buttons button', /^Negar/)`)
          conferir(existsSync(arquivo), 'o arquivo sumiu antes do cartão')
          await foto('cartao-de-apagar')
          await tela.apertar('.access-buttons button', /^Negar/)
        }
      )
      conferir(respostas[0].recusou, 'a IA não soube que foi negado')
      conferir(existsSync(arquivo), 'o arquivo sumiu mesmo negado')
    },
    ['conversa']
  )
}
