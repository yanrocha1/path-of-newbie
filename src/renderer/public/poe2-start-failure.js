// poe2: shown while the window is empty because the app never drew, or was taken down. It stays a
// plain script with its own texts and styles: whatever broke the app must not break this too.
;(function () {
  const ERROR_GRACE_MS = 1500
  const SILENCE_LIMIT_MS = 20000
  const SCREEN_ID = 'poe2-start-failure'
  const PREFERENCES_KEY = 'poe2.preferences.v1'
  const AIS = ['opencode', 'chatgpt', 'claude']
  const TEXTS = {
    pt: {
      lang: 'pt-BR',
      title: 'O app não conseguiu abrir',
      body: 'Algo deu errado antes de a tela aparecer. Nada do que você guardou foi apagado.',
      retry: 'Tentar de novo',
      hint: 'Se acontecer outra vez, feche o app e abra de novo.'
    },
    en: {
      lang: 'en',
      title: 'The app could not open',
      body: 'Something went wrong before the screen appeared. Nothing you saved was deleted.',
      retry: 'Try again',
      hint: 'If it happens again, close the app and open it again.'
    }
  }
  // The packaged app opens from a file, so the drawing and the styles are found beside this script.
  const scriptUrl = document.currentScript.src
  let graceTimer = null
  let reporting = false

  function isEmpty() {
    const root = document.getElementById('root')
    return !root || root.childElementCount === 0
  }

  function preferences() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY)) || {}
      return {
        language: saved.language === 'en' ? 'en' : 'pt',
        ai: AIS.includes(saved.ai) ? saved.ai : AIS[0]
      }
    } catch {
      return { language: 'pt', ai: AIS[0] }
    }
  }

  function element(tag, text) {
    const created = document.createElement(tag)
    created.textContent = text
    return created
  }

  function leave() {
    document.getElementById(SCREEN_ID)?.remove()
    reporting = false
  }

  /** The same report as inside the app, when the part of the program that writes it is there. */
  function reportButton(screen, { language, ai }) {
    const report = window.poe2StartReport
    if (!report || !window.api?.poe2Report) {
      return []
    }
    const button = element('button', report.title(language))
    button.type = 'button'
    button.className = 'quiet'
    button.addEventListener('click', () => {
      const before = [...screen.children]
      const [styles] = before
      const host = document.createElement('div')
      host.className = 'report'
      reporting = true
      screen.replaceChildren(styles, host)
      report.open(host, {
        language,
        ai,
        onClose: () => {
          reporting = false
          if (isEmpty()) {
            screen.replaceChildren(...before)
          } else {
            leave()
          }
        }
      })
    })
    return [button]
  }

  function show() {
    if (!isEmpty() || document.getElementById(SCREEN_ID)) {
      return
    }
    const chosen = preferences()
    const texts = TEXTS[chosen.language]
    const screen = document.createElement('div')
    screen.id = SCREEN_ID
    screen.lang = texts.lang
    screen.setAttribute('role', 'alert')

    const styles = document.createElement('link')
    styles.rel = 'stylesheet'
    styles.href = new URL('poe2-start-failure.css', scriptUrl).href

    const drawing = document.createElement('img')
    drawing.src = new URL('poe2-start-failure.svg', scriptUrl).href
    drawing.alt = ''
    drawing.width = 96
    drawing.height = 96

    const retry = element('button', texts.retry)
    retry.type = 'button'
    retry.addEventListener('click', () => location.reload())

    screen.append(
      styles,
      drawing,
      element('h1', texts.title),
      element('p', texts.body),
      retry,
      ...reportButton(screen, chosen),
      element('small', texts.hint)
    )
    document.body.append(screen)
  }

  function showSoon() {
    if (graceTimer === null && isEmpty()) {
      graceTimer = setTimeout(() => {
        graceTimer = null
        show()
      }, ERROR_GRACE_MS)
    }
  }

  // Capture: a script that fails to load reports on its own tag and does not bubble.
  window.addEventListener('error', showSoon, true)
  window.addEventListener('unhandledrejection', showSoon)
  // From AppRootBoundary.tsx: the app gave up drawing, so waiting would change nothing.
  window.addEventListener('poe2:app-root-failed', show)
  setTimeout(show, SILENCE_LIMIT_MS)

  new MutationObserver(() => {
    if (isEmpty()) {
      showSoon()
    } else if (!reporting) {
      // What the person is writing outlives an app that opens late.
      leave()
    }
  }).observe(document.getElementById('root'), { childList: true })
})()
