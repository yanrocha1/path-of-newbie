// Responde no lugar dos sites que a prova nunca pode chamar: o de trocas, o que recebe os relatos e o
// da empresa da chave. O arquivo hosts da máquina manda esses nomes para cá (127.0.0.1).
//   node sites-de-mentira.mjs <certificado.pfx> <pasta dos registros> [porta]
// Cada pedido vira uma linha em pedidos.jsonl. A chave nunca é anotada, só se ela veio e onde.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { join } from 'node:path'
import { CHAVE_FALSA, SENHA_DO_CERTIFICADO, SITES } from './combinados.mjs'

const [certificado, pasta, porta = '443'] = process.argv.slice(2)
mkdirSync(pasta, { recursive: true })

const limites = (qual) => ({
  'X-Rate-Limit-Policy': `trade-${qual}-request-limit`,
  'X-Rate-Limit-Rules': 'Ip',
  'X-Rate-Limit-Ip': '5:10:60,15:60:300,30:300:1800',
  'X-Rate-Limit-Ip-State': '1:10:0,1:60:0,1:300:0'
})
const anuncio = (id, vez) => ({
  id,
  listing: {
    method: 'psapi',
    indexed: '2030-01-01T00:00:00Z',
    fee: 900,
    hideout_token: 'mentira',
    account: { name: `Mentira#${vez}` },
    price: { type: '~b/o', amount: 5 + vez, currency: 'exalted' }
  },
  item: { name: 'Mentira', typeLine: 'Anel de mentira' }
})

const respostas = {
  [SITES.trocas](caminho) {
    if (caminho.startsWith('/api/trade2/search/')) {
      const result = Array.from({ length: 10 }, (_, vez) => String(vez).padStart(64, 'a'))
      return {
        headers: limites('search'),
        body: { id: 'BuscaDeMentira', complexity: 5, total: 10, result }
      }
    }
    if (caminho.startsWith('/api/trade2/fetch/')) {
      const ids = caminho.split('/').at(-1).split('?')[0].split(',')
      return { headers: limites('fetch'), body: { result: ids.map(anuncio) } }
    }
    return { status: 404, body: {} }
  },
  [SITES.relatos]: () => ({ status: 201, body: { ok: true } }),
  [SITES.empresa]: () => ({
    body: {
      choices: [{ message: { role: 'assistant', content: 'Oi' } }],
      usage: { total_tokens: 3 }
    }
  })
}

createServer(
  { pfx: readFileSync(certificado), passphrase: SENHA_DO_CERTIFICADO },
  async (pedido, resposta) => {
    const partes = []
    for await (const parte of pedido) {
      partes.push(parte)
    }
    const corpo = Buffer.concat(partes)
    const site = String(pedido.headers.host).split(':')[0]
    const temChave = (valor) => String(valor).includes(CHAVE_FALSA)
    const anotado = {
      site,
      metodo: pedido.method,
      caminho: temChave(pedido.url) ? '(tinha a chave)' : pedido.url,
      bytes: corpo.length,
      chaveEm: [
        ...Object.keys(pedido.headers).filter((nome) => temChave(pedido.headers[nome])),
        ...(temChave(corpo.toString('latin1')) ? ['corpo'] : []),
        ...(temChave(pedido.url) ? ['endereço'] : [])
      ]
    }
    if (site === SITES.relatos) {
      writeFileSync(join(pasta, 'relato.bin'), corpo)
    }
    appendFileSync(join(pasta, 'pedidos.jsonl'), `${JSON.stringify(anotado)}\n`)
    const {
      status = 200,
      headers = {},
      body
    } = respostas[site]?.(pedido.url) ?? {
      status: 404,
      body: {}
    }
    resposta
      .writeHead(status, { 'content-type': 'application/json', ...headers })
      .end(JSON.stringify(body))
  }
).listen(Number(porta), '127.0.0.1', () => writeFileSync(join(pasta, 'pronto.txt'), ''))
