// As regras, sem rede nem disco: o que falta na configuração, o que vale como preço e o que é suspeito.

export const FORMATO = 1
const MOEDAS = ['chaos', 'exalted', 'divine']
const SITUACOES = ['certo', 'falhou', 'esperando', 'parado']
/** Muito acima do que uma liga tem de únicos: passar disso é a fonte mandando outra coisa. */
const MAXIMO_DE_ITENS = 2000

/** Motivo pelo qual não há preços novos. Os que estão no ar continuam lá, com a hora deles. */
export class NaoPublicar extends Error {
  constructor(motivo, detalhes = {}) {
    super(motivo)
    Object.assign(this, detalhes)
  }
}

/** Tudo o que falta para poder rodar. Lista vazia: pode. */
export function faltasDaConfiguracao(config) {
  const faltas = []
  const { contato = '', fonte = {}, limites = {} } = config
  const { campos = {}, pedidos = [], moedas = {} } = fonte
  if (!/^(?:[^\s@()<>]+@|https:\/\/)[^\s@()<>]+\.[a-z]{2,}(?:\/[\w./-]+)?$/i.test(contato)) {
    faltas.push('contato: o e-mail do projeto ou uma página https de quem cuida dele')
  } else if (/exemplo|example|invalid|localhost|(^|[@.])teste?([@.]|$)/i.test(contato)) {
    faltas.push('contato: este é de exemplo, precisa ser um que alguém leia')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(config.regrasConferidasEm ?? '')) {
    faltas.push('regrasConferidasEm: o dia (AAAA-MM-DD) em que uma pessoa leu as regras da fonte')
  }
  if (!(config.horasEntreColetas > 0)) {
    faltas.push('horasEntreColetas: o intervalo da agenda da rotina, em horas')
  }
  if (!config.liga) {
    faltas.push('liga: o nome da liga atual')
  }
  if (!fonte.nome || !fonte.credito || !fonte.pagina) {
    faltas.push('fonte: nome, página e crédito')
  }
  if (!pedidos.length || !pedidos.every((endereco) => URL.parse(endereco)?.protocol === 'https:')) {
    faltas.push('fonte.pedidos: um ou mais endereços https da economia de únicos')
  } else if (!campos.liga && !pedidos.every((endereco) => endereco.includes('{liga}'))) {
    faltas.push('fonte.pedidos: a resposta não diz a liga, então {liga} tem que estar no endereço')
  }
  if (fonte.ligas && (URL.parse(fonte.ligas.pedido)?.protocol !== 'https:' || !fonte.ligas.campo)) {
    faltas.push('fonte.ligas: o endereço https da lista de ligas e o campo do nome')
  }
  for (const campo of ['lista', 'nome', 'base', 'valor', 'amostras']) {
    if (!campos[campo]) {
      faltas.push(`fonte.campos.${campo}: onde isso fica na resposta da fonte`)
    }
  }
  if ([campos.moeda, campos.moedaDaResposta, fonte.moedaFixa].filter(Boolean).length !== 1) {
    faltas.push(
      'fonte.campos.moeda, fonte.campos.moedaDaResposta ou fonte.moedaFixa: só um dos três'
    )
  }
  if (campos.cambio && !campos.moedaDaResposta) {
    faltas.push('fonte.campos.cambio: precisa de moedaDaResposta, a moeda em que ele está')
  }
  const destinos = fonte.moedaFixa ? [fonte.moedaFixa] : Object.values(moedas)
  if (!destinos.length || !destinos.every((moeda) => MOEDAS.includes(moeda))) {
    faltas.push(`moeda: só vale ${MOEDAS.join(', ')}`)
  }
  for (const nome of [
    'minimoDeItens',
    'minimoDeAmostras',
    'amostrasParaCerteza',
    'menorValor',
    'maiorValor',
    'vezesQueUmPrecoPodeMudar',
    'leiturasParaAceitarMudanca',
    'horasEntreComparacoes',
    'vezesQueOCambioPodeMudar',
    'parteInvalidaAceita',
    'parteQuePodeSumir',
    'parteQuePodeMudarDeUmaVez'
  ]) {
    if (!Number.isFinite(limites[nome]) || limites[nome] < 0) {
      faltas.push(`limites.${nome}: um número, zero ou maior`)
    }
  }
  return faltas
}

const pega = (objeto, caminho) =>
  caminho.split('.').reduce((atual, parte) => atual?.[parte], objeto)

