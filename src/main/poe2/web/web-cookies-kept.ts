import type { Cookies } from 'electron'

/** Chromium takes up to half a minute to write a cookie to the disk. If Windows closes the app before
 *  that, a login or a site's check that a person is there is lost, and the site asks for it again. */
const WRITE_AFTER_MS = 1_000

type Kept = Pick<Cookies, 'flushStore'> & {
  on: (event: 'changed', heard: () => void) => unknown
}

/** One write for all that changes together. */
export function keepCookiesSoon(cookies: Kept): void {
  let waiting = false
  cookies.on('changed', () => {
    if (waiting) {
      return
    }
    waiting = true
    setTimeout(() => {
      waiting = false
      cookies
        .flushStore()
        .catch((error: unknown) => console.error('[poe2] the logins were not written yet', error))
    }, WRITE_AFTER_MS).unref()
  })
}
