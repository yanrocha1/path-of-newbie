// Names Windows refuses: one such file in the repository and nobody there can clone it.
const RESERVED = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\..*)?$/i
// oxlint-disable-next-line no-control-regex -- Windows refuses control characters too.
const REFUSED = /[\\:*?"<>|\u0000-\u001f]/

/** What is wrong with the paths, as git gives them; empty when Windows takes them all. */
export function namesWindowsRefuses(paths) {
  const problems = []
  const seen = new Map()
  for (const path of paths) {
    const parts = path.split('/')
    for (const [index, name] of parts.entries()) {
      const upTo = parts.slice(0, index + 1).join('/')
      const same = seen.get(upTo.toLowerCase())
      if (same === upTo) {
        continue
      }
      if (same !== undefined) {
        problems.push(`${upTo}: só muda em maiúscula de ${same}`)
        continue
      }
      seen.set(upTo.toLowerCase(), upTo)
      if (REFUSED.test(name)) {
        problems.push(`${upTo}: tem um sinal que o Windows não aceita`)
      } else if (/[. ]$/.test(name)) {
        problems.push(`${upTo}: termina em ponto ou espaço`)
      } else if (RESERVED.test(name)) {
        problems.push(`${upTo}: é um nome reservado do Windows`)
      }
    }
  }
  return problems
}
