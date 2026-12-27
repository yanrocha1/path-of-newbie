/** Opens an address in the person's own browser. */
export function openOutside(url: string): void {
  window.api.shell
    .openUrl(url)
    .catch((error: unknown) => console.error('[poe2] the address was not opened', error))
}
