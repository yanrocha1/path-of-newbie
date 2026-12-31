// Lê e grava o arquivo de preços no ramo dele, pela API do GitHub. Só este programa e o `corrente.mjs`
// recebem o GITHUB_TOKEN da rodada: ele vai só para api.github.com e nunca aparece no que se escreve na tela.
// A leitura também é por aqui porque raw.githubusercontent.com repete a mesma resposta por 5 minutos, e uma
// espera pedida pela fonte não pode passar despercebida.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { NO_AR, NOVO } from './coletar.mjs'

export const RAMO = 'precos-no-ar'
export const ARQUIVO = 'unicos.json'
const TENTATIVAS = 3

export const LEIA_ME = `# Preços no ar

O robô deste repositório refaz este ramo a cada coleta: ele tem sempre um commit só. O app lê o \`${ARQUIVO}\`.

Não mude nada aqui: a próxima coleta apaga. O programa e as regras estão na pasta [precos](../main/precos/LEIA-ME.md) do ramo principal.
`

export function abrir({ repositorio, token, buscar = fetch, pausa = 10_000 }) {
  if (!/^\w[\w.-]*\/[\w.-]+$/.test(repositorio ?? '')) {
    throw new Error('GITHUB_REPOSITORY não é o nome de um repositório')
  }
  if (!token) {
    throw new Error('falta o GITHUB_TOKEN da rodada')
  }
  /** Tropeço do GitHub tenta de novo. Resposta fora de `aceita` é erro, sem o texto dela na tela. */
  return async function pedir(metodo, caminho, { corpo, aceita = [], tipo = 'json' } = {}) {
    for (let vez = 1; ; vez += 1) {
      const resposta = await buscar(`https://api.github.com/repos/${repositorio}/${caminho}`, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept:
            tipo === 'json' ? 'application/vnd.github+json' : 'application/vnd.github.raw+json',
          'Content-Type': 'application/json',
          'User-Agent': 'PathOfNewbie-precos'
        },
        ...(corpo && { body: JSON.stringify(corpo) }),
        redirect: 'error',
        signal: AbortSignal.timeout(30_000)
      }).catch(() => null)
      if (resposta?.ok || aceita.includes(resposta?.status)) {
        return resposta
      }
      const passa = !resposta || resposta.status === 429 || resposta.status >= 500
      if (!passa || vez === TENTATIVAS) {
        throw new Error(
          resposta
            ? `o GitHub respondeu ${resposta.status} a ${metodo} ${caminho}`
            : 'o GitHub não respondeu'
        )
      }
      await esperar(pausa)
    }
  }
}

/** O texto do arquivo no ar, ou null se o ramo ou o arquivo ainda não existe. */
export async function lerDoRamo(acesso) {
  const pedir = abrir(acesso)
  const resposta = await pedir('GET', `contents/${ARQUIVO}?ref=${RAMO}`, {
    aceita: [404],
    tipo: 'texto'
  })
  return resposta.status === 404 ? null : resposta.text()
}

/** Troca o ramo inteiro por um commit sem pai. Sem dizer autor, o GitHub assina como o robô do Actions. */
export async function gravarNoRamo({ texto, ...acesso }) {
  const pedir = abrir(acesso)
  const criado = async (caminho, corpo) => (await pedir('POST', caminho, { corpo })).json()
  const arquivo = (path, content) => ({ path, mode: '100644', type: 'blob', content })
  const { sha: tree } = await criado('git/trees', {
    tree: [arquivo(ARQUIVO, texto), arquivo('LEIA-ME.md', LEIA_ME)]
  })
  const { sha } = await criado('git/commits', { message: 'Preços', tree, parents: [] })
  const existe = await pedir('GET', `git/ref/heads/${RAMO}`, { aceita: [404] })
  const troca =
    existe.status === 404
      ? await pedir('POST', 'git/refs', { corpo: { ref: `refs/heads/${RAMO}`, sha } })
      : await pedir('PATCH', `git/refs/heads/${RAMO}`, { corpo: { sha, force: true } })
  if ((await troca.json()).object?.sha !== sha) {
    throw new Error('o ramo não ficou no commit que foi enviado')
  }
}

async function rodar(o) {
  const noDisco = (nome) => join(import.meta.dirname, nome)
  const acesso = {
    repositorio: process.env.GITHUB_REPOSITORY,
    token: process.env.GITHUB_TOKEN
  }
  if (o === 'ler') {
    const texto = await lerDoRamo(acesso)
    mkdirSync(dirname(noDisco(NO_AR)), { recursive: true })
    rmSync(noDisco(NO_AR), { force: true })
    if (texto !== null) {
      writeFileSync(noDisco(NO_AR), texto)
    }
    console.log(texto === null ? 'O ramo ainda não tem arquivo.' : 'Arquivo do ramo lido.')
  } else if (o === 'gravar') {
    await gravarNoRamo({ ...acesso, texto: readFileSync(noDisco(NOVO), 'utf8') })
    console.log('Arquivo gravado no ramo.')
  } else {
    throw new Error('diga "ler" ou "gravar"')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await rodar(process.argv[2])
  } catch (erro) {
    console.error(`Não deu: ${erro.message}`)
    process.exitCode = 1
  }
}
