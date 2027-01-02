import { renderToStaticMarkup } from 'react-dom/server.browser'
import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import { readDocument, sayWords, type PageDocument } from '../../../../../shared/poe2/documents'
import { textsIn } from '../../i18n/texts'
import type { Poe2Language } from '../../preferences/preferences-store'
import sheet from '../../styles/poe2-document.css?raw'
import theme from '../../styles/poe2-theme.css?raw'
import themeToday from '../../styles/poe2-theme-today.css?raw'
import type { KnownName } from '../page/known-names'
import type { PageContext, SharedPicture } from '../page/page-context'
import type { PaintingId } from '../page/paintings'
import { DocumentFile, MENU_RULES } from './DocumentFile'

export { MENU_RULES }

/** Everything the file carries besides the words, as `data:` addresses. */
export type FileParts = {
  readonly fonts: { readonly inter: string; readonly lora: string; readonly loraItalic: string }
  readonly paintings: Partial<Record<PaintingId, string>>
  /** The game's, each by its name. */
  readonly pictures: Partial<Record<PictureKey, string>>
  /** How large each of them is, by its address, for one in several places to be there once. */
  readonly sizes?: ReadonlyMap<string, readonly [width: number, height: number]>
  /** The person's own, kept with the page. */
  readonly own: Readonly<Record<string, string>>
}
export type FileChoices = {
  readonly language: Poe2Language
  readonly spoilers: boolean
  readonly known: (written: string) => KnownName | null
  /** Who the page is about, when the AI chose no painting. */
  readonly art: PaintingId | null
}
/** What a page has a place for, found by drawing it once. */
export type FileWants = {
  readonly paintings: ReadonlySet<PaintingId>
  readonly pictures: readonly (readonly PictureKey[])[]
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

/** Each painting once, however many times the page shows it. */
const paintingRules = (paintings: FileParts['paintings']): string =>
  Object.entries(paintings)
    .map(([id, url]) => `--painting-${id}:url("${url}");`)
    .join('\n')

const photoRules = (shared: ReadonlyMap<string, SharedPicture>): string =>
  [...shared].map(([address, { n }]) => `--photo-${n}:url("${address}");`).join('\n')

function rulesOf(
  { fonts, paintings }: FileParts,
  shared: ReadonlyMap<string, SharedPicture>
): string {
  return `${face('Poe2 Inter', fonts.inter, 'normal', '100 900')}
${face('Poe2 Lora', fonts.lora, 'normal', '400 700')}
${face('Poe2 Lora', fonts.loraItalic, 'italic', '400 700')}
:root{${themeRules()}
${paintingRules(paintings)}
${photoRules(shared)}
scroll-behavior:smooth;color-scheme:dark;scrollbar-color:var(--poe2-frame) transparent}
*{box-sizing:border-box}
body{margin:0;background:var(--poe2-background);color:var(--poe2-text);font:16px var(--poe2-font);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
b{font-weight:550}
${sheet}
.doc-name{text-decoration:none}
.doc .doc-made{padding:var(--poe2-space-4) var(--doc-edge) var(--poe2-space-5);color:var(--poe2-quiet);font-size:14px}
.doc-beside{max-height:none!important;overflow:visible!important}
${MENU_RULES}
@media(prefers-reduced-motion:reduce){:root{scroll-behavior:auto}}
@media(max-width:600px){:root{--poe2-gutter:20px}}
@media print{.doc-menu{display:none}}`
}

function bodyOf(
  page: PageDocument,
  choices: FileChoices,
  madeAt: string,
  from: Pick<PageContext, 'painting' | 'own' | 'file'>
): string {
  const { language, spoilers, known, art } = choices
  const { t, day } = textsIn(language)
  return renderToStaticMarkup(
    <DocumentFile
      page={page}
      context={{ t, spoilers, known, ...from }}
      fallback={t('docUntitled')}
      madeOn={t('docMadeBy', { day: day(madeAt) })}
      art={art}
    />
  )
}

export function wantsOf(page: PageDocument, choices: FileChoices): FileWants {
  const paintings = new Set<PaintingId>()
  const pictures: (readonly PictureKey[])[] = []
  bodyOf(page, choices, new Date(0).toISOString(), {
    painting: (id) => {
      paintings.add(id)
      return 'none'
    },
    own: () => null,
    file: {
      picture: (keys) => {
        pictures.push(keys)
        return null
      },
      shared: () => null
    }
  })
  return { paintings, pictures }
}

export function documentFile(
  page: PageDocument,
  choices: FileChoices,
  parts: FileParts,
  madeAt: string
): string {
  const { language, spoilers } = choices
  const { t } = textsIn(language)
  const title = sayWords(page.title, spoilers ? null : t('docSpoiler')) || t('docUntitled')
  const times = new Map<string, number>()
  const shared = new Map<string, SharedPicture>()
  const draw = (sharedOf: (address: string) => SharedPicture | null): string =>
    bodyOf(page, choices, madeAt, {
      painting: (id) => (parts.paintings[id] ? `var(--painting-${id})` : null),
      own: (name) => (Object.hasOwn(parts.own, name) ? parts.own[name]! : null),
      file: {
        picture: (keys) => keys.map((key) => parts.pictures[key]).find(Boolean) ?? null,
        shared: sharedOf
      }
    })
  // Drawn once to count, and again with each repeated one kept in a single place.
  draw((address) => {
    times.set(address, (times.get(address) ?? 0) + 1)
    return null
  })
  for (const [address, count] of times) {
    const size = count > 1 ? parts.sizes?.get(address) : undefined
    if (size) {
      shared.set(address, { n: shared.size + 1, width: size[0], height: size[1] })
    }
  }
  const body = draw((address) => shared.get(address) ?? null)
  return `<!doctype html>
<html lang="${language === 'pt' ? 'pt-BR' : 'en'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${title.replace(/[&<>]/g, (sign) => ESCAPES[sign]!)}</title>
<style>
${rulesOf(parts, shared)}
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
