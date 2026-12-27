// Troca o arquivo unicos.json do gist secreto pelo que a coleta escreveu. É o único programa que recebe a
// chave: ela vai só para api.github.com e nunca aparece no que ele escreve na tela.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { CAMINHO } from './coletar.mjs'

export const ARQUIVO = 'unicos.json'

export async function gravarNoGist({ gist, chave, texto, buscar = fetch }) {
  if (!/^[0-9a-f]{20,64}$/.test(gist ?? '')) {
    throw new Error('PRECOS_GIST não é o código de um gist')
  }
  if (!chave) {
    throw new Error('falta o segredo PRECOS_GIST_CHAVE no repositório')
  }
  let resposta
  try {
    resposta = await buscar(`https://api.github.com/gists/${gist}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${chave}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'PathOfNewbie-precos'
      },
      body: JSON.stringify({ files: { [ARQUIVO]: { content: texto } } }),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    })
  } catch {
    throw new Error('o GitHub não respondeu')
  }
  if (resposta.status === 401) {
    throw new Error('o GitHub não aceitou a chave: ela venceu ou foi apagada')
  }
  if (resposta.status === 403 || resposta.status === 404) {
    throw new Error(
      `o GitHub respondeu ${resposta.status}: a chave não tem a permissão de gists, ou o gist não é desta conta`
    )
  }
  if (resposta.status !== 200) {
    throw new Error(`o GitHub respondeu ${resposta.status}`)
  }
  const gravado = (await resposta.json()).files?.[ARQUIVO]?.size
  if (gravado !== Buffer.byteLength(texto)) {
    throw new Error('o arquivo gravado não tem o tamanho do que foi enviado')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const texto = readFileSync(join(import.meta.dirname, 'saida', CAMINHO), 'utf8')
    await gravarNoGist({
      gist: process.env.PRECOS_GIST,
      chave: process.env.PRECOS_GIST_CHAVE,
      texto
    })
    console.log('Arquivo gravado no gist.')
  } catch (erro) {
    console.error(`Nada foi gravado: ${erro.message}`)
    process.exitCode = 1
  }
}