const texto = (valor) => {
  const limpo = typeof valor === 'string' ? valor.trim() : ''
  // Nome de item não tem sinal de página nem caractere de controle.
  return limpo && limpo.length <= 80 && !/[<>\p{Cc}]/u.test(limpo) ? limpo : null
}

const chave = ({ nome, base }) => `${nome}\n${base}`

/** Lê as respostas da fonte. Recusa tudo se o formato não for o esperado; item ruim só fica de fora. */
export function lerItens(respostas, config) {
  const { fonte, limites } = config
  const { campos } = fonte
  const vistos = new Map()
  let total = 0
  let invalidos = 0
  for (const resposta of respostas) {
    if (campos.liga && pega(resposta, campos.liga) !== config.liga) {
      throw new NaoPublicar('a fonte respondeu sobre outra liga')
    }
    const lista = pega(resposta, campos.lista)
    if (!Array.isArray(lista) || lista.length === 0) {
      throw new NaoPublicar('a fonte veio vazia ou mudou de formato')
    }
    const daResposta =
      campos.moedaDaResposta && lerMoeda(fonte.moedas, pega(resposta, campos.moedaDaResposta))
    if (campos.moedaDaResposta && !daResposta) {
      throw new NaoPublicar('a fonte não disse em que moeda estão os preços')
    }
    for (const bruto of lista) {
      total += 1
      const nome = texto(pega(bruto, campos.nome))
      const base = texto(pega(bruto, campos.base))
      const valor = pega(bruto, campos.valor)
      const amostras = pega(bruto, campos.amostras)
      const moeda =
        fonte.moedaFixa || daResposta || lerMoeda(fonte.moedas, pega(bruto, campos.moeda))
      if (!nome || !base || !moeda || !Number.isFinite(valor) || !Number.isFinite(amostras)) {
        invalidos += 1
        continue
      }
      const confiavel =
        valor > 0 &&
        valor >= limites.menorValor &&
        valor <= limites.maiorValor &&
        amostras >= limites.minimoDeAmostras
      const item = { nome, base, valor: quatroCasas(valor), moeda }
      if (amostras < limites.amostrasParaCerteza) {
        item.incerto = true
      }
      // O mesmo item duas vezes são versões que o arquivo não sabe separar: nenhuma delas vale.
      vistos.set(chave(item), confiavel && !vistos.has(chave(item)) ? item : null)
    }
  }
  if (invalidos / total > limites.parteInvalidaAceita) {
    throw new NaoPublicar(`${invalidos} de ${total} itens não se leem: a fonte mudou de formato`)
  }
  const itens = [...vistos.values()].filter(Boolean)
  if (itens.length < limites.minimoDeItens) {
    throw new NaoPublicar(`só ${itens.length} itens confiáveis, menos que o mínimo`)
  }
  if (itens.length > MAXIMO_DE_ITENS) {
    throw new NaoPublicar(`${itens.length} itens, muito mais do que existe`)
  }
  return itens
}

/**
 * Preço de uma unidade do que se empilha, pelo nome, de uma resposta da fonte. Null se ela não veio no
 * formato esperado: aí este tipo fica sem preço, e o resto segue.
 */
export function lerEmpilhaveis(resposta, config) {
  const { empilhaveis, moedas } = config.fonte
  const { campos } = empilhaveis
  const moeda = lerMoeda(moedas, pega(resposta, campos.moedaDaResposta))
  const lista = pega(resposta, campos.lista)
  const nomes = pega(resposta, campos.nomes)
  if (!moeda || !Array.isArray(lista) || !Array.isArray(nomes)) {
    return null
  }
  const porCodigo = new Map(
    nomes.map((um) => [pega(um, campos.codigoDoNome), texto(pega(um, campos.nome))])
  )
  const precos = {}
  for (const linha of lista) {
    const nome = porCodigo.get(pega(linha, campos.codigo))
    const valor = pega(linha, campos.valor)
    if (nome && Number.isFinite(valor) && valor > 0 && valor <= config.limites.maiorValor) {
      precos[nome] = quatroCasas(valor)
    }
  }
  return Object.keys(precos).length ? { moeda, precos } : null
}

/**
 * O que se empilha e saltou fica de fora até o salto durar `espera`, contada da primeira vez em que ele foi
 * visto. `antes` é a referência; devolve também a próxima. `vira`: a referência já tem idade para ser trocada.
 */
