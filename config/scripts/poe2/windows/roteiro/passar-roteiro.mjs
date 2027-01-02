#!/usr/bin/env node
// Passa a Parte A do roteiro no app já aberto, com um perfil novo, e anota cada passo no livro.
//   node passar-roteiro.mjs <porta de inspeção> <pasta do resultado> <pasta da IA de mentira> <pasta dos sites de mentira> <pasta do jogo de mentira>
// O provar-roteiro.ps1 prepara a máquina antes. Nenhum site é chamado de verdade: sem os nomes
// apontando para esta máquina, os passos que mandariam algo ficam como "não deu".
import { lookup } from 'node:dns/promises'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import { CHAVE_FALSA, SITES, VERSAO } from './combinados.mjs'
import { abrirLivro, conferir, NaoDeu } from './livro.mjs'
import { passosDaConversa } from './passos-da-conversa.mjs'
import { pessoa } from './pessoa.mjs'
import { abrirTela, ate, TAMANHOS } from './tela.mjs'

const [porta, saida, pastaDaIa, pastaDosSites, pastaDoJogo] = process.argv.slice(2)
if (!pastaDoJogo) {
  throw new Error('faltou uma das pastas')
}
const noWindows = process.platform === 'win32'
const casa = homedir()
const tela = await abrirTela(Number(porta), join(saida, 'fotos'))
const { naJanela, foto, tamanho, texto } = tela
const eu = pessoa(tela, pastaDaIa)
const passo = abrirLivro(join(saida, 'livro.json'), async (id, resultado) => {
  if (resultado === 'falhou') {
    await foto(`falhou-${id}`)
  }
  await eu.limpar()
})

const pedidos = (site) =>
  (existsSync(join(pastaDosSites, 'pedidos.jsonl'))
    ? readFileSync(join(pastaDosSites, 'pedidos.jsonl'), 'utf8').trim().split('\n')
    : []
  )
    .filter(Boolean)
    .map((linha) => JSON.parse(linha))
    .filter((pedido) => pedido.site === site)
async function soDeMentira(site) {
  const { address } = await lookup(site).catch(() => ({}))
  if (address !== '127.0.0.1') {
    throw new NaoDeu(`o nome ${site} não aponta para esta máquina`)
  }
  if (!existsSync(join(pastaDosSites, 'pronto.txt'))) {
    throw new NaoDeu('os sites de mentira não abriram')
  }
}
const desfazer = (dentro) => tela.apertar(`${dentro} button`, /^Desfazer/)

// ---- Primeiro uso

await passo('cinco-ias', 'A3.1', 'As cinco IAs e o Continuar cabem em 1093 por 614', async () => {
  await tamanho(1093)
  await eu.andar('want', 60)
  await eu.idioma(/^Português/)
  await eu.andar('ai', 60)
  const cabe = async () => {
    const { ias, continuar, rola } = await naJanela(`
      const fundo = (e) => { const r = e.getBoundingClientRect(); return { em: r.top, fim: r.bottom } }
      const setup = document.querySelector('.setup')
      return {
        ias: [...setup.querySelectorAll('label')].map(fundo),
        continuar: fundo(setup.querySelector('main > footer > button')),
        rola: [setup, ...setup.querySelectorAll('*')].filter((e) =>
          e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)).length
      }
    `)
    conferir(ias.length === 5, `são ${ias.length} IAs, e não cinco`)
    const { height } = TAMANHOS[1093]
    conferir(
      [...ias, continuar].every(({ em, fim }) => em >= 0 && fim <= height),
      `algo passa da janela: ${[...ias, continuar].map(({ fim }) => Math.round(fim)).join(', ')} de ${height}`
    )
    conferir(rola === 0, 'há algo para rolar')
    return Math.round(continuar.fim)
  }
  let fim = await cabe()
  for (let qual = 0; qual < 5; qual += 1) {
    await naJanela(`document.querySelectorAll('.setup label')[${qual}].click(); await wait(500)`)
    fim = Math.max(fim, await cabe())
    await foto(`primeiro-uso-ia-${qual + 1}`)
  }
  return `com cada uma marcada; o mais baixo termina em ${fim} de 614`
})

await passo('nomes', 'A3.4', 'Gemini e Chave de API não se confundem', async () => {
  const nomes = await naJanela(
    `return [...document.querySelectorAll('.setup label')].map((e) => e.innerText.split('\\n')[0])`
  )
  conferir(new Set(nomes).size === 5, `nomes repetidos: ${nomes.join(', ')}`)
  conferir(
    nomes.some((nome) => /Gemini/.test(nome)),
    'falta o Gemini'
  )
  conferir(
    nomes.some((nome) => nome.startsWith('Chave de API')),
    'falta a Chave de API'
  )
  return nomes.join(', ')
})

