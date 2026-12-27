/** Which addresses the Browser tab may reach: web pages on the public internet and nothing else.
 *  This computer, the home network and the app's own addresses are always refused. */

const LOCAL_NAMES =
  /(?:^|\.)(?:localhost|local|localdomain|internal|intranet|lan|home|corp|home\.arpa)$/
const MAX_ADDRESS = 8_192

/** Ranges that never name a public site: [first address, prefix length]. */
const RESERVED_IPV4 = [
  [[0, 0, 0, 0], 8],
  [[10, 0, 0, 0], 8],
  [[100, 64, 0, 0], 10],
  [[127, 0, 0, 0], 8],
  [[169, 254, 0, 0], 16],
  [[172, 16, 0, 0], 12],
  [[192, 0, 0, 0], 24],
  [[192, 168, 0, 0], 16],
  [[198, 18, 0, 0], 15],
  [[224, 0, 0, 0], 3]
] as const

function number32(octets: readonly number[]): number {
  return octets.reduce((sum, octet) => sum * 256 + octet, 0)
}

function ipv4Octets(address: string): number[] | null {
  const octets = address.split('.').map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : 256))
  return octets.length === 4 && octets.every((octet) => octet <= 255) ? octets : null
}

function isPublicIpv4(octets: readonly number[]): boolean {
  const value = number32(octets)
  return !RESERVED_IPV4.some(([first, bits]) => {
    const size = 2 ** (32 - bits)
    return Math.floor(value / size) === Math.floor(number32(first) / size)
  })
}

/** The eight groups of an IPv6 address, or null when it is not one. */
function ipv6Groups(address: string): number[] | null {
  const dotted = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(address)
  const octets = dotted ? ipv4Octets(dotted[2]) : null
  if (dotted && !octets) {
    return null
  }
  const text =
    dotted && octets
      ? `${dotted[1]}${(octets[0] * 256 + octets[1]).toString(16)}:${(octets[2] * 256 + octets[3]).toString(16)}`
      : address
  const sides = text.split('::')
  if (sides.length > 2) {
    return null
  }
  const [head, tail] = [sides[0], sides[1] ?? ''].map((side) => (side ? side.split(':') : []))
  const missing = 8 - head.length - tail.length
  if (sides.length === 2 ? missing < 1 : missing !== 0) {
    return null
  }
  const groups = [...head, ...Array<string>(missing).fill('0'), ...tail]
  return groups.every((group) => /^[0-9a-f]{1,4}$/i.test(group))
    ? groups.map((group) => Number.parseInt(group, 16))
    : null
}

function carriedIpv4(high: number, low: number): number[] {
  return [high >> 8, high & 255, low >> 8, low & 255]
}

function isPublicIpv6(groups: readonly number[]): boolean {
  const [first, second] = groups
  // Networks with only IPv6 reach the IPv4 internet through this prefix.
  if (first === 0x64 && second === 0xff9b && groups.slice(2, 6).every((group) => group === 0)) {
    return isPublicIpv4(carriedIpv4(groups[6], groups[7]))
  }
  if (first === 0x2002) {
    return isPublicIpv4(carriedIpv4(second, groups[2]))
  }
  // 2000::/3 is all of the public space; 2001::/32 is a tunnel that hides another address.
  return (first & 0xe000) === 0x2000 && !(first === 0x2001 && second === 0)
}

/** An IP as numbers. Null when the text is not an IP. */
export function isPublicIp(address: string): boolean | null {
  const bare = address.replace(/^\[|\]$/g, '').replace(/%.*$/, '')
  const octets = ipv4Octets(bare)
  if (octets) {
    return isPublicIpv4(octets)
  }
  const groups = bare.includes(':') ? ipv6Groups(bare) : null
  return groups ? isPublicIpv6(groups) : bare.includes(':') ? false : null
}

/** Where a name led once looked up. Some VPNs answer every name with 198.18.x.x and forward it. */
export function isPublicAnswer(address: string): boolean {
  return /^198\.1[89]\./.test(address) || isPublicIp(address) === true
}

/** Providers give a home at least this much of IPv6, all of it with public addresses. */
const HOME_IPV6_BITS = 56

/** Whether an address is this computer (`mine`) or, in IPv6, something else in the same home. */
export function sameHomeNetwork(mine: string, address: string): boolean {
  const [ours, theirs] = [mine, address].map((one) => {
    const bare = one.replace(/%.*$/, '')
    return bare.includes(':') ? ipv6Groups(bare) : null
  })
  if (!ours || !theirs) {
    return mine === address
  }
  return ours
    .slice(0, 4)
    .every((group, at) =>
      at < 3
        ? group === theirs[at]
        : group >> (64 - HOME_IPV6_BITS) === theirs[at] >> (64 - HOME_IPV6_BITS)
    )
}

/** `hostname` as a parsed URL gives it, so odd spellings of an IP are already numbers. */
export function isPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, '')
  return isPublicIp(host) ?? (host.includes('.') && !LOCAL_NAMES.test(host))
}

function parsed(address: unknown): URL | null {
  if (typeof address !== 'string' || address.length > MAX_ADDRESS) {
    return null
  }
  try {
    return new URL(address)
  } catch {
    return null
  }
}

/** What the tab itself may show. */
export function isWebPage(address: unknown): address is string {
  const url = parsed(address)
  return (
    url !== null &&
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    isPublicHost(url.hostname)
  )
}

/** What a page may ask the network for. */
export function isWebRequest(address: string): boolean {
  const url = parsed(address)
  return url !== null && /^(?:https?|wss?):$/.test(url.protocol) && isPublicHost(url.hostname)
}

export type ReadAddress = { url: string } | { refused: 'unreadable' | 'internal' }

/** An address as people write or paste it. */
export function readAddress(written: string): ReadAddress {
  const text = written.trim()
  if (!text || /\s/.test(text)) {
    return { refused: 'unreadable' }
  }
  const scheme = /^([a-z][a-z0-9+.-]*):(?!\d)/i.exec(text)?.[1]?.toLowerCase()
  if (scheme && scheme !== 'https' && scheme !== 'http') {
    return { refused: 'internal' }
  }
  const url = parsed(scheme ? text : `https://${text}`)
  // A name before "@" makes one site look like another.
  if (!url || url.username || url.password) {
    return { refused: 'unreadable' }
  }
  if (isWebPage(url.href)) {
    return { url: url.href }
  }
  const local = isPublicIp(url.hostname) === false || LOCAL_NAMES.test(url.hostname)
  return { refused: local ? 'internal' : 'unreadable' }
}

/** The site's name without the "www.", or the address itself when it has none. */
export function siteName(address: string): string {
  return parsed(address)?.hostname.replace(/^www\./, '') || address
}