export function semSaltos(precos, antes, { vezes, espera, hora, vira }) {
  const certos = {}
  const guardados = { ...antes?.precos }
  const fora = { ...antes?.fora }
  for (const [nome, valor] of Object.entries(precos)) {
    const antigo = Object.hasOwn(guardados, nome) ? guardados[nome] : null
    const saltou = antigo > 0 && Math.max(valor / antigo, antigo / valor) > vezes
    const desde = saltou ? (fora[nome] ?? emTexto(hora)) : null
    if (saltou && hora - Date.parse(desde) < espera) {
      fora[nome] = desde
      continue
    }
    delete fora[nome]
    certos[nome] = valor
    if (antigo === null || saltou) {
      guardados[nome] = valor
    }
  }
  const dosDeFora = Object.keys(fora).filter((nome) => Object.hasOwn(guardados, nome))
  return {
    certos,
    guardados: vira
      ? { ...certos, ...Object.fromEntries(dosDeFora.map((nome) => [nome, guardados[nome]])) }
      : guardados,
    fora
  }
}

export const emTexto = (hora) => new Date(hora).toISOString()

const quatroCasas = (numero) => Number(numero.toPrecision(4))

/**
 * Quanto vale uma de cada moeda, em exalted. Cada resposta traz o câmbio de uma hora um pouco diferente:
 * fica o do meio. Null se a configuração não pede câmbio.
 */
export function lerCambio(respostas, config, anterior) {
  const { campos, moedas } = config.fonte
  if (!campos.cambio) {
    return null
  }
  const vezes = config.limites.vezesQueOCambioPodeMudar
  const lidos = respostas.map((resposta) => {
    const principal = lerMoeda(moedas, pega(resposta, campos.moedaDaResposta))
    // A fonte diz quantas de cada uma compram uma da principal.
    const quantas = { [principal]: 1 }
    for (const [codigo, valor] of Object.entries(pega(resposta, campos.cambio) ?? {})) {
      const moeda = lerMoeda(moedas, codigo)
      if (moeda && moeda !== principal) {
        quantas[moeda] = valor
      }
    }
    if (!MOEDAS.every((moeda) => Number.isFinite(quantas[moeda]) && quantas[moeda] > 0)) {
      throw new NaoPublicar('a fonte não trouxe o câmbio entre as moedas')
    }
    return Object.fromEntries(MOEDAS.map((moeda) => [moeda, quantas.exalted / quantas[moeda]]))
  })
  const cambio = {}
  for (const moeda of MOEDAS) {
    const valores = lidos.map((lido) => lido[moeda]).sort((a, b) => a - b)
    cambio[moeda] = quatroCasas(valores[Math.floor(valores.length / 2)])
    if (valores.at(-1) / valores[0] > vezes) {
      throw new NaoPublicar('a fonte trouxe câmbios que não combinam')
    }
    const antes = anterior?.[moeda]
    if (antes && Math.max(cambio[moeda] / antes, antes / cambio[moeda]) > vezes) {
      throw new NaoPublicar('o câmbio saltou de uma vez')
    }
  }
  return cambio
}

/** A liga que os preços seguem ainda existe? Devolve um aviso se já há outra na frente dela. */
export function conferirLiga(resposta, config) {
  const nomes = Array.isArray(resposta)
    ? resposta.map((liga) => pega(liga, config.fonte.ligas.campo))
    : []
  if (!nomes.includes(config.liga)) {
    throw new NaoPublicar('a liga não está mais na lista da fonte')
  }
  return nomes[0] === config.liga ? '' : 'há uma liga mais nova na fonte: confira a do config.json'
}

const lerMoeda = (moedas, codigo) =>
  typeof codigo === 'string' && Object.hasOwn(moedas, codigo) ? moedas[codigo] : null

/** O arquivo que está no ar, conferido: comparar com um arquivo estragado não protege ninguém. */
export function lerAnterior(arquivo) {
  const nomeado = (item) => texto(item?.nome) && texto(item?.base)
  const preco = (item) => item?.valor > 0 && MOEDAS.includes(item.moeda)
  const listas = (um) =>
    Number.isFinite(Date.parse(um?.coletadoEm)) &&
    (!um.cambio || MOEDAS.every((moeda) => um.cambio[moeda] > 0)) &&
    Array.isArray(um.itens) &&
    um.itens.every((item) => nomeado(item) && preco(item)) &&
    Array.isArray(um.semPreco) &&
    um.semPreco.every((item) => nomeado(item) && item.leituras >= 0 && preco(item.ultimoConfiavel))
  const certo =
    arquivo?.formato === FORMATO &&
    typeof arquivo.liga === 'string' &&
    listas(arquivo) &&
    (!arquivo.referencia || listas(arquivo.referencia)) &&
    Number.isFinite(Date.parse(arquivo.valeAte)) &&
    SITUACOES.includes(arquivo.estado?.situacao) &&
    Number.isFinite(Date.parse(arquivo.estado.proximaTentativa))
  if (!certo) {
    throw new NaoPublicar('o arquivo que está no ar não se lê', { estragado: true })
  }
  return arquivo
}

