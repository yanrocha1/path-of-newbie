// Tudo aqui é inventado: itens, preços, liga e formato. Não é o formato de nenhum site.
// Nada vem do config.json: quem muda os limites de verdade não mexe nos testes.

export const AGORA = Date.parse('2030-01-01T12:00:00Z')
export const NO_AR = 'https://precos.invalid/v1/unicos.json'

export const configCheia = (muda = {}) => ({
  contato: 'contato@projeto-inventado.org',
  regrasConferidasEm: '2030-01-01',
  liga: 'Liga Inventada',
  horasEntreColetas: 0.5,
  fonte: {
    nome: 'Fonte Inventada',
    pagina: 'https://fonte.invalid',
    credito: 'Preços inventados',
    pedidos: ['https://fonte.invalid/a'],
    campos: {
      lista: 'dados.linhas',
      nome: 'n',
      base: 'b',
      valor: 'preco.v',
      moeda: 'preco.m',
      amostras: 'q',
      liga: 'dados.liga'
    },
    moedaFixa: '',
    moedas: { ex: 'exalted', dv: 'divine' }
  },
  limites: {
    minimoDeItens: 50,
    minimoDeAmostras: 5,
    amostrasParaCerteza: 10,
    vezesQueOCambioPodeMudar: 2,
    menorValor: 0.001,
    maiorValor: 1000000,
    vezesQueUmPrecoPodeMudar: 5,
    leiturasParaAceitarMudanca: 6,
    horasEntreComparacoes: 12,
    parteInvalidaAceita: 0.1,
    parteQuePodeSumir: 0.4,
    parteQuePodeMudarDeUmaVez: 0.2
  },
  ...muda
})

export const linha = (numero, muda = {}) => ({
  n: `Único ${numero}`,
  b: 'Base Inventada',
  q: 20,
  preco: { v: 10 + numero, m: 'ex' },
  ...muda
})
export const linhas = (quantas) => Array.from({ length: quantas }, (_, numero) => linha(numero))
export const resposta = (lista, liga = 'Liga Inventada') => ({ dados: { liga, linhas: lista } })

/** Um arquivo no ar, com os mesmos itens das linhas, colhido uma hora antes. */
export const noAr = (quantas, muda = {}) => ({
  formato: 1,
  liga: 'Liga Inventada',
  coletadoEm: '2030-01-01T11:00:00.000Z',
  valeAte: '2030-01-01T14:00:00.000Z',
  fonte: {},
  itens: linhas(quantas).map(({ n, b, preco }) => ({
    nome: n,
    base: b,
    valor: preco.v,
    moeda: 'exalted'
  })),
  semPreco: [],
  estado: {
    situacao: 'certo',
    motivo: '',
    desde: '2030-01-01T11:00:00.000Z',
    proximaTentativa: '2030-01-01T11:40:00.000Z'
  },
  ...muda
})

/** Uma internet de mentira: responde só o que o teste pôs, e anota os pedidos. */
export function internet(paginas) {
  const pedidos = []
  const buscar = async (endereco, opcoes) => {
    pedidos.push({ endereco, opcoes })
    const pagina = paginas[endereco]
    if (pagina === undefined) {
      return new Response('nada', { status: 404 })
    }
    if (pagina instanceof Error) {
      throw pagina
    }
    return pagina instanceof Response ? pagina : Response.json(pagina)
  }
  return { buscar, pedidos }
}
