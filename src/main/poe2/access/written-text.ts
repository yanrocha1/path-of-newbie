/** Text put in a plain file by the command itself: it is written, not run nor followed. */
const WRITTEN = [
  /(\b(?:cat|tee)\b[^\n|;&]*\.(?:md|txt|filter|csv|json|html)\b["']?\s*<<-?\s*(["']?)(\w+)\2[^\n]*\n)[^]*?\n\s*\3(?=\s|$)/gi,
  /(\b(?:cat|tee)\b[^\n|;&]*<<-?\s*(["']?)(\w+)\2\s*>+\s*\S[^\n|;&]*\.(?:md|txt|filter|csv|json|html)\b["']?[^\n]*\n)[^]*?\n\s*\3(?=\s|$)/gi
]
/** What runs a file whatever its name, or gives it a name that runs. */
const RUNS_A_FILE =
  /(?:^|[\s;&|({"'/])(?:(?:ba|z|da|k)?sh|source|eval|exec|chmod|python[\d.]*|py|node|perl|ruby|php|pwsh|powershell|cmd|iex|invoke-expression|start|xargs|awk|sed)(?:\.exe)?(?=$|[\s;&|)"'])|(?:^|[\n;&|({])[ \t]*\.[ \t]|\.(?:sh|bash|ps1|bat|cmd|py|js|pl|rb|vbs)\b/im
/** The command without the text it only writes. */
export const withoutWritten = (text: string): string =>
  WRITTEN.reduce((left, rule) => {
    const isRunLater = RUNS_A_FILE.test(left.replace(rule, (_all, head: string) => head))
    return isRunLater
      ? left
      : left.replace(rule, (all, head: string, quote: string) =>
          // Without quotes a shell still runs what is inside `$( )`.
          quote || !/\$\(|`/.test(all.slice(head.length)) ? head : all
        )
  }, text)