/**
 * Compara com a `referencia`: os preços de até umas 12 horas atrás, e não os da última leitura, ou um número
 * falso subiria aos poucos, um pedaço a cada leitura. Preço que salta sai do arquivo até o salto se repetir por várias
 * leituras, sempre perto do mesmo tamanho. Quem saltou ou sumiu fica em `semPreco` com o último valor
 * confiável, para não voltar com qualquer número como se fosse item novo. Mudança em muitos de uma vez
 * parece troca de unidade, não mercado, e só uma pessoa libera.
 *
 * Só quando a referência é trocada (`vira`) uma leitura conta para aceitar o salto. Entre uma troca e outra,
 * ela só pode desfazer a conta. Devolve também a próxima `referencia`.
 */
export function comparar(lidos, referencia, limites, vira = true) {
  const conhecidos = new Map()
  for (const item of referencia.semPreco) {
    conhecidos.set(chave(item), { ...item, noAr: false })
  }
  for (const { nome, base, valor, moeda } of referencia.itens) {
    const ultimoConfiavel = { valor, moeda }
    conhecidos.set(chave({ nome, base }), { nome, base, ultimoConfiavel, leituras: 0, noAr: true })
  }
  const itens = []
  const semPreco = []
  const novos = []
  const recomecam = new Set()
  let continuam = 0
  let saltos = 0
  for (const item of lidos) {
    const antes = conhecidos.get(chave(item))
    conhecidos.delete(chave(item))
    continuam += antes?.noAr ? 1 : 0
    if (!antes || parecido(item, antes.ultimoConfiavel, limites.vezesQueUmPrecoPodeMudar)) {
      itens.push(item)
      if (!antes) {
        novos.push(item)
      } else if (!antes.noAr) {
        recomecam.add(chave(item))
      }
      continue
    }
    saltos += antes.noAr ? 1 : 0
    const { nome, base, ultimoConfiavel } = antes
    const salto = tamanhoDoSalto(item, ultimoConfiavel)
    const repetiu = antes.salto && salto.moeda === antes.salto.moeda
    const perto = repetiu && Math.abs(salto.dobras - antes.salto.dobras) <= 1
    if (!perto) {
      recomecam.add(chave(item))
    }
    const leituras = (perto ? antes.leituras : 0) + (vira ? 1 : 0)
    if (vira && leituras >= limites.leiturasParaAceitarMudanca) {
      itens.push(item)
    } else {
      semPreco.push({ nome, base, ultimoConfiavel, leituras, salto })
    }
  }
  for (const { nome, base, ultimoConfiavel } of conhecidos.values()) {
    semPreco.push({ nome, base, ultimoConfiavel, leituras: 0 })
  }
  const estavam = referencia.itens.length
  if (estavam && 1 - continuam / estavam > limites.parteQuePodeSumir) {
    throw new NaoPublicar(`sumiram ${estavam - continuam} de ${estavam} itens de uma vez`)
  }
  if (continuam && saltos / continuam > limites.parteQuePodeMudarDeUmaVez) {
    throw new NaoPublicar(`${saltos} de ${continuam} preços saltaram de uma vez`)
  }
  if (itens.length < limites.minimoDeItens) {
    throw new NaoPublicar(`só ${itens.length} preços sem suspeita, menos que o mínimo`)
  }
  const deAntes = {
    itens: [...referencia.itens, ...novos],
    semPreco: referencia.semPreco.map(({ salto, leituras, ...item }) =>
      recomecam.has(chave(item))
        ? { ...item, leituras: 0 }
        : { ...item, leituras, ...(salto && { salto }) }
    )
  }
  return { itens, semPreco, referencia: vira ? { itens, semPreco } : deAntes }
}

/** Quantas vezes dobrou ou caiu pela metade: reconhece o salto sem guardar o número suspeito. */
const tamanhoDoSalto = (novo, antigo) => ({
  moeda: novo.moeda,
  dobras: Math.round(Math.log2(novo.valor / antigo.valor))
})

const parecido = (novo, antigo, vezes) =>
  novo.moeda === antigo.moeda &&
  Math.max(novo.valor / antigo.valor, antigo.valor / novo.valor) <= vezes
