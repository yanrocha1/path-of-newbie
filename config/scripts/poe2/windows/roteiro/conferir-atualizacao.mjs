// Depois de atualizar por cima, confere se tudo o que a pessoa de exemplo tinha continua no app.
//   node conferir-atualizacao.mjs <porta de inspeção> <pasta do resultado> <versão de antes>
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RAIZ, VERSAO } from './combinados.mjs'
import { abrirLivro, conferir } from './livro.mjs'
import { pessoa } from './pessoa.mjs'
import { abrirTela, ate } from './tela.mjs'

const [porta, saida, antes] = process.argv.slice(2)
const esperado = JSON.parse(
  readFileSync(join(RAIZ, 'src/main/poe2/saved-data/examples', antes, 'expected.json'), 'utf8')
)
const tela = await abrirTela(Number(porta), join(saida, 'fotos'))
const { naJanela, foto, texto } = tela
const eu = pessoa(tela, saida)
const passo = abrirLivro(join(saida, 'livro.json'), async (id, resultado) => {
  if (resultado === 'falhou') {
    await foto(`falhou-atualizar-${id}`)
  }
  await eu.limpar()
})
const daPagina = async (pagina) => {
  await eu.ajustes(pagina)
  return texto('dialog[open], [role=dialog]')
}
await tela.tamanho(1440)

await passo(
  'abre',
  'C1.2',
  `A ${VERSAO} abre com os dados da ${antes}, sem o primeiro uso`,
  async () => {
    conferir(
      await ate(60, () => naJanela(`return !!document.querySelector('.po-bar')`)),
      'a tela do app não apareceu'
    )
    // Quem já usava o app vê a tela Antes de começar uma vez; ela usa o desenho do primeiro uso, e não é ele.
    const noPasso = () => naJanela(`return document.querySelector('.setup')?.dataset.step ?? null`)
    conferir(
      await ate(30, async () => (await noPasso()) !== null),
      'a tela Antes de começar não apareceu para quem atualizou'
    )
    conferir((await noPasso()) === 'told', 'o primeiro uso voltou')
    await foto('atualizado-bom-saber')
    await naJanela(`await click('dialog[open] .setup footer button', /^Entendi/); await wait(1500)`)
    conferir(
      (await noPasso()) === null,
      'a tela Antes de começar não saiu, ou o primeiro uso voltou'
    )
    await eu.limpar()
    await foto('atualizado')
    conferir((await daPagina(/^Sobre/)).includes(VERSAO), 'a versão nova não aparece em Sobre')
  }
)

await passo(
  'perfil',
  'C1.3',
  'O nome da pessoa e as contas continuam',
  async () => {
    await daPagina(/^Seu perfil/)
    const apelido = await naJanela(
      `return document.querySelector('dialog[open] input[type=text], dialog[open] input:not([type])')?.value`
    )
    conferir(apelido === esperado.nickname, 'o nome sumiu')
    await eu.limpar()
    await daPagina(/^Contas de IA/)
    await foto('atualizado-contas')
    // Uma delas tem um nome dado pela pessoa, e a tela mostra esse nome no lugar do e-mail.
    const contas = JSON.stringify(await naJanela('return window.api.poe2Accounts.get()'))
    const faltam = esperado.accounts.filter((conta) => !contas.includes(conta))
    conferir(faltam.length === 0, `sumiram ${faltam.length} de ${esperado.accounts.length} contas`)
    return `${esperado.accounts.length} contas`
  },
  ['abre']
)

await passo(
  'tamanho',
  'C1.3',
  'A letra e o tamanho que a pessoa escolheu continuam',
  async () => {
    await daPagina(/^Aparência/)
    const { letra, marcada, app } = await naJanela(`return {
      letra: document.querySelector('.poe2[data-text-size]')?.dataset.textSize,
marcada: document.querySelector('dialog[open] label:has(input:checked)')?.innerText.trim(),
      app: window.api.ui.getZoomLevel()
    }`)
    await foto('atualizado-tamanho')
    conferir(letra === 'large' && marcada === 'Grande', `a letra virou ${letra} (${marcada})`)
    const { uiZoomLevel = 0 } = await naJanela('return window.api.ui.get()')
    conferir(
      Math.abs(app - uiZoomLevel) < 0.01,
      `o app abriu em ${app}, e o guardado é ${uiZoomLevel}`
    )
    return `letra Grande; app em ${Math.round(1.2 ** app * 100)}%`
  },
  ['abre']
)

await passo(
  'builds',
  'C1.3',
  'As builds continuam, com a mesma em uso',
  async () => {
    const { emUso, guardadas } = await naJanela(`
    const atual = await window.api.poe2Build.getCurrent()
    return { emUso: atual?.character, guardadas: (await window.api.poe2Build.listKept()).length }
  `)
    conferir(emUso?.ascendancy === esperado.build.ascendancy, `em uso: ${emUso?.ascendancy}`)
    conferir(emUso.level === esperado.build.level, `nível ${emUso.level}`)
    conferir(guardadas === 1 + esperado.otherBuilds, `são ${guardadas} builds`)
    await eu.aba('builds')
    await foto('atualizado-builds')
    return `${guardadas} builds, com ${emUso.ascendancy} ${emUso.level} em uso`
  },
  ['abre']
)

await passo(
  'conversas',
  'C1.3',
  'As conversas continuam',
  async () => {
    await eu.abrirConversa()
    await eu.daConversa(/^Ver o histórico/)
    await naJanela('await wait(1200)')
    await foto('atualizado-conversas')
    const historico = (await texto()).split('Histórico')[1] ?? ''
    // The hour while it is recent ("Ontem 14:05"), and then the day ("27 de dez.").
    const quando = /^(\S+ .*\d+:\d+|\d+ de \S+( de \d+)?) · /
    const linhas = historico.split('\n').filter((linha) => quando.test(linha))
    conferir(
      linhas.length === esperado.chats,
      `são ${linhas.length} de ${esperado.chats} conversas`
    )
    return `${linhas.length} conversas no histórico`
  },
  ['abre']
)

await passo(
  'pecas',
  'C1.3',
  'Documento e peças do personagem continuam',
  async () => {
    const { documentos, pecas } = await naJanela(`
    return {
      documentos: (await window.api.poe2Documents.get()).length,
      pecas: (await window.api.poe2Live.getPieces()).worn.map((peca) => peca.slot).toSorted()
    }
  `)
    conferir(documentos === esperado.documents, `são ${documentos} documentos`)
    conferir(pecas.join() === esperado.pieces.join(), `peças: ${pecas.join(', ')}`)
    return `${documentos} documento; peças ${pecas.join(' e ')}`
  },
  ['abre']
)

naJanela.close()