await passo('chave-guardada', 'C3.2', 'A chave falsa é testada e guardada', async () => {
  await soDeMentira(SITES.empresa)
  await naJanela(`await click('.setup label', /^Chave de API/)`)
  await eu.andar('account', 60)
  await naJanela(`await click('.setup .key-whose label', /^DeepSeek/)`)
  await tela.escrever('.setup input[type=password]', CHAVE_FALSA)
  await naJanela(`await click('.setup button[type=submit]', /./)`)
  await naJanela(`await find('.key-models label', /^DeepSeek/)`)
  const painel = await texto('.setup')
  conferir(!painel.includes(CHAVE_FALSA), 'a chave inteira aparece na tela')
  conferir(/Funcionou/.test(painel), 'não disse que funcionou')
  const [pedido] = pedidos(SITES.empresa)
  conferir(pedido, 'o teste não chegou ao site de mentira')
  conferir(pedido.chaveEm.join() === 'authorization', `a chave foi em ${pedido.chaveEm.join(', ')}`)
  const marcado = await naJanela(`return !!document.querySelector('.key-models input:checked')`)
  conferir(!marcado, 'um modelo já veio marcado')
  await foto('chave-guardada')
  return 'foi só no lugar certo do pedido, e nenhum modelo veio marcado'
})

await passo(
  'fim-do-primeiro-uso',
  'A3.1',
  'O primeiro uso vai até o fim',
  async () => {
    await naJanela(`
    const modelo = named('.key-models label', /^DeepSeek/)
    modelo?.click()
    await wait(500)
  `)
    const vistos = await eu.andar(null, 90)
    await tamanho(1440)
    return vistos.join(', ')
  },
  ['chave-guardada']
)

const pronto = ['fim-do-primeiro-uso']

await passo(
  'versao',
  'A2.4',
  `O app aberto mostra ${VERSAO}`,
  async () => {
    await eu.ajustes(/^Sobre/)
    conferir(
      (await texto('dialog[open], [role=dialog]')).includes(VERSAO),
      'a versão não aparece em Sobre'
    )
    await foto('sobre')
  },
  pronto
)

await passo(
  'build',
  'A5',
  'A build de exemplo entra pelo código',
  async () => {
    await eu.trazerBuild()
    const tudo = await texto()
    conferir(/Deadeye · Lightning Arrow/.test(tudo), 'a build não aparece')
    if (!noWindows) {
      return 'sem motor fora do Windows'
    }
    const { stats, status } = await naJanela(`
    return window.api.poe2Engine.selectPhase({
      spec: 1, itemSet: 1, skillSet: 1, configSet: 1, level: 45, mainSocketGroup: 1
    })
  `)
    const vida = stats?.resources.life ?? 0
    const dano = Math.round(stats?.offence.totalDps ?? 0)
    conferir(status === 'calculated' && vida > 400 && dano > 0, `motor: ${status}, vida ${vida}`)
    return `o motor calculou vida ${vida} e dano ${dano}`
  },
  pronto
)

// ---- Fotos

const PAGINAS = ['playing', 'leveling', 'build', 'tree', 'shop', 'documents', 'builds', 'web']
for (const largura of Object.keys(TAMANHOS)) {
  await passo(
    `fotos-${largura}`,
    'Fotos',
    `Telas principais com ${largura} de largura`,
    async () => {
      await tamanho(largura)
      const sobram = []
      for (const pagina of PAGINAS) {
        await eu.aba(pagina)
        await foto(`${largura}-${pagina}`)
        const passa = await naJanela(`return document.documentElement.scrollWidth - innerWidth`)
        if (passa > 0) {
          sobram.push(`${pagina} (${passa})`)
        }
      }
      await eu.ajustes(/^Geral/)
      await foto(`${largura}-ajustes`)
      await eu.limpar()
      conferir(sobram.length === 0, `passa da largura da janela: ${sobram.join(', ')}`)
      return `${PAGINAS.length + 1} fotos, sem nada passando da largura`
    },
    pronto
  )
}
await tamanho(1440)

// ---- Rodinha

