import { renderToStaticMarkup } from 'react-dom/server.browser'
import { readDocument, sayWords, type PageDocument } from '../../../../../shared/poe2/documents'
import { textsIn } from '../../i18n/texts'
import type { Poe2Language } from '../../preferences/preferences-store'
import sheet from '../../styles/poe2-document.css?raw'
import theme from '../../styles/poe2-theme.css?raw'
import themeToday from '../../styles/poe2-theme-today.css?raw'
import type { KnownName } from '../page/known-names'
import type { PageContext } from '../page/page-context'
import { DocumentFile, TAB_RULES } from './DocumentFile'

/** Everything the file carries besides the words, as `data:` addresses. */
export type FileParts = {
  readonly fonts: { readonly inter: string; readonly lora: string; readonly loraItalic: string }
  readonly art: string | null
}
export type FileChoices = {
  readonly language: Poe2Language
  readonly spoilers: boolean
  readonly known: (written: string) => KnownName | null
}

/** Nothing runs and nothing is asked of the internet, whatever the words say. */
const POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'"

/** The colours and distances of the app, taken from its own sheet so that they cannot drift. */
export function themeRules(): string {
  return [
    [theme, '--poe2-background:'],
    [themeToday, '--poe2-title-size:']
  ]
    .map(([sheet = '', first = '']) => {
      const start = sheet.indexOf(first)
      return sheet.slice(start, sheet.indexOf('}', start)).trim()
    })
    .join('\n')
}

const face = (family: string, url: string, style: string, weight: string): string =>
  `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};src:url("${url}") format('truetype')}`

const ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }

function rulesOf({ fonts }: FileParts): string {
  return `${face('Poe2 Inter', fonts.inter, 'normal', '100 900')}
${face('Poe2 Lora', fonts.lora, 'normal', '400 700')}
${face('Poe2 Lora', fonts.loraItalic, 'italic', '400 700')}
:root{${themeRules()}
color-scheme:dark;scrollbar-color:var(--poe2-frame) transparent}
*{box-sizing:border-box}
body{margin:0;background:var(--poe2-background);color:var(--poe2-text);font:16px var(--poe2-font);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
b{font-weight:550}
${sheet}
.doc{max-width:1240px;margin:auto}
.doc-name{text-decoration:none}
.doc fieldset{min-width:0;margin:0;padding:0;border:0}
.doc :is(legend,input){position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}
.doc-panel{display:none}
.doc-made{margin-top:32px;color:var(--poe2-quiet);font-size:14px}
.doc .doc-made{margin-top:32px}
.doc-beside{max-height:none!important;overflow:visible!important}
${TAB_RULES}
/* Where the page ends before the window does, the painting fades there too. */
@media(min-width:1260px){.doc-opening>.class-art{mask-image:linear-gradient(0deg,transparent 12%,#000 52%),linear-gradient(90deg,transparent 40%,#000 70%,#000 86%,transparent)}}
@media(max-width:600px){:root{--poe2-gutter:20px}}
@media print{.doc-panel{display:block!important}.doc-tabs{display:none}}`
}

export function documentFile(
  page: PageDocument,
  choices: FileChoices,
  parts: FileParts,
  madeAt: string
): string {
  const { language, spoilers, known } = choices
  const { t, day } = textsIn(language)
  const context: PageContext = { t, spoilers, known, isFile: true }
  const title = sayWords(page.title, spoilers ? null : t('docSpoiler')) || t('docUntitled')
  const body = renderToStaticMarkup(
    <DocumentFile
      page={page}
      context={context}
      fallback={t('docUntitled')}
      madeOn={t('docMadeBy', { day: day(madeAt) })}
      art={parts.art}
    />
  )
  return `<!doctype html>
<html lang="${language === 'pt' ? 'pt-BR' : 'en'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${title.replace(/[&<>]/g, (sign) => ESCAPES[sign]!)}</title>
<style>
${rulesOf(parts)}
</style>
</head>
<body>${body}</body>
</html>
`
}

/** Good on Windows and on a Mac, whatever the title has in it. */
export function documentFileName(page: PageDocument): string {
  const name = sayWords(page.title, '')
    .replace(/[^\p{L}\p{N} _-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim()
  return `${/^(?:con|prn|aux|nul|com\d|lpt\d)?$/i.test(name) ? 'Path of Newbie' : name}.html`
}

export function fileOfText(
  text: string,
  choices: FileChoices,
  parts: FileParts,
  madeAt: string
): { readonly name: string; readonly html: string } | null {
  const { page } = readDocument(text)
  return page && { name: documentFileName(page), html: documentFile(page, choices, parts, madeAt) }
}
