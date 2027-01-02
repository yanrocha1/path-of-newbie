// Writes what the page needs without JavaScript:
//   data/features.js, data/requests.js and the X link into index.html, and the whole Portuguese page, pt.html.
//   node site/tools/sync-pages.mjs          writes
//   node site/tools/sync-pages.mjs --check  only says whether both are up to date
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { xUrl } from '../data/config.js'
import { features } from '../data/features.js'
import { portuguese } from '../data/portuguese.js'
import { requests } from '../data/requests.js'
import { renderFeatures, renderRequests } from '../render-features.js'

const read = (name) => {
  const file = new URL(`../${name}`, import.meta.url)
  return existsSync(file) ? readFileSync(file, 'utf8') : ''
}

// What goes between each pair of marks of index.html.
const parts = {
  features: (language) => renderFeatures(features, language),
  requests: (language) => renderRequests(requests, language)
}

function withParts(html, language) {
  for (const [name, render] of Object.entries(parts)) {
    const place = new RegExp(`(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(<!-- ${name}:end -->)`)
    if (!place.test(html)) {
      throw new Error(`index.html lost the ${name}:start and ${name}:end marks.`)
    }
    html = html.replace(
      place,
      (_, start, end) =>
        `${start}\n        <!-- prettier-ignore -->\n        ${render(language)}\n        ${end}`
    )
  }
  return html
}

// The X link stays out of sight while data/config.js has no address for it.
function withSocial(html) {
  const place = /<li data-x(?: hidden)?>(\s*)<a(?: href="[^"]*")?/
  if (!place.test(html)) {
    throw new Error('index.html lost the data-x link.')
  }
  return html.replace(
    place,
    (_, space) =>
      `<li data-x${xUrl ? '' : ' hidden'}>${space}<a${xUrl ? ` href="${quoted(xUrl)}"` : ''}`
  )
}

function word(name) {
  if (!(name in portuguese)) {
    throw new Error(`data/portuguese.js has no "${name}".`)
  }
  return portuguese[name]
}
const quoted = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')

function inPortuguese(english) {
  const content = (name, attribute) => [
    new RegExp(`(<meta\\s+${attribute}\\s+content=")[^"]*`),
    quoted(word(name))
  ]
  let html = english
  for (const [pattern, text] of [
    content('description', 'name="description"'),
    content('shareTitle', 'property="og:title"'),
    content('shareText', 'property="og:description"'),
    content('shareAlt', 'property="og:image:alt"')
  ]) {
    if (!pattern.test(html)) {
      throw new Error(`index.html lost ${pattern}.`)
    }
    html = html.replace(pattern, (_, before) => before + text)
  }
  // Each language says its own address to search engines and to social sites.
  for (const address of [
    /(<link rel="canonical" href="[^"]*)/,
    /(<meta property="og:url" content="[^"]*)/
  ]) {
    if (!address.test(html)) {
      throw new Error(`index.html lost ${address}.`)
    }
    html = html.replace(address, '$1pt')
  }
  // The picture of a shared link has the words in it, so there is one in each language.
  if (!html.includes('/images/share.jpg"')) {
    throw new Error('index.html lost the picture of a shared link.')
  }
  html = html
    .replace('/images/share.jpg"', '/images/share-pt.jpg"')
    .replace(
      '<!doctype html>',
      '<!doctype html>\n<!-- Written by tools/sync-pages.mjs. Change index.html and data/portuguese.js instead. -->'
    )
    .replace('<html lang="en">', '<html lang="pt-BR">')
    .replace(/<title>[^<]*/, () => `<title>${word('title')}`)
    .replace(
      /(<([a-z0-9]+)\b[^>]*\bdata-t="(\w+)"[^>]*>)[\s\S]*?(<\/\2\s*>)/g,
      (_, open, _tag, name, close) => open + word(name) + close
    )
    .replace(/<[^>]*\bdata-t-(alt|label)="(\w+)"[^>]*>/g, (tag, kind, name) =>
      tag.replace(kind === 'alt' ? /\balt="[^"]*"/ : /\baria-label="[^"]*"/, (old) =>
        old.replace(/"[^"]*"/, () => `"${quoted(word(name))}"`)
      )
    )
    .replace(' aria-current="true"', '')
    .replace('<a href="pt.html" lang="pt-BR"', '<a href="pt.html" lang="pt-BR" aria-current="true"')
  return withParts(html, 'pt')
}

const english = withSocial(withParts(read('index.html'), 'en'))
const pages = { 'index.html': english, 'pt.html': inPortuguese(english) }

// The formatter may break lines elsewhere. Only the content counts.
const content = (html) => html.replace(/\s+/g, '')

for (const [name, next] of Object.entries(pages)) {
  if (content(next) === content(read(name))) {
    console.log(`${name} is up to date.`)
  } else if (process.argv.includes('--check')) {
    console.error(`${name} is behind. Run: node site/tools/sync-pages.mjs`)
    process.exitCode = 1
  } else {
    writeFileSync(new URL(`../${name}`, import.meta.url), next)
    console.log(`${name} updated.`)
  }
}
