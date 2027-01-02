// What moves, besides the scroll effects of style.css. Nothing here is needed to read the page:
// without JavaScript, with "reduce motion" on or with the pause button pressed, every picture is still.
const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const phone = matchMedia('(max-width: 699px)')
const played = new Set()

function add(parent, className, style = {}) {
  const element = document.createElement('i')
  element.className = className
  element.setAttribute('aria-hidden', 'true')
  for (const [name, value] of Object.entries(style)) {
    element.style.setProperty(name, value)
  }
  parent.append(element)
  return element
}

// The sparks of the opening: they start over the rocks and part to both sides.
function lightSky(sky) {
  const many = innerWidth < 700 ? 22 : 48
  for (let index = 0; index < many; index++) {
    const left = Math.random() * 100
    const size = 0.35 + Math.random()
    add(sky, 'spark', {
      left: `${left}%`,
      top: `${48 + Math.random() * 34}%`,
      '--size': size,
      '--drift': `${(left < 50 ? 1 : -1) * size * 10}vw`,
      '--time': `${3.2 + Math.random() * 4.6}s`,
      '--wait': `${-Math.random() * 7}s`
    })
  }
}

// The sparks of the campfire, in percentages of the painting.
function lightCamp(world) {
  for (let index = 0; index < 9; index++) {
    add(world, 'spark near-fire', {
      left: `${69.2 + ((index * 7) % 4)}%`,
      top: '70%',
      '--size': 0.5 + (index % 3) * 0.2,
      '--drift': `${-3 + ((index * 5) % 7)}vw`,
      '--time': `${5 + ((index * 3) % 4)}s`,
      '--wait': `${-index * 0.9}s`
    })
  }
}

// Lights that run along the routes of the Tree and Atlas paintings, in pixels of 1672 x 941.
const trails = {
  tree: '1568 422, 1458 422, 1391 313, 1339 268, 1400 232, 1421 108',
  atlas: '280 535, 336 522, 564 483, 660 481, 819 405, 964 334, 1075 238, 1182 211'
}
function lightTrails() {
  for (const [id, trail] of Object.entries(trails)) {
    const canvas = document.querySelector(`#${id} .canvas`)
    if (!canvas) {
      continue
    }
    for (const [index, point] of trail.split(', ').entries()) {
      const [x, y] = point.split(' ')
      add(canvas, 'flare', {
        left: `${x / 16.72}%`,
        top: `${y / 9.41}%`,
        '--wait': `${index * 0.36}s`
      })
    }
  }
}

// The road of the campaign draws itself up to the next step.
function drawRoad(detail) {
  const cover = add(detail, 'cover')
  cover.addEventListener('animationend', () => cover.remove(), { once: true })
}

// A ring shows twice where the app points, from `glow` in data/features.js.
function ring(detail) {
  const places = (phone.matches && detail.dataset.phoneGlow) || detail.dataset.glow
  const hasPhoneCrop = detail.querySelector('source')
  if (!places || (phone.matches && hasPhoneCrop && !detail.dataset.phoneGlow)) {
    return
  }
  for (const [index, place] of places.split(', ').entries()) {
    const [x, y] = place.split(' ')
    const light = add(detail, 'ring', {
      left: `${x}%`,
      top: `${y}%`,
      '--wait': `${index * 0.5}s`
    })
    light.addEventListener('animationend', () => light.remove(), { once: true })
  }
}

const scenes = { leveling: drawRoad }

// Everything that repeats rests while it is off the screen.
const resting = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    target.classList.toggle('away', !isIntersecting)
  }
})

// Each picture of the app plays its small scene once, when most of it is on the screen.
const watcher = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) {
        continue
      }
      watcher.unobserve(target)
      const { id } = target.closest('.feature')
      const play = async () => {
        await target
          .querySelector('img')
          .decode()
          .catch(() => {})
        if (root.classList.contains('moving') && !played.has(id)) {
          played.add(id)
          scenes[id]?.(target)
          ring(target)
        }
      }
      play()
    }
  },
  { threshold: 0.55 }
)

// Ctrl+C and the requests to the AI play when they come on the screen, and again at each choice.
const choices = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting) {
        choices.unobserve(target)
        target.closest('.choice').classList.replace('waiting', 'playing')
      }
    }
  },
  { rootMargin: '0% 0% -30%' }
)
function playChoices() {
  for (const choice of document.querySelectorAll('.choice')) {
    if (!choice.dataset.played) {
      choice.dataset.played = 'yes'
      choice.classList.add('waiting')
      choices.observe(choice.querySelector('.stage, .answers'))
      choice.addEventListener('change', () => choice.classList.remove('waiting', 'playing'))
    }
  }
}

// The archer of the road and the paintings it needs come in when the road is one screen away.
let stopWalk
let walks = 0
const near = new IntersectionObserver(
  async ([{ isIntersecting, target }]) => {
    if (!isIntersecting) {
      return
    }
    near.disconnect()
    const turn = ++walks
    try {
      const { startWalk } = await import('./walk.js')
      const stop = await startWalk(target)
      if (turn === walks) {
        stopWalk = stop
      } else {
        stop()
      }
    } catch {
      // Without the parts the still painting stays.
    }
  },
  { rootMargin: '100% 0%' }
)

function move() {
  root.classList.add('moving')
  lightSky(document.querySelector('.embers'))
  lightCamp(document.querySelector('.camp .world'))
  lightTrails()
  for (const place of document.querySelectorAll('.hero, .painting, .loot, .scene, .camp')) {
    resting.observe(place)
  }
  near.observe(document.querySelector('.follow'))
  playChoices()
  for (const detail of document.querySelectorAll('.detail')) {
    if (!played.has(detail.closest('.feature').id)) {
      watcher.observe(detail)
    }
  }
}

function rest() {
  root.classList.remove('moving')
  resting.disconnect()
  watcher.disconnect()
  near.disconnect()
  choices.disconnect()
  for (const choice of document.querySelectorAll('.choice')) {
    choice.classList.remove('waiting', 'playing')
  }
  walks++
  stopWalk?.()
  stopWalk = undefined
  for (const light of document.querySelectorAll('.spark, .flare, .ring, .cover')) {
    light.remove()
  }
}

export function startMotion() {
  const button = document.querySelector('.pause')
  const choose = () => {
    const paused = button.getAttribute('aria-pressed') === 'true'
    button.hidden = calm.matches
    rest()
    if (!calm.matches && !paused) {
      move()
    }
  }
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'))
    choose()
  })
  calm.addEventListener('change', choose)
  choose()
}
