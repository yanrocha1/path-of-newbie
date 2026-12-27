/** Some sites first want to be sure that a person is there. The person does it in the page, as in any
 *  browser: the app only knows that this is what shows, to say so instead of "the site failed". */

/** Cloudflare puts it on its own check, and documents it for programs to tell the check from a page.
 *  Only this header is read, never the page. */
const CHECK_HEADER = 'cf-mitigated'
const CHECK = 'challenge'

const checking = new Set<number>()

export function readPersonCheck(
  page: number,
  headers: Readonly<Record<string, string[]>> | undefined
): void {
  const asks = Object.entries(headers ?? {}).some(
    ([name, values]) =>
      name.toLowerCase() === CHECK_HEADER &&
      values.some((value) => value.trim().toLowerCase() === CHECK)
  )
  if (asks) {
    checking.add(page)
  } else {
    checking.delete(page)
  }
}

/** Whether the page that just opened there is a site's check. */
export function asksForPerson(page: number): boolean {
  return checking.has(page)
}

export function forgetPersonCheck(page: number): void {
  checking.delete(page)
}
