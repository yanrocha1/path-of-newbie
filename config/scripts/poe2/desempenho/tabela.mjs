// As medidas em tabela, para ler na tela ou colar no pull request.
const inteiro = (valor) => (valor === null || valor === undefined ? '–' : String(Math.round(valor)))
const curto = (valor) => (valor === null ? '–' : valor.toFixed(1).replace('.', ','))
const soma = (lista, de) => lista.reduce((total, um) => total + de(um), 0)
const contam = (processos) => processos.filter(({ emUsoMB }) => emUsoMB > 0)

export function meio(valores) {
  const certos = valores.filter((um) => um !== null).toSorted((a, b) => a - b)
  return certos.length ? certos[Math.floor(certos.length / 2)] : null
}

const linha = (...celulas) => `| ${celulas.join(' | ')} |`
const cabeca = (...nomes) => [linha(...nomes), linha(...nomes.map(() => '---'))]

/** A memória própria somada por papel: dois ajudantes iguais ficam numa conta só. */
function porPapel(processos) {
  const total = new Map()
  for (const { papel, proprioMB } of contam(processos)) {
    total.set(papel, (total.get(papel) ?? 0) + proprioMB)
  }
  return total
}

/** Uma linha por medida, para mostrar uma só ou duas lado a lado. */
function resumo(medida) {
  const linhas = [
    ['Janela aparece (ms)', medida.abertura.janelaMs],
    ['Primeira tela pronta (ms)', medida.abertura.telaMs],
    ['Números na tela (ms)', medida.abertura.numerosMs]
  ]
  for (const { quando, processos, telaJsMB } of medida.leituras) {
    linhas.push([`Memória própria, ${quando} (MB)`, soma(processos, ({ proprioMB }) => proprioMB)])
    linhas.push([`Código e dados da tela, ${quando} (MB)`, telaJsMB])
  }
  for (const { nome, primeira, depois } of medida.trocas) {
    linhas.push([`Abrir ${nome}, primeira vez (ms)`, primeira || null])
    linhas.push([`Abrir ${nome}, de novo (ms)`, meio(depois)])
  }
  linhas.push(['Ctrl+C até o cartão (ms)', meio(medida.copias.map(({ cartaoMs }) => cartaoMs))])
  linhas.push([
    'Ctrl+C até a resposta (ms)',
    meio(medida.copias.map(({ respostaMs }) => respostaMs))
  ])
  linhas.push([
    'Processador por item copiado (ms)',
    medida.cpuDasCopias ? soma(medida.cpuDasCopias, ({ valor }) => valor) : null
  ])
  return linhas
}

const gastoTotal = ({ fundo }) => soma(fundo.cpuPorCento, ({ valor }) => valor)
const porQuem = (gastos) =>
  gastos
    .filter(({ valor }) => valor >= 0.05)
    .map(({ papel, valor }) => `${papel} ${curto(valor)}`)
    .join(', ')

export function mostrar(medida) {
  const papeis = [
    ...new Set(medida.leituras.flatMap(({ processos }) => [...porPapel(processos).keys()]))
  ]
  const partes = [
    `Versão ${medida.versao}, ${medida.instalado ? 'do app instalado' : 'desta cópia'}, ${medida.sistema}`,
    '',
    ...cabeca(
      'Memória própria (MB)',
      ...papeis,
      'Total próprio',
      'Total em uso',
      'Processos',
      'Código e dados da tela'
    ),
    ...medida.leituras.map(({ quando, processos, telaJsMB }) => {
      const cada = porPapel(processos)
      return linha(
        quando,
        ...papeis.map((um) => inteiro(cada.get(um) ?? null)),
        inteiro(soma(processos, ({ proprioMB }) => proprioMB)),
        inteiro(soma(processos, ({ emUsoMB }) => emUsoMB)),
        contam(processos).length,
        inteiro(telaJsMB)
      )
    }),
    '',
    ...cabeca('Tempo', 'ms'),
    ...resumo(medida)
      .filter(([nome]) => nome.endsWith('(ms)'))
      .map(([nome, valor]) => linha(nome.slice(0, -' (ms)'.length), inteiro(valor))),
    '',
    `Processador por item copiado, em ms: ${porQuem(medida.cpuDasCopias ?? [])}`,
    `Processador em segundo plano: ${curto(gastoTotal(medida))}% de um núcleo (${porQuem(medida.fundo.cpuPorCento)})`
  ]
  if (medida.janela && (medida.janela.naTela || medida.janela.naFrente)) {
    partes.push('A janela apareceu num monitor ou recebeu o foco: avise, porque não devia.')
  }
  if (!medida.fundo.escondida) {
    partes.push('A janela NÃO ficou escondida: a medida em segundo plano não vale.')
  }
  return partes.join('\n')
}

export function comparar(antes, depois) {
  const novas = new Map(resumo(depois))
  return [
    ...cabeca('Medida', `Antes: ${antes.versao}`, `Depois: ${depois.versao}`, 'Diferença'),
    ...resumo(antes)
      .filter(([nome]) => novas.has(nome))
      .map(([nome, valor]) => {
        const novo = novas.get(nome)
        const mudou = valor === null || novo === null ? '–' : inteiro(novo - valor)
        return linha(nome, inteiro(valor), inteiro(novo), mudou)
      }),
    linha(
      'Processador em segundo plano (% de um núcleo)',
      curto(gastoTotal(antes)),
      curto(gastoTotal(depois)),
      curto(gastoTotal(depois) - gastoTotal(antes))
    )
  ].join('\n')
}
