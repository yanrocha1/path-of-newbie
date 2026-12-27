// Um registro do jogo inventado: uma Ranger que sobe de nível e anda pela árvore de verdade até o
// encaixe de joia mais perto. O app instalado lê este arquivo como leria o do jogo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { RAIZ } from './combinados.mjs'

const arvore = join(RAIZ, 'resources/pob-engine/pob/src/TreeData/1_0/tree.lua')

/** O caminho da classe até o encaixe, pelos nomes que o jogo escreve. */
export function caminhoAteEncaixe(classe = 'Ranger') {
  const lua = readFileSync(arvore, 'utf8').replaceAll('\r\n', '\n')
  const pontos = new Map()
  let inicio = null
  for (const [, id, corpo] of lua
    .slice(lua.indexOf('\n\tnodes={'))
    .matchAll(/\n\t\t\[(\d+)\]=\{\n([\s\S]*?)\n\t\t\}/g)) {
    const ligacoes = /\n\t\t\tconnections=\{\n([\s\S]*?)\n\t\t\t\}/.exec(`\n${corpo}`)?.[1] ?? ''
    pontos.set(Number(id), {
      nome: /\n\t\t\tstringId="([^"]+)"/.exec(`\n${corpo}`)?.[1],
      encaixe: corpo.includes('\t\t\tisJewelSocket=true'),
      fora: corpo.includes('\t\t\tascendancyName='),
      perto: [...ligacoes.matchAll(/\bid=(\d+)/g)].map(([, outro]) => Number(outro))
    })
    if (/classesStart=\{([\s\S]*?)\}/.exec(corpo)?.[1].includes(`"${classe}"`)) {
      inicio = Number(id)
    }
  }
  for (const [id, { perto }] of pontos) {
    for (const outro of perto) {
      const volta = pontos.get(outro)?.perto
      if (volta && !volta.includes(id)) {
        volta.push(id)
      }
    }
  }
  const veioDe = new Map([[inicio, null]])
  for (const id of veioDe.keys()) {
    if (pontos.get(id).encaixe) {
      const caminho = []
      for (let em = id; em !== inicio; em = veioDe.get(em)) {
        caminho.unshift(pontos.get(em).nome)
      }
      return { encaixe: id, caminho }
    }
    for (const outro of pontos.get(id).perto) {
      if (!veioDe.has(outro) && pontos.get(outro)?.nome && !pontos.get(outro).fora) {
        veioDe.set(outro, id)
      }
    }
  }
  throw new Error('não achei um encaixe de joia na árvore')
}

/** Escreve o registro na pasta do jogo de mentira e devolve o número do encaixe. */
export function escreverJogo(pastaDoJogo) {
  const { encaixe, caminho } = caminhoAteEncaixe()
  let hora = Date.parse('2026-12-01T10:00:00Z')
  const linha = (resto) => {
    hora += 1000
    const quando = new Date(hora).toISOString().slice(0, 19).replaceAll('-', '/').replace('T', ' ')
    return `${quando} ${resto}\r\n`
  }
  const disse = (resto) => linha(`1234567 3ef2336a [INFO Client 4242] ${resto}`)
  const registro = join(pastaDoJogo, 'logs', 'Client.txt')
  mkdirSync(dirname(registro), { recursive: true })
  writeFileSync(
    registro,
    [
      linha('***** LOG FILE OPENING *****'),
      disse('Async connecting to mentira.exemplo:20481'),
      // Um ponto por nível, como no começo do jogo: assim o app não acha que perdeu um pedaço.
      ...caminho.flatMap((id, vez) => [
        disse(`: Mentirinha (Ranger) is now level ${vez + 2}`),
        disse(`Successfully allocated passive skill id: ${id}, name: Mentira`)
      ])
    ].join('')
  )
  return encaixe
}
