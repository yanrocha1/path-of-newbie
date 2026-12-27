import { isIPv4 } from 'node:net'

const WEB_ADDRESS =
  /\b((?:https?|wss?):\/\/)(?:[^\s/@"'<>]*@)?(\[[0-9a-f:.%]+\]|[^\s/?#"'<>()[\]{}\\,;]+)[^\s"'<>]*/gi
const BARE_ADDRESS =
  /(?<![\p{L}\p{N}@/.-])((?:[a-z0-9-]+\.)+(?:com|net|org|ninja|in|gg|io|app|dev|br|tv|me))[/?#][^\s"'<>]*/giu

const MAIL_NAME = String.raw`(?<![\p{L}\p{N}._%+'-])[\p{L}\p{N}._%+'-]+(?:\s+(?:ponto|dot)\s+[\p{L}\p{N}._%+-]+){0,3}`
const MAIL_HOST = String.raw`[\p{L}\p{N}-]+(?:(?:\.|\s+(?:ponto|dot)\s+)[\p{L}\p{N}-]+)*`
const MAIL_AT = String.raw`\s*[([{]\s*(?:at|arroba|@)\s*[)\]}]\s*|\s+arroba\s+`
/** Half an e-mail counts as one; `electron@42.1` is a version. */
const E_MAILS = [
  new RegExp(String.raw`${MAIL_NAME}@(?!\d+(?:\.\d+)*(?![\p{L}\p{N}.-]))(?:${MAIL_HOST})?`, 'giu'),
  new RegExp(`${MAIL_NAME}(?:${MAIL_AT})${MAIL_HOST}`, 'giu'),
  new RegExp(String.raw`${MAIL_NAME}(?:\s@\s?|@\s)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+`, 'giu'),
  new RegExp(String.raw`${MAIL_NAME}\s+at\s+[\p{L}\p{N}-]+\s+dot\s+[\p{L}\p{N}-]+`, 'giu')
]

const IPV4 = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?!\d|\.\d)/g
const IPV4_IN_A_HOST = /(?<![\p{L}\p{N}-])(?:\d{1,3}-){3}\d{1,3}(?=[.-]\p{L})/gu
const VERSION_BEFORE = /(?:vers(?:ão|ao|ion)|\bv)[\s.:]*$/i
/** Also the hardware address of a network card, written the same way. A label may be glued: `IP:2804:…`. */
const COLON_GROUPS =
  /(?<![\p{L}\p{N}.])[0-9a-f]{0,4}(?::[0-9a-f]{0,5}){2,9}(?:\.\d{1,3}){0,3}(?:%\w{1,20})?(?![\p{L}\p{N}])/giu
const HARDWARE = /(?<![\p{L}\p{N}-])[0-9a-f]{2}(?:-[0-9a-f]{2}){5}(?![\p{L}\p{N}-])/giu

export function hostsOnly(text: string): string {
  return text.replace(WEB_ADDRESS, '$1$2').replace(BARE_ADDRESS, '$1')
}

export function cutEmails(text: string, cut: string): string {
  return E_MAILS.reduce((clean, pattern) => clean.replace(pattern, cut), text)
}

function isNetworkAddress(groups: string): boolean {
  if (groups === '::1' || groups === '::') {
    return false
  }
  // 12:34:56 is a time and :12:34 a line and a column.
  return groups.split(':').length >= 5 || (groups.includes('::') && /\d/.test(groups))
}

export function cutNetworkAddresses(text: string, cut: string): string {
  return text
    .replace(COLON_GROUPS, (groups) => (isNetworkAddress(groups) ? cut : groups))
    .replace(HARDWARE, cut)
    .replace(IPV4_IN_A_HOST, cut)
    .replace(IPV4, (address, at: number, whole: string) =>
      address === '127.0.0.1' ||
      address.startsWith('0.') ||
      (!isIPv4(address) && address.split('.').some((part) => Number(part) > 255)) ||
      VERSION_BEFORE.test(whole.slice(Math.max(0, at - 12), at))
        ? address
        : cut
    )
}
