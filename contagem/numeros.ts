// Mostra ao dono quantos baixaram, quantos usam e quantos estão com o app aberto: npm run numeros
import address from '../src/shared/poe2/count/count-address.json' with { type: 'json' }
import type { Numbers } from './contar.ts'
import { readKey } from './dono.ts'

const RELEASES = 'https://api.github.com/repos/yanrocha1/path-of-newbie-instalador/releases'
const PAGE = 100
const PATIENCE_MS = 20_000
const isLocal = process.argv.includes('--local')

const show = (value: number): string => value.toLocaleString('pt-BR')

type Release = { tag_name: string; assets: { name: string; download_count: number }[] }

/** Public, and asked without any key. */
async function downloads(): Promise<{ version: string; count: number }[]> {
  const all: { version: string; count: number }[] = []
  for (let page = 1; ; page += 1) {
    const response = await fetch(`${RELEASES}?per_page=${PAGE}&page=${page}`, {
      headers: { 'User-Agent': 'PathOfNewbie', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(PATIENCE_MS)
    })
    if (!response.ok) {
      throw new Error(`o GitHub respondeu ${response.status}`)
    }
    const releases: Release[] = await response.json()
    for (const { tag_name: version, assets } of releases) {
      const count = assets
        .filter(({ name }) => name.endsWith('.exe'))
        .reduce((sum, asset) => sum + asset.download_count, 0)
      all.push({ version, count })
    }
    if (releases.length < PAGE) {
      return all
    }
  }
}

async function counted(): Promise<Numbers> {
  const service = isLocal ? 'http://127.0.0.1:8787/aberto' : address.address
  if (!service) {
    throw new Error('o serviço ainda não foi publicado (count-address.json está vazio)')
  }
  const key = readKey(isLocal)
  if (!key) {
    throw new Error('não achei a chave neste PC. Rode "npm run chave"')
  }
  const response = await fetch(new URL('/numeros', service), {
    headers: { Authorization: `Bearer ${key}` },
    redirect: 'error',
    signal: AbortSignal.timeout(PATIENCE_MS)
  })
  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? 'o serviço não aceitou a chave'
        : `o serviço respondeu ${response.status}`
    )
  }
  return response.json()
}

async function part(title: string, lines: () => Promise<string[]>): Promise<void> {
  console.log(`\n${title}`)
  try {
    console.log((await lines()).map((line) => `  ${line}`).join('\n'))
  } catch (error) {
    // `fetch` says only that it failed; the reason is behind it.
    console.log(`  Não deu para saber: ${error instanceof Error ? error.message : 'sem resposta'}`)
    process.exitCode = 1
  }
}

await part('BAIXARAM (downloads; quem atualiza conta de novo)', async () => {
  const found = await downloads()
  const total = found.reduce((sum, { count }) => sum + count, 0)
  return [
    `Total: ${show(total)}`,
    ...found.map(({ version, count }) => `${version.padEnd(12)} ${show(count)}`)
  ]
})

await part('USAM (instalações diferentes; sem quem desligou a contagem)', async () => {
  const { now, day, week, month, versions, before } = await counted()
  const byVersion = Object.entries(versions)
    .toSorted(([, one], [, other]) => other - one)
    .slice(0, 10)
    .map(([version, count]) => `${version}: ${show(count)}`)
  return [
    `Com o app aberto agora: ${show(now)}`,
    `Hoje, até agora:        ${show(day)}`,
    `Últimos 7 dias:         ${show(week)}`,
    `Últimos 30 dias:        ${show(month)}`,
    ...(byVersion.length > 0 ? [`Hoje, por versão:       ${byVersion.join(', ')}`] : []),
    ...(before.length > 0 ? ['', 'Dia         no dia   7 dias   30 dias'] : []),
    ...before.map(
      ({ date, ...of }) =>
        `${date}  ${show(of.day).padStart(6)}  ${show(of.week).padStart(7)}  ${show(of.month).padStart(8)}`
    )
  ]
})
