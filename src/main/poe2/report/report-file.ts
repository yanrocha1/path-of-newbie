import { localMinute } from './report-text'
import { REPORT_WORDS } from './report-words'

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

function asText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ENTITIES[character]!)
}

/** One page that opens anywhere: it runs nothing and fetches nothing, whatever the text says. */
export function reportFile(
  report: { text: string; images: readonly string[] },
  language: 'pt' | 'en'
): string {
  const words = REPORT_WORDS[language]
  const pictures = report.images
    .map((image) => `\n<h2>${words.image}</h2>\n<img alt="${words.image}" src="${asText(image)}">`)
    .join('')
  return `<!doctype html>
<html lang="${words.lang}">
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width">
<title>${words.title} · Path of Newbie</title>
<style>
body { max-width: 900px; margin: 32px auto; padding: 0 20px; background: #151312; color: #f8eadd; font: 16px/1.6 Arial, sans-serif; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; }
h2 { font-size: 18px; }
img { max-width: 100%; }
</style>
<pre>${asText(report.text)}</pre>${pictures}
</html>
`
}

export function reportFileName(now: Date, language: 'pt' | 'en'): string {
  const stamp = localMinute(now).replace(' ', '-').replace(':', '')
  return `${language === 'pt' ? 'relato' : 'report'}-path-of-newbie-${stamp}.html`
}
