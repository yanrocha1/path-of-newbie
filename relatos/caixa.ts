// Says how full the service is, by the labels alone, so the owner hears of it before it fills.
import { readFileSync } from 'node:fs'
import path from 'node:path'

const MEGABYTE = 1024 * 1024
const DAY_MS = 24 * 3600 * 1000
const RHYTHM_DAYS = 7
/** From here on it is a warning. */
const NEAR = 0.7
const SOON_DAYS = 14

type Labelled = { id: string; at: number; bytes: number; photos?: number | null }
type Box = { name: string; ofDay: string; bytesOfDay: string; bytes: string }
const WITH_PHOTOS: Box = {
  name: 'Com foto',
  ofDay: 'COM_FOTO_POR_DIA',
  bytesOfDay: 'MB_COM_FOTO_POR_DIA',
  bytes: 'MB_COM_FOTO'
}
const ONLY_WORDS: Box = {
  name: 'Só texto',
  ofDay: 'SEM_FOTO_POR_DIA',
  bytesOfDay: 'MB_SEM_FOTO_POR_DIA',
  bytes: 'MB_SEM_FOTO'
}

function limitsWritten(): (name: string) => number {
  const file = readFileSync(path.join(import.meta.dirname, 'wrangler.toml'), 'utf8')
  return (name) => Number(new RegExp(`^${name} = "(\\d+)"`, 'm').exec(file)?.[1] ?? 0)
}

const mb = (bytes: number): string =>
  (bytes / MEGABYTE).toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export function describeBox({
  reports,
  photos,
  now,
  limitOf = limitsWritten()
}: {
  reports: readonly Labelled[]
  photos: readonly Labelled[]
  now: number
  limitOf?: (name: string) => number
}): string {
  const today = Math.floor(now / DAY_MS)
  const describe = (
    box: Box,
    words: readonly Labelled[],
    pictures: readonly Labelled[]
  ): string => {
    const all = [...words, ...pictures]
    const sum = (some: readonly Labelled[]): number =>
      some.reduce((total, { bytes }) => total + bytes, 0)
    const isToday = ({ at }: Labelled): boolean => Math.floor(at / DAY_MS) === today
    const limit = limitOf(box.bytes) * MEGABYTE
    const used = sum(all)
    const left = Math.max(0, limit - used)
    const rhythm = sum(all.filter(({ at }) => at > now - RHYTHM_DAYS * DAY_MS)) / RHYTHM_DAYS
    const days = rhythm > 0 ? Math.floor(left / rhythm) : null
    const count = words.filter(isToday).length
    const ofDay = sum(all.filter(isToday))
    const isNear = used >= NEAR * limit || (days !== null && days < SOON_DAYS)
    const isDayNear =
      count >= NEAR * limitOf(box.ofDay) || ofDay >= NEAR * limitOf(box.bytesOfDay) * MEGABYTE
    return [
      `${box.name}: ${mb(used)} de ${mb(limit)} MB, faltam ${mb(left)} MB para encher`,
      days === null || days > 365
        ? ''
        : `. No ritmo dos últimos ${RHYTHM_DAYS} dias, enche em ${days} dias`,
      `. Hoje: ${count} de ${limitOf(box.ofDay)} relatos, ${mb(ofDay)} de ${limitOf(box.bytesOfDay)} MB.`,
      isNear ? '\n  ATENÇÃO: está perto de encher. Feche relatos antigos ou veja o LEIA-ME.' : '',
      isDayNear ? '\n  ATENÇÃO: o limite de hoje está perto. Ele recomeça à meia-noite UTC.' : ''
    ].join('')
  }
  const isWords = ({ photos: bytes }: Labelled): boolean => bytes === 0
  return [
    describe(
      WITH_PHOTOS,
      reports.filter((one) => !isWords(one)),
      photos
    ),
    describe(ONLY_WORDS, reports.filter(isWords), [])
  ].join('\n')
}
