import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { readReportIdentity } from './report-facts'
import { accountNicknames } from '../accounts/account-nicknames'
import { createReportRedactor } from './report-redaction'

const place = vi.hoisted(() => ({ userData: '' }))
vi.mock('electron', () => ({
  app: { getPath: () => place.userData, getAppPath: () => place.userData }
}))

it('cuts the nickname written in Settings, which the AI repeats in its answers', async () => {
  place.userData = await mkdtemp(path.join(tmpdir(), 'poe2-nickname-'))
  try {
    await mkdir(path.join(place.userData, 'floating-workspace'))
    await writeFile(
      path.join(place.userData, 'floating-workspace', 'app-preferences.json'),
      JSON.stringify({ nickname: 'Marcelinho' })
    )
    const redact = createReportRedactor(await readReportIdentity())
    expect(redact('Oi, Marcelinho! Seu dano é 91523.')).toBe('Oi, [***]! Seu dano é 91523.')
  } finally {
    await rm(place.userData, { recursive: true, force: true })
  }
})

it('cuts the names given to the accounts, and not the ordinary words in them', async () => {
  place.userData = await mkdtemp(path.join(tmpdir(), 'poe2-nickname-'))
  try {
    const names = accountNicknames({
      managedAccountDisplayNames: {
        claude: { a: 'Zezinho Contapaga', b: 'Conta principal' },
        codex: { c: 'ChatGPT do Tonhão' }
      }
    })
    const redact = createReportRedactor(await readReportIdentity(names))
    expect(redact('Parou quando usei Zezinho Contapaga')).toBe('Parou quando usei [***]')
    expect(redact('zezinho, e depois Tonhao')).toBe('[***], e depois [***]')
    const usual = 'A conta principal do ChatGPT parou.'
    expect(redact(usual)).toBe(usual)
  } finally {
    await rm(place.userData, { recursive: true, force: true })
  }
})
