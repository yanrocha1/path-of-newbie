import tls from 'node:tls'
import { afterEach, expect, it, vi } from 'vitest'
import { trustWhatWindowsTrusts } from './windows-certificates'

const own = tls.getCACertificates('default')
afterEach(() => {
  vi.restoreAllMocks()
  tls.setDefaultCACertificates(own)
})
const withSystem = (system: () => string[]) => {
  const real = tls.getCACertificates
  vi.spyOn(tls, 'getCACertificates').mockImplementation((type) =>
    type === 'system' ? system() : real(type)
  )
  return vi.spyOn(tls, 'setDefaultCACertificates')
}

it('adds what Windows trusts to what the app already did, each one once', () => {
  const put = withSystem(() => [own[0]!, 'of an antivirus']).mockImplementation(() => undefined)
  trustWhatWindowsTrusts('win32')
  expect(put).toHaveBeenCalledExactlyOnceWith([...new Set(own), 'of an antivirus'])
})

it('changes nothing elsewhere, nor when Windows does not answer', () => {
  const put = withSystem(() => {
    throw new Error('no')
  })
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  trustWhatWindowsTrusts('linux')
  expect(said).not.toHaveBeenCalled()
  trustWhatWindowsTrusts('win32')
  expect(said).toHaveBeenCalledOnce()
  expect(put).not.toHaveBeenCalled()
})
