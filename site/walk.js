// The archer of the road, who follows the scroll. Loaded only when the road is near.
// walk-pace.js decides the steps, walk-gait.js bends the legs, walk-rig.js and walk-cape.js move the
// body and the cloth, and walk-stage.js draws. Lengths are pixels of the 1254 px painting.
import { STRIDE, clamp, mix } from './walk-gait.js'
import { makePace } from './walk-pace.js'
import { makeArcher } from './walk-rig.js'
import { openStage } from './walk-stage.js'

// The road of the painting is as wide as this, so that the archer and the stones share one scale.
const ROAD = 7369
const HIGH = (ROAD * 744) / 1736
const GROUND = HIGH * 0.644
const LENGTH = 2 * STRIDE
const START = 0.3 * ROAD
// What the canvas shows around the archer.
const SEEN = { left: -1060, top: -1300, wide: 2120, high: 1500 }
const TICK = 1 / 120
// The still painting of the archer: its width and the place of the hips on it.
const STILL = { wide: 1179, hip: 759 }

const wave = Math.sin
// Where the archer was when the page was paused.
let left

function style(url) {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = url
    link.onload = resolve
    link.onerror = reject
    document.head.append(link)
  })
}
let styled

function picture(source) {
  const image = new Image()
  image.src = source
  return image.decode().then(() => image)
}

