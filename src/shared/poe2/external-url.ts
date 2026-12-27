/** External links from the renderer may ONLY use http: or https:, never file:, javascript:, etc. */
export function isAllowedExternalHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') {
    return false
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0 || /[\r\n\0]/.test(trimmed)) {
    return false
  }
  try {
    const parsed = new URL(trimmed)
    // A name before "@" makes one site look like another.
    return /^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password
  } catch {
    return false
  }
}
