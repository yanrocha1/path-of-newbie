// Turns the entries of data/features.js and data/requests.js into the HTML of the page.
// The page uses it in the browser, and tools/sync-pages.mjs uses it for people without JavaScript.

import { icons } from './data/icons.js'

// The loot around the game: place, size, and how far each piece flies from.
const loot = [
  ['orb-gold', '-3%', '-7%', '19%', '30cqw', '22cqw'],
  ['wand', '-9%', '52%', '24%', '30cqw', '-10cqw'],
  ['gem', '-5%', '33%', '10%', '26cqw', '4cqw'],
  ['orb-iron', '7%', '84%', '12%', '24cqw', '-22cqw'],
  ['waystone', '85%', '-8%', '18%', '-30cqw', '24cqw'],
  ['ring', '96%', '36%', '10%', '-26cqw', '2cqw'],
  ['flask', '87%', '66%', '20%', '-30cqw', '-16cqw']
]

const painting = (name) =>
  `<div class="painting" aria-hidden="true"><div class="canvas"><picture><source media="(max-width: 699px)" type="image/avif" srcset="images/art/${name}-small.avif"><source media="(max-width: 699px)" srcset="images/art/${name}-small.webp"><source type="image/avif" srcset="images/art/${name}.avif"><img src="images/art/${name}.webp" width="1672" height="941" loading="lazy" decoding="async" alt=""></picture></div></div>`

// The painted scene of each layout that has one.
const scenes = {
  loot: `<div class="loot" aria-hidden="true">${loot
    .map(
      ([name, left, top, size, x, y]) =>
        `<picture style="--left:${left};--top:${top};--size:${size};--x:${x};--y:${y}"><source type="image/avif" srcset="images/art/loot-${name}.avif"><img src="images/art/loot-${name}.webp" width="480" height="480" loading="lazy" decoding="async" alt=""></picture>`
    )
    .join('')}</div>`,
  tree: painting('constellation'),
  map: painting('cartography')
}

const safe = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

// *These words* of a headline get the ember italic.
const accented = (text) => safe(text).replace(/\*([^*]+)\*/g, '<i>$1</i>')

const layoutOf = ({ layout, image }) => layout ?? (image ? 'half' : 'small')

const points = (list) => list.map((point) => point.join(' ')).join(', ')

// The pictures of the app exist once in each language, with the same name.
const photo = ({ src, width, height, phone, alt }, language) => {
  const folder = `images/app/${language}`
  const small = phone
    ? `<source media="(max-width: 699px)" srcset="${folder}/${phone.src}" width="${phone.width}" height="${phone.height}">`
    : ''
  return `${small}<img src="${folder}/${src}" width="${width}" height="${height}" loading="lazy" decoding="async" alt="${safe(alt[language])}">`
}

function picture(image, language) {
  const { glow, phoneGlow } = image
  const lights = glow ? ` data-glow="${points(glow)}"` : ''
  const phoneLights = phoneGlow ? ` data-phone-glow="${points(phoneGlow)}"` : ''
  return `<div class="shot"><picture class="detail"${lights}${phoneLights}>${photo(image, language)}</picture></div>`
}

// A choice works without JavaScript: the radio buttons come first, and style.css shows what goes with the marked one.
const radios = (group, entries) =>
  entries
    .map(
      ({ id }, index) =>
        `<input class="unseen" type="radio" name="${group}" id="${group}-${id}"${index ? '' : ' checked'}>`
    )
    .join('')

// The game with the three sizes of the item search over it.
function copySizes({ sizes, sizesLabel, facts, note, link }, language) {
  const names = sizes
    .map(({ id, name }) => `<label for="size-${id}">${safe(name[language])}</label>`)
    .join('')
  const texts = sizes.map(({ text }) => `<p>${safe(text[language])}</p>`).join('')
  const over = sizes
    .map(({ id, image }) => `<picture class="over ${id}">${photo(image, language)}</picture>`)
    .join('')
  const more = facts
    .map(
      (fact) => `<li>${safe(fact[language]).replace(/\*([^*]+)\*/g, '<strong>$1</strong>')}</li>`
    )
    .join('')
  return `<div class="choice sizes" role="radiogroup" aria-label="${safe(sizesLabel[language])}">${radios('size', sizes)}<div class="picks"><span class="keys" aria-hidden="true"><kbd>Ctrl</kbd><kbd>C</kbd></span>${names}</div><div class="size-texts">${texts}</div><div class="stage">${scenes.loot}<div class="shot"><div class="game"><img src="images/app/${language}/game.webp" width="1800" height="1125" loading="lazy" decoding="async" alt="">${over}</div></div></div></div><ul class="facts">${more}</ul><p class="more">${safe(note[language])} <a href="${link.href}">${safe(link.text[language])}</a></p>`
}

function article(feature, language) {
  const { id, icon, title, headline, text, image } = feature
  const layout = layoutOf(feature)
  const name = `<svg class="icon line" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[icon] ?? icons.target}"/></svg>${safe(title[language])}`
  const heading = headline
    ? `<h3><span class="label">${name}</span> ${accented(headline[language])}</h3>`
    : `<h3><span class="label">${name}</span></h3>`
  const words = `<div class="words">${heading}<p>${safe(text[language])}</p></div>`
  const body =
    layout === 'loot'
      ? `${words}${copySizes(feature, language)}`
      : `${scenes[layout] ?? ''}${words}${image ? picture(image, language) : ''}`
  return `<article class="feature ${layout}" id="${id}">${body}</article>`
}

// What changed, large, between the answer and the picture of the app.
const changes = (numbers, language) =>
  numbers
    ? `<dl class="changes">${numbers
        .map(
          ({ name, before, after, change }) =>
            `<div><dt>${safe(name[language])}</dt><dd><s>${before[language]}</s> <span aria-hidden="true">→</span> <b>${after[language]}</b> <i class="${change.en.startsWith('+') ? 'gain' : 'loss'}">${change[language]}</i></dd></div>`
        )
        .join('')}</dl>`
    : ''

// What to ask the AI: the requests on one side, the conversation and the screen of the app on the other.
export function renderRequests(requests, language) {
  const label = { en: 'Pick a request', pt: 'Escolha um pedido' }[language]
  const list = requests
    .map(({ id, ask }) => `<label for="ask-${id}">${safe(ask[language])}</label>`)
    .join('')
  const answers = requests
    .map(
      ({ ask, reply, numbers, image }) =>
        `<div class="answer"><p class="said you">${safe(ask[language])}</p><p class="said">${safe(reply[language])}</p>${changes(numbers, language)}<div class="shot"><picture>${photo(image, language)}</picture></div></div>`
    )
    .join('\n')
  return `<div class="choice asks" role="radiogroup" aria-label="${label}">${radios('ask', requests)}<div class="picks">${list}</div>
<div class="answers">${answers}</div></div>`
}

// Neighbours of the same small kind share a row.
const rows = { half: 'pair', small: 'trio' }

export function renderFeatures(features, language) {
  const parts = []
  let open = ''
  for (const feature of features) {
    const row = rows[layoutOf(feature)] ?? ''
    if (row !== open) {
      if (open) {
        parts.push('</div>')
      }
      if (row) {
        parts.push(`<div class="${row}">`)
      }
      open = row
    }
    parts.push(article(feature, language))
  }
  if (open) {
    parts.push('</div>')
  }
  return `<div class="feature-list" id="feature-list">${parts.join('\n')}</div>`
}