await passo(
  'rodinha',
  'A8',
  'A roda do mouse em Jogando, Árvore e Build',
  async () => {
    const lugar = `return [...document.querySelectorAll('.pl-panel .pl-spot')].map((e) => e.style.transform).join()`
    const desenho = `return document.querySelector('.mr-map canvas').toDataURL()`
    for (const escala of [1, 1.25, 1.5]) {
      await tamanho(1440, escala)
      for (const [pagina, onde, ver] of [
        ['playing', '.pl-panel canvas', lugar],
        ['tree', '.mr-map canvas', desenho]
      ]) {
        await eu.aba(pagina)
        const parado = await ate(10, async () => {
          const visto = await naJanela(ver)
          await naJanela('await wait(600)')
          return visto === (await naJanela(ver)) ? { visto } : null
        })
        if (!parado) {
          throw new NaoDeu(`o mapa de ${pagina} não para de se mexer sozinho`)
        }
        const { x, y } = await tela.meio(onde)
        await tela.rolar(x, y, -100)
        await naJanela('await wait(600)')
        const perto = await naJanela(ver)
        conferir(perto !== parado.visto, `em ${pagina}, a ${escala * 100}%, a roda não aproxima`)
        await tela.rolar(x, y, 100)
        await naJanela('await wait(600)')
        conferir(
          (await naJanela(ver)) !== perto,
          `em ${pagina}, a ${escala * 100}%, a roda não afasta`
        )
      }
      await eu.aba('build')
      const { x, y, top, height } = await tela.meio('main .content')
      const meia = Math.min(y, top + height / 2, 800)
      const desceu = `return document.querySelector('main .content').scrollTop`
      await tela.rolar(x, meia, 200)
      conferir((await naJanela(desceu)) > 0, `em build, a ${escala * 100}%, a página não rola`)
      await tela.rolar(x, meia, -400)
      conferir((await naJanela(desceu)) === 0, `em build, a ${escala * 100}%, a página não volta`)
    }
    return 'em 100%, 125% e 150%, só com o mouse'
  },
  ['build']
)
await tamanho(1440)

// ---- Ctrl+C e joia

const JOIA = `Item Class: Jewels
Rarity: Rare
Doom Star
Emerald
--------
Item Level: 80
--------
4% increased Attack Speed
14% increased Elemental Ailment Threshold
Herald Skills deal 24% increased Damage
`
const ANEL = `Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requires: Level 8
--------
Item Level: 30
--------
+25% to Cold Resistance (implicit)
--------
+45 to maximum Life
+28% to Fire Resistance
+22% to Lightning Resistance
`
/** O jogo de mentira vem para a frente e copia, como o Ctrl+C do jogo. */
async function copiar(item, nome) {
  await naJanela(`await window.api.poe2CopiedItem.setOn(true); await wait(500)`)
  writeFileSync(join(pastaDoJogo, 'copiar.txt'), item.replaceAll('\n', '\r\n'))
  const cartao = await ate(30, async () => {
    const { card } = await naJanela('return window.api.poe2CopiedItem.get()')
    return card?.head.name === nome && card.result ? card : null
  })
  conferir(cartao, `o cartão de ${nome} não apareceu`)
  return cartao
}

await passo(
  'personagem',
  'B1',
  'O personagem do registro de mentira aparece',
  async () => {
    await eu.aba('playing')
    const visto = await ate(30, async () => {
      const { character, className } = await naJanela('return window.api.poe2Live.get()')
      return character ? { ...character, className } : null
    })
    conferir(visto, 'o app não leu o registro do jogo')
    conferir(
      visto.className === 'ranger' && visto.level === 13,
      `leu ${visto.className} ${visto.level}`
    )
    return `Ranger, nível ${visto.level}, ${visto.taken.length} pontos`
  },
  ['build']
)

await passo(
  'ctrl-c',
  'B2',
  'Ctrl+C num anel mostra o que ele dá',
  async () => {
    await soDeMentira(SITES.trocas)
    await eu.aba('playing')
    const { head, result } = await copiar(ANEL, 'Doom Loop')
    conferir(head.kind === 'ring' && head.base === 'Sapphire Ring', `leu ${head.kind} ${head.base}`)
    // Com o motor, o que ele diz muda com a build: a prova só mostra.
    const deu = result.reasons.map(({ what, line, amount }) => `${what ?? line} ${amount ?? ''}`)
    await naJanela(`await find('main button', /^Estou usando/)`)
    await foto('ctrl-c-anel')
    return `resposta "${result.answer}": ${deu.join(', ')}`
  },
  ['personagem']
)

