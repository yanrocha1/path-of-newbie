import { latestReleaseUrl } from './data/config.js'
import { features } from './data/features.js'
import { startMotion } from './motion.js'
import { renderFeatures } from './render-features.js'

const language = document.documentElement.lang === 'pt-BR' ? 'pt' : 'en'

// data/features.js is the source. The copy in the HTML is for people without JavaScript.
const list = document.querySelector('#feature-list')
const fresh = document.createElement('template')
fresh.innerHTML = renderFeatures(features, language)
if (!fresh.content.firstElementChild.isEqualNode(list)) {
  list.replaceWith(fresh.content)
}

// Changing the language keeps the choice and the place on the page.
for (const link of document.querySelectorAll('.languages a')) {
  link.addEventListener('click', () => {
    try {
      localStorage.setItem('pon-language', link.lang === 'pt-BR' ? 'pt' : 'en')
    } catch {
      // Storage can be blocked. The address still says which language it is.
    }
    const passed = [...document.querySelectorAll('main [id]')].filter(
      (place) => place.getBoundingClientRect().top < innerHeight * 0.4
    )
    link.hash = passed.at(-1)?.id ?? ''
  })
}

// On a phone the choices slide sideways. With the arrow keys, the marked one comes into view.
for (const choice of document.querySelectorAll('.choice')) {
  const show = ({ target }) =>
    choice
      .querySelector(`label[for="${target.id}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center' })
  choice.addEventListener('change', show)
  choice.addEventListener('focusin', show)
}

async function newestVersion() {
  try {
    const kept = sessionStorage.getItem('pon-version')
    if (kept) {
      return kept
    }
  } catch {
    // Without storage, ask again.
  }
  const answer = await fetch(latestReleaseUrl)
  if (!answer.ok) {
    return ''
  }
  const version = String((await answer.json()).tag_name ?? '').replace(/^v/, '')
  if (!/^\d+(\.\d+)+/.test(version)) {
    return ''
  }
  try {
    sessionStorage.setItem('pon-version', version)
  } catch {
    // It still shows on this visit.
  }
  return version
}

async function showVersion() {
  const version = await newestVersion().catch(() => '')
  if (version) {
    document.querySelector('[data-version-number]').textContent = version
    document.querySelector('[data-version]').hidden = false
  }
}

startMotion()
showVersion()
