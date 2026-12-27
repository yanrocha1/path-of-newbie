import { connect, createServer, isIP, type LookupFunction, type Socket } from 'node:net'
import { networkInterfaces } from 'node:os'
import { isPublicAnswer, isPublicHost, sameHomeNetwork } from '../../../shared/poe2/web'

/** The pages' only way to the network. Chromium hands each connection here with the site's name; the
 *  name is looked up once, what came back is checked, and the connection goes to that same address.
 *  Checking the name before Chromium connects is not enough: a site can answer the second lookup
 *  with an address of the home network. It speaks SOCKS5, so HTTPS stays closed to it. */

export type FindAddresses = (host: string) => Promise<readonly string[]>
export type Way = { to: readonly string[] } | { closed: 'inside' | 'lost' }

const CONNECT_LIMIT_MS = 30_000
const NEXT_ADDRESS_MS = 500
const OWN_ADDRESSES_MS = 10_000
/** Chromium asks at once. Whoever connects and stays silent is not it. */
const ASK_LIMIT_MS = 10_000
/** The longest request SOCKS5 allows, and a greeting. */
const REQUEST_LIMIT = 600

const DONE = 0
const REFUSED = 2
const LOST = 4
const NO_ANSWER = 5
const UNKNOWN_REQUEST = 7

let own: { read: number; addresses: string[] } | null = null

/** With IPv6 this computer, and all of the home, have addresses that look like the internet's. */
function ownAddresses(): readonly string[] {
  const now = Date.now()
  if (!own || now - own.read > OWN_ADDRESSES_MS) {
    const addresses = Object.values(networkInterfaces()).flatMap((all) =>
      (all ?? []).map((one) => one.address)
    )
    own = { read: now, addresses }
  }
  return own.addresses
}

function isOutside(address: string): boolean {
  return isPublicAnswer(address) && !ownAddresses().some((mine) => sameHomeNetwork(mine, address))
}

/** Where a name leads now. One inner address among many closes the way, and so does no answer. */
export async function findWay(host: string, find: FindAddresses): Promise<Way> {
  if (!isPublicHost(host)) {
    return { closed: 'inside' }
  }
  let to: readonly string[]
  try {
    to = isIP(host) ? [host] : await find(host)
  } catch {
    return { closed: 'lost' }
  }
  if (to.length === 0) {
    return { closed: 'lost' }
  }
  return to.every(isOutside) ? { to } : { closed: 'inside' }
}

function reach(addresses: readonly string[], port: number): Socket {
  const lookup: LookupFunction = (_host, _options, done) =>
    done(
      null,
      addresses.map((address) => ({ address, family: isIP(address) }))
    )
  return connect({
    port,
    host: addresses.length === 1 ? addresses[0] : 'checked',
    lookup,
    autoSelectFamily: addresses.length > 1,
    autoSelectFamilyAttemptTimeout: NEXT_ADDRESS_MS,
    noDelay: true
  })
}

function reply(browser: Socket, code: number): void {
  const answer = Buffer.from([5, code, 0, 1, 0, 0, 0, 0, 0, 0])
  if (code === DONE) {
    browser.write(answer)
  } else {
    browser.end(answer)
  }
}

async function carry(
  browser: Socket,
  host: string,
  port: number,
  find: FindAddresses
): Promise<void> {
  const way = await findWay(host, find)
  if (browser.destroyed) {
    return
  }
  if ('closed' in way) {
    reply(browser, way.closed === 'lost' ? LOST : REFUSED)
    return
  }
  const site = reach(way.to, port)
  let open = false
  browser.once('close', () => site.destroy())
  site.setTimeout(CONNECT_LIMIT_MS, () => site.destroy())
  site.once('connect', () => {
    // The last word is the address really connected to, not any answer about it.
    if (!site.remoteAddress || !isOutside(site.remoteAddress)) {
      site.destroy()
      return
    }
    open = true
    site.setTimeout(0)
    reply(browser, DONE)
    browser.pipe(site).pipe(browser)
  })
  site.on('error', () => site.destroy())
  site.once('close', () => (open ? browser.end() : reply(browser, NO_ANSWER)))
}

/** The host and port of a complete request, null while bytes are missing. */
function readRequest(got: Buffer): { host: string; port: number } | 'unknown' | null {
  if (got.length < 5) {
    return null
  }
  // Only "connect", and only by name: Chromium writes even an IP as a name.
  if (got[0] !== 5 || got[1] !== 1 || got[3] !== 3) {
    return 'unknown'
  }
  const end = 5 + got[4]
  return got.length < end + 2
    ? null
    : { host: got.toString('latin1', 5, end).toLowerCase(), port: got.readUInt16BE(end) }
}

function serve(browser: Socket, find: FindAddresses, askLimitMs: number): void {
  browser.setTimeout(askLimitMs, () => browser.destroy())
  let got = Buffer.alloc(0)
  let greeted = false
  const read = (chunk: Buffer): void => {
    got = Buffer.concat([got, chunk])
    if (got[0] !== 5 || got.length > REQUEST_LIMIT) {
      // Not Chromium: some other program, or a page of the person's own browser, found the port.
      browser.destroy()
      return
    }
    if (!greeted) {
      if (got.length < 2 || got.length < 2 + got[1]) {
        return
      }
      got = got.subarray(2 + got[1])
      greeted = true
      browser.write(Buffer.from([5, 0]))
    }
    const request = got.length > 0 ? readRequest(got) : null
    if (!request) {
      return
    }
    browser.setTimeout(0)
    browser.off('data', read)
    browser.pause()
    if (request === 'unknown') {
      reply(browser, UNKNOWN_REQUEST)
      return
    }
    carry(browser, request.host, request.port, find).catch(() => browser.destroy())
  }
  browser.on('data', read)
  browser.on('error', () => browser.destroy())
}

export type WayOut = {
  port: number
  /** False from the moment it falls, even while an older connection is still alive in it. */
  isOpen: () => boolean
}

/** Opens the way on this computer only. */
export function openWayOut(
  find: FindAddresses,
  { askLimitMs = ASK_LIMIT_MS }: { askLimitMs?: number } = {}
): Promise<WayOut> {
  const server = createServer({ noDelay: true }, (browser) => serve(browser, find, askLimitMs))
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      server.on('error', (error) => console.error('[poe2] the way out of the pages', error))
      server.unref()
      const address = server.address()
      if (address && typeof address === 'object') {
        resolve({ port: address.port, isOpen: () => server.listening })
      } else {
        reject(new Error('The way out of the pages has no port'))
      }
    })
  })
}