await passo(
  'ctrl-c-valor',
  'B2',
  'O valor do item copiado, com o site de trocas de mentira',
  async () => {
    const chegou = await ate(20, async () =>
      pedidos(SITES.trocas).some(({ caminho }) => caminho.includes('/search/'))
    )
    if (!chegou) {
      const frente = join(pastaDoJogo, 'frente.txt')
      conferir(
        !existsSync(frente) || readFileSync(frente, 'utf8').trim() !== 'sim',
        'com o jogo na frente, o app não procurou o valor'
      )
      throw new NaoDeu(
        'o jogo de mentira não ficou na frente, e o app só procura o que vem do jogo'
      )
    }
    // Enquanto o site não responde, o cartão diz que está procurando: a prova quer a resposta final.
    let worth
    await ate(30, async () => {
      worth = (await naJanela('return window.api.poe2CopiedItem.get()')).card?.worth
      return worth && !['looking', 'queued'].includes(worth.is)
    })
    conferir(['range', 'no-price', 'none'].includes(worth?.is), `veio como ${worth?.is ?? 'nada'}`)
    await foto('ctrl-c-valor')
    return `veio como "${worth.is}", com ${pedidos(SITES.trocas).length} pedidos ao site de mentira`
  },
  ['ctrl-c']
)

await passo(
  'joia',
  'B1.1',
  'A joia entra no encaixe vazio, e o Desfazer a tira',
  async () => {
    await eu.aba('playing')
    await copiar(JOIA, 'Doom Star')
    const joias = async () =>
      JSON.stringify(await naJanela('return window.api.poe2Live.getPieces()')).includes('Doom Star')
    conferir(!(await joias()), 'a joia já estava guardada antes do clique')
    await tela.apertar('main button', /^Estou usando/)
    conferir(await ate(15, joias), 'a joia não entrou em encaixe nenhum')
    await naJanela('await wait(1200)')
    await foto('joia-no-encaixe')
    await desfazer('.point-clicked')
    conferir(await ate(15, async () => !(await joias())), 'o Desfazer não tirou a joia')
    return 'num só clique, com um encaixe vazio'
  },
  ['personagem']
)

await passosDaConversa({ tela, eu, passo, pronto })

// ---- Caderno e besourinho

await passo(
  'caderno',
  'A6.2',
  'A memória da IA guarda uma linha comum e recusa uma senha',
  async () => {
    await eu.ajustes(/^Memória da IA/)
    const campo = '.settings-write input'
    const caderno = () => texto('dialog[open], [role=dialog]')
    await naJanela(`await find('.settings-write label', /^Guardar algo novo/)`)
    await tela.escrever(campo, 'Jogo mais no fim de semana')
    await tela.tecla('Enter')
    await naJanela('await wait(700)')
    conferir(
      (await caderno()).includes('Jogo mais no fim de semana'),
      'não guardou nem a linha comum'
    )
    await tela.escrever(campo, 'Minha senha é Mentira#4417')
    await tela.tecla('Enter')
    await naJanela('await wait(700)')
    await foto('caderno-recusa')
    conferir(/não entram na memória da IA/.test(await caderno()), 'não disse que recusou')
    await eu.limpar()
    await eu.ajustes(/^Memória da IA/)
    conferir(!(await caderno()).includes('Mentira#4417'), 'a senha foi guardada')
  },
  pronto
)

await passo(
  'besourinho',
  'A7',
  'O besourinho mostra o que vai, sem nada pessoal',
  async () => {
    await tela.apertar('.po-bar button', /^Relatar um problema/)
    await tela.escrever('.report textarea', 'A janela ficou preta.')
    await naJanela(`await click('.report .see', /^Ver/); await wait(2500)`)
    const vai = await naJanela(`return document.querySelector('.report .whole')?.value ?? ''`)
    await foto('besourinho')
    conferir(
      vai.includes('A janela ficou preta.') && vai.includes(VERSAO),
      'o texto do relato não aparece'
    )
    const pessoal = {
      chave: CHAVE_FALSA,
      usuário: userInfo().username,
      pasta: casa,
      personagem: 'Mentirinha'
    }
    const vazou = Object.keys(pessoal).filter((nome) => vai.includes(pessoal[nome]))
    conferir(vazou.length === 0, `o relato leva: ${vazou.join(', ')}`)
    await soDeMentira(SITES.relatos)
    await tela.apertar('.report button', /^Enviar/)
    await naJanela(`await find('.report .received, .received', /./)`)
    const [recebido] = pedidos(SITES.relatos)
    conferir(
      recebido && recebido.chaveEm.length === 0,
      'o relato não chegou ao site de mentira, ou levou a chave'
    )
    return `${recebido.bytes} bytes, recebidos só pelo site de mentira`
  },
  pronto
)

tela.naJanela.close()
