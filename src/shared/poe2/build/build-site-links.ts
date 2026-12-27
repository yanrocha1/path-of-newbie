import { Poe2BuildError } from './build-errors'
import type { Poe2BuildSiteId } from './build-types'

export type ResolvedPobBuildLink = {
  readonly site: Poe2BuildSiteId
  readonly displayUrl: string
  readonly fetchUrl: string
}

const BUILD_ID_RE = /^[A-Za-z0-9_-]{2,64}$/
const PASTEBIN_ID_RE = /^[A-Za-z0-9]{4,32}$/

function assertSafeHttpsUrl(rawUrl: string): URL {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    throw new Poe2BuildError('link-not-accepted', 'invalid URL')
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) {
    throw new Poe2BuildError(
      'link-not-accepted',
      'only standard HTTPS links without credentials are allowed'
    )
  }
  return parsed
}

function pathSegments(url: URL): string[] {
  return url.pathname.split('/').filter((segment) => segment.length > 0)
}

type OtherSite = {
  readonly site: Poe2BuildSiteId
  readonly idOf: (parts: readonly string[]) => string | undefined
  readonly shown: (id: string) => string
  readonly raw: (id: string) => string
}

const only = (parts: readonly string[]): string | undefined =>
  parts.length === 1 ? parts[0] : undefined

const OTHER_SITES: Readonly<Record<string, OtherSite>> = {
  'pob.codes': {
    site: 'pob.codes',
    idOf: (parts) => (parts.length === 2 && parts[0] === 'b' ? parts[1] : undefined),
    shown: (id) => `https://pob.codes/b/${id}`,
    raw: (id) => `https://api.pob.codes/${id}/raw`
  },
  'pastebinp.com': {
    site: 'pastebinp.com',
    idOf: only,
    shown: (id) => `https://pastebinp.com/${id}`,
    raw: (id) => `https://pastebinp.com/raw/${id}`
  },
  'rentry.co': {
    site: 'rentry.co',
    idOf: only,
    shown: (id) => `https://rentry.co/${id}`,
    raw: (id) => `https://rentry.co/paste/${id}/raw`
  }
}

/**
 * Validates and converts a user-provided build link into its verified plain-text download URL.
 * Rejects any site outside the closed allowlist.
 */
export function resolvePobBuildLink(rawUrl: string): ResolvedPobBuildLink {
  const url = assertSafeHttpsUrl(rawUrl)
  const host = url.hostname.toLowerCase()
  const parts = pathSegments(url)

  // 1. pobb.in: https://pobb.in/<id>[/raw], https://pobb.in/pob/<id>, https://pobb.in/u/<user>/<id>[/raw]
  if (host === 'pobb.in') {
    if (parts[0] === 'u' && (parts.length === 3 || (parts.length === 4 && parts[3] === 'raw'))) {
      const user = parts[1]!
      const id = parts[2]!
      if (BUILD_ID_RE.test(user) && BUILD_ID_RE.test(id)) {
        return {
          site: 'pobb.in',
          displayUrl: `https://pobb.in/u/${user}/${id}`,
          fetchUrl: `https://pobb.in/u/${user}/${id}/raw`
        }
      }
    } else if (parts[0] === 'pob' && parts.length === 2 && BUILD_ID_RE.test(parts[1]!)) {
      const id = parts[1]!
      return {
        site: 'pobb.in',
        displayUrl: `https://pobb.in/${id}`,
        fetchUrl: `https://pobb.in/${id}/raw`
      }
    } else if (
      (parts.length === 1 || (parts.length === 2 && parts[1] === 'raw')) &&
      BUILD_ID_RE.test(parts[0]!)
    ) {
      const id = parts[0]!
      return {
        site: 'pobb.in',
        displayUrl: `https://pobb.in/${id}`,
        fetchUrl: `https://pobb.in/${id}/raw`
      }
    }
    throw new Poe2BuildError('link-not-accepted', 'unsupported pobb.in path')
  }

  // 2. maxroll.gg: https://maxroll.gg/poe2/pob/<id> or /poe2/api/pob/<id>
  if (host === 'maxroll.gg' || host === 'www.maxroll.gg') {
    const id =
      parts.length === 3 && parts[0] === 'poe2' && parts[1] === 'pob'
        ? parts[2]
        : parts.length === 4 && parts[0] === 'poe2' && parts[1] === 'api' && parts[2] === 'pob'
          ? parts[3]
          : null
    if (id && BUILD_ID_RE.test(id)) {
      return {
        site: 'maxroll.gg',
        displayUrl: `https://maxroll.gg/poe2/pob/${id}`,
        fetchUrl: `https://maxroll.gg/poe2/api/pob/${id}`
      }
    }
    throw new Poe2BuildError('link-not-accepted', 'unsupported maxroll.gg path')
  }

  // 3. poe.ninja / poe2.ninja: /poe2/pob/<id>, /poe2/pob/raw/<id>, poe2.ninja/pob/<id>
  if (host === 'poe.ninja' || host === 'www.poe.ninja' || host === 'poe2.ninja') {
    let id: string | null = null
    if (parts.length === 3 && parts[0] === 'poe2' && parts[1] === 'pob') {
      id = parts[2]!
    } else if (
      parts.length === 4 &&
      parts[0] === 'poe2' &&
      parts[1] === 'pob' &&
      parts[2] === 'raw'
    ) {
      id = parts[3]!
    } else if (host === 'poe2.ninja' && parts.length === 2 && parts[0] === 'pob') {
      id = parts[1]!
    }
    if (id && BUILD_ID_RE.test(id)) {
      return {
        site: 'poe.ninja',
        displayUrl: `https://poe.ninja/poe2/pob/${id}`,
        fetchUrl: `https://poe.ninja/poe2/pob/raw/${id}`
      }
    }
    throw new Poe2BuildError('link-not-accepted', 'unsupported poe.ninja path')
  }

  // 4. poe2db.tw: https://poe2db.tw/pob/<id>[/raw]
  if (host === 'poe2db.tw') {
    const id =
      parts[0] === 'pob' && (parts.length === 2 || (parts.length === 3 && parts[2] === 'raw'))
        ? parts[1]
        : null
    if (id && BUILD_ID_RE.test(id)) {
      return {
        site: 'poe2db.tw',
        displayUrl: `https://poe2db.tw/pob/${id}`,
        fetchUrl: `https://poe2db.tw/pob/${id}/raw`
      }
    }
    throw new Poe2BuildError('link-not-accepted', 'unsupported poe2db.tw path')
  }

  // 5. pastebin.com: https://pastebin.com/<key> or https://pastebin.com/raw/<key>
  if (host === 'pastebin.com' || host === 'www.pastebin.com') {
    const id =
      parts.length === 1 ? parts[0] : parts.length === 2 && parts[0] === 'raw' ? parts[1] : null
    if (id && PASTEBIN_ID_RE.test(id)) {
      return {
        site: 'pastebin.com',
        displayUrl: `https://pastebin.com/${id}`,
        fetchUrl: `https://pastebin.com/raw/${id}`
      }
    }
    throw new Poe2BuildError('link-not-accepted', 'unsupported pastebin.com path')
  }

  // 6. The rest of Path of Building's own list, each with one kind of address.
  const other = Object.hasOwn(OTHER_SITES, host) ? OTHER_SITES[host] : undefined
  const id = other?.idOf(parts)
  if (other && id && BUILD_ID_RE.test(id)) {
    return { site: other.site, displayUrl: other.shown(id), fetchUrl: other.raw(id) }
  }

  throw new Poe2BuildError('link-not-accepted', `host ${host} is not in allowlist`)
}