export async function startWalk(follow) {
  const scene = follow.querySelector('.scene')
  const world = follow.querySelector('.world')
  const still = follow.querySelector('.walker')
  const far = follow.querySelector('.far img')
  const fires = [...follow.querySelectorAll('.fire')].map((fire) => ({
    fire,
    at: (Number.parseFloat(fire.style.getPropertyValue('--at')) / 100) * ROAD,
    heat: 0
  }))
  styled ??= style(new URL('walk.css', import.meta.url))
  far.loading = 'eager'
  const [sheet, stones] = await Promise.all([
    picture(new URL('images/art/walk/archer.webp', import.meta.url)),
    far.decode().then(() => far),
    styled
  ])
  const canvas = document.createElement('canvas')
  canvas.className = 'archer-walks'
  const stage = openStage(canvas, sheet, stones)
  const archer = makeArcher()
  stage.order(archer.orders)
  still.before(canvas)

  let unit = 1
  let dots = 1
  let view = 0
  let wide = 0
  let target = 0
  let stirred = -1000
  let frame = 0
  let last = 0
  let clock = 0
  let seen = false
  let dust = []
  let puffs = 0
  const stood = { near: true, far: true }

  function measure() {
    wide = world.offsetWidth
    view = scene.clientWidth
    unit = wide / ROAD
    const sharp = Math.min(devicePixelRatio || 1, 2)
    dots = unit * sharp
    stage.size(SEEN.wide, SEEN.high, dots)
    canvas.style.width = `${canvas.width / sharp}px`
    canvas.style.height = `${canvas.height / sharp}px`
    canvas.style.setProperty('--up', `${-SEEN.top * unit}px`)
  }

  // How far the scroll wants the archer to be: from the road coming in to the road going out.
  function read() {
    const { top, height } = follow.getBoundingClientRect()
    const share = (innerHeight - top) / (innerHeight + height)
    return clamp((share - 0.22) / 0.62, 0, 1) * LENGTH
  }

  let pace = makePace(left ?? read())
  function ready(time) {
    archer.move(pace.state, time)
  }

  // A little dust where a foot takes the weight.
  function touch() {
    const { pose } = archer
    for (const [name, side] of [
      ['near', 1],
      ['far', -1]
    ]) {
      const { down, ankle } = pose[name]
      if (down && !stood[name] && pace.doing !== 'turn') {
        const x = archer.onRoad(ankle[0] - 20)
        for (let index = 0; index < 6; index++) {
          const roll = (++puffs * 0.618) % 1
          dust.push({
            x: x + (roll - 0.3) * 70 * pace.facing,
            y: side * 7 - 4,
            vx: (roll - 0.66) * 190 * pace.facing,
            vy: -30 - ((puffs * 0.37) % 1) * 62,
            age: -roll * 0.05,
            life: 0.5 + roll * 0.45
          })
        }
      }
      stood[name] = down
    }
  }

  function draw() {
    const { x } = pace
    const edge = Math.round((x + START + SEEN.left) * unit)
    const from = edge / unit - START
    canvas.style.transform = `translateX(${edge}px)`
    stage.look(from, SEEN.top, dots)

    const points = archer.write()
    const flame = archer.flame
    const flicker = 1 + 0.05 * wave(clock * 11) + 0.04 * wave(clock * 17.3 + 1)
    let near = { at: 0, heat: 0 }
    for (const fire of fires) {
      if (
        fire.heat / (300 + Math.abs(fire.at - START - x)) >
        near.heat / (300 + Math.abs(near.at))
      ) {
        near = { at: fire.at - START - x, heat: fire.heat }
      }
    }
    const fire = [near.at + x, -430, 900, 0.13 * near.heat * (2 - flicker)]

    // The stones in the light of the lantern.
    const strip = []
    for (const [above, below, more, less] of [
      [-22, -12, 0, 1],
      [-12, 46, 1, 1],
      [46, 230, 1, 0]
    ]) {
      for (const [sx, sy, light] of [
        [0, above, more],
        [0, below, less],
        [1, above, more],
        [1, above, more],
        [0, below, less],
        [1, below, less]
      ]) {
        const place = from + sx * SEEN.wide
        strip.push(place, sy, (place + START) / ROAD, (sy + GROUND) / HIGH, -light)
      }
    }
    stage.road(new Float32Array(strip), {
      lamp: [flame[0], 6, 760],
      fire: [0, 0, 1, 0],
      glow: [1, 0.52, 0.2, 1.7 * flicker]
    })

    // Shadows: one under each foot, darker the more the foot is down, and a wide one under the body.
    const { pose } = archer
    const away = Math.sign(x - flame[0]) || -1
    const spots = [[x + away * 70, 6, 330, 17, 0, 0, 0, 0.5]]
    for (const [foot, side] of [
      [pose.near, 1],
      [pose.far, -1]
    ]) {
      const close = 1 / (1 + foot.lift / 22)
      const at = archer.onRoad(foot.ankle[0] + 46)
      spots.push([at + away * 26, side * 7 + 4, 128, 10, 0, 0, 0, 0.85 * close])
      spots.push([at + away * 120, side * 7 + 5, 190, 9, 0, 0, 0, 0.45 * close])
    }
    stage.glows(spots)
    stage.glows([
      [...flame, 560, 560, 0.2 * flicker, 0.105 * flicker, 0.035 * flicker, 0],
      [...flame, 210, 210, 0.3 * flicker, 0.17 * flicker, 0.06 * flicker, 0]
    ])
    stage.archer(points, archer.view, {
      lamp: [flame[0], flame[1], 480],
      fire,
      glow: [1, 0.6, 0.28, 0.3 * flicker]
    })
    stage.glows([
      [...flame, 120, 130, 0.42 * flicker, 0.22 * flicker, 0.06 * flicker, 0],
      ...dust
        .filter(({ age }) => age > 0)
        .map(({ x: px, y, age, life }) => {
          const share = age / life
          const strong = 0.2 * (1 - share) ** 1.5 * Math.min(1, share * 8)
          const size = 12 + 44 * share ** 0.6
          return [px, y, size * 1.25, size * 0.7, 0.62 * strong, 0.5 * strong, 0.4 * strong, strong]
        })
    ])

    const share = clamp(x / LENGTH, 0, 1)
    const shown = view / wide
    const [a, b] = [START / ROAD, (START + LENGTH) / ROAD]
    const first = clamp(a - 0.42 * shown, 0, 1 - shown)
    const final = clamp(b - 0.58 * shown, 0, 1 - shown)
    world.style.transform = `translateX(${(-mix(first, final, share) * 100).toFixed(4)}%)`
    const ahead = START + x + mix(0.1, 0.28, share) * ROAD
    for (const each of fires) {
      each.lit = each.at < ahead
      each.fire.classList.toggle('lit', each.lit)
    }
  }

  function tick(now) {
    const time = Math.min((now - last) / 1000, 0.05)
    last = now
    clock += time
    const scrolling = now - stirred < 150
    let spent = time
    while (spent > 1e-5) {
      const step = Math.min(TICK, spent)
      spent -= step
      pace.advance(step, target, scrolling)
      ready(step)
      touch()
    }
    for (const puff of dust) {
      puff.age += time
      puff.x += puff.vx * time
      puff.y = Math.min(puff.y + puff.vy * time, 8)
      puff.vx *= 1 - 3.4 * time
      puff.vy *= 1 - 2.6 * time
    }
    dust = dust.filter(({ age, life }) => age < life)
    for (const fire of fires) {
      fire.heat += ((fire.lit ? 1 : 0) - fire.heat) * Math.min(1, time * 4)
    }
    draw()
    frame = requestAnimationFrame(tick)
  }

  function onScroll() {
    const next = read()
    if (Math.abs(next - target) > 0.5) {
      target = next
      stirred = performance.now()
    }
  }

  // The cloth and the springs come to rest before the archer is seen.
  function calm() {
    archer.forget()
    for (let index = 0; index < 150; index++) {
      ready(TICK)
    }
  }

  // Out of sight nothing runs; coming back, the archer already stands where the scroll is.
  const eye = new IntersectionObserver(([{ isIntersecting }]) => {
    if (isIntersecting === seen) {
      return
    }
    seen = isIntersecting
    cancelAnimationFrame(frame)
    if (seen) {
      target = read()
      if (left === undefined) {
        pace = makePace(target)
        calm()
      }
      left = undefined
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  })
  const size = new ResizeObserver(() => {
    measure()
    draw()
  })
  let stopped = false
  measure()
  target = read()
  calm()
  draw()
  follow.classList.add('walked')
  scene.classList.add('walking')
  size.observe(scene)
  eye.observe(scene)
  addEventListener('scroll', onScroll, { passive: true })
  canvas.addEventListener('webglcontextlost', stop)

  // The still painting takes the place of the archer, right where the archer is.
  function stop() {
    if (stopped) {
      return
    }
    stopped = true
    cancelAnimationFrame(frame)
    eye.disconnect()
    size.disconnect()
    removeEventListener('scroll', onScroll)
    left = seen ? pace.x : undefined
    still.style.left = `${((pace.x + START - STILL.hip) / ROAD) * 100}%`
    still.style.transformOrigin = `${(STILL.hip / STILL.wide) * 100}% 50%`
    still.style.transform = pace.facing < 0 ? 'scaleX(-1)' : ''
    scene.classList.remove('walking')
    setTimeout(() => {
      canvas.remove()
      stage.close()
    }, 500)
  }
  return stop
}
