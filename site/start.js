// Runs before the first paint, so nothing jumps: the language, the kind of device and the motion.
;(function () {
  var root = document.documentElement
  var agent = navigator.userAgent
  var asked = new URLSearchParams(location.search).get('lang')
  var saved = null
  try {
    saved = localStorage.getItem('pon-language')
  } catch {
    // Storage can be blocked. The browser's language is enough.
  }
  var inPortuguese = root.lang === 'pt-BR'
  // pt.html is a choice in itself. index.html follows the address, then the last choice, then the browser.
  var wanted = asked || (inPortuguese ? 'pt' : saved || navigator.language || 'en')
  if (/^pt/i.test(wanted) !== inPortuguese) {
    location.replace((inPortuguese ? 'index.html?lang=en' : 'pt.html') + location.hash)
  }

  root.classList.add('js')
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('moving')
  }
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(agent)) {
    root.classList.add('on-phone')
  } else if (/Macintosh/i.test(agent)) {
    root.classList.add(navigator.maxTouchPoints > 1 ? 'on-phone' : 'on-mac')
  }
})()
