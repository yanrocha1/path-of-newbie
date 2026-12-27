import tls from 'node:tls'

/** An antivirus that looks inside the person's connections signs them again with a certificate it gave
 *  Windows. The browsers take it, and what this app asks for by Node takes it only when told to. */
export function trustWhatWindowsTrusts(system: NodeJS.Platform = process.platform): void {
  if (system !== 'win32') {
    return
  }
  try {
    tls.setDefaultCACertificates([
      ...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])
    ])
  } catch (error) {
    console.error('[poe2] the certificates of Windows were not read', error)
  }
}
