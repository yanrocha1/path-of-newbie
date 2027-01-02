// The cape is cloth: a net of points with weight, pulled by the shoulders, the air and the wind.
// It lives on the road, not on the archer, so that it trails and settles by itself. Ahead is always
// positive here: walk-rig.js mirrors the cloth with the archer.
import { clamp, mix } from './walk-gait.js'

const ACROSS = 6
const STEP = 1 / 120
const WEIGHT = 2500
const AIR = 1.3
// How much the cloth goes along with the shoulders instead of swinging under them.
const HELD = 0.9
// How strongly it keeps the shape it was painted in.
const SHAPE = 130

// `shape` gives a point of the painted cape, in units from the hip, for 0 to 1 along and across it.
export function makeCape(along, shape, { slow = 0, seed = 0 } = {}) {
  const many = along * ACROSS
  const at = (i, j) => i * ACROSS + j
  const rest = []
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < ACROSS; j++) {
      rest.push(shape(i / (along - 1), j / (ACROSS - 1)))
    }
  }
  const long = (a, b) => Math.hypot(rest[a][0] - rest[b][0], rest[a][1] - rest[b][1])
  // Pairs that hold together: how near they may come and how far apart they may go.
  const ties = []
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < ACROSS; j++) {
      if (i) {
        ties.push([at(i - 1, j), at(i, j), long(at(i - 1, j), at(i, j)), 0.9, 1.01])
      }
      if (i && j < ACROSS - 1) {
        ties.push([at(i, j), at(i, j + 1), long(at(i, j), at(i, j + 1)), 0.8, 1.06])
        ties.push([at(i - 1, j), at(i, j + 1), long(at(i - 1, j), at(i, j + 1)), 0.68, 1.1])
        ties.push([at(i, j), at(i - 1, j + 1), long(at(i, j), at(i - 1, j + 1)), 0.68, 1.1])
      }
    }
  }
  const middle = rest.slice(-ACROSS).reduce((sum, [x, y]) => [sum[0] + x, sum[1] + y], [0, 0])
  const root = rest.slice(0, ACROSS).reduce((sum, [x, y]) => [sum[0] + x, sum[1] + y], [0, 0])
  const restAngle = Math.atan2(middle[1] - root[1], middle[0] - root[0])
  const x = new Float32Array(many)
  const y = new Float32Array(many)
  const vx = new Float32Array(many)
  const vy = new Float32Array(many)
  let time = seed
  let anchor = [0, 0]
  let known = false

  // `pin` puts a point of the painting where the shoulders are now.
  function hang(pin) {
    for (let index = 0; index < many; index++) {
      ;[x[index], y[index]] = pin(...rest[index])
      vx[index] = vy[index] = 0
    }
    known = false
  }

  function step(pin, speed, turning) {
    time += STEP
    const [oldX, oldY] = [x.slice(), y.slice()]
    for (let j = 0; j < ACROSS; j++) {
      ;[x[j], y[j]] = pin(...rest[j])
    }
    // The whole cape against its painted shape: it keeps that shape, turned to where it hangs.
    let [tx, ty, rx, ry] = [0, 0, 0, 0]
    for (let j = 0; j < ACROSS; j++) {
      const end = many - 1 - j
      tx += x[end] / ACROSS
      ty += y[end] / ACROSS
      rx += x[j] / ACROSS
      ry += y[j] / ACROSS
    }
    let angle = Math.atan2(ty - ry, tx - rx) - restAngle
    angle -= Math.round(angle / (2 * Math.PI)) * 2 * Math.PI
    // It was painted at a walk: it hangs lower when the archer stands, and flies higher when they hurry.
    angle = mix(angle, 0.18 * clamp(speed / 1250, 0, 2) - 0.03, 0.3)
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const [lastX, lastY] = [anchor[0], anchor[1]]
    anchor = [rx, ry]
    const [carryX, carryY] = known ? [(rx - lastX) / STEP, (ry - lastY) / STEP] : [0, 0]
    known = true
    const gust = 0.6 + 0.4 * Math.sin(time * 0.9) * Math.sin(time * 0.37 + 1)
    const wind = -190 * gust
    for (let i = 1; i < along; i++) {
      const far = i / (along - 1)
      // The air rolls down the cloth in waves, faster and stronger the faster the archer goes.
      const roll =
        Math.sin(time * (5.2 + speed * 0.0042) - far * 7.5 + seed) * (260 + speed * 0.95) +
        Math.sin(time * (8.3 + speed * 0.005) - far * 12 + 2 + seed) * (110 + speed * 0.42)
      for (let j = 0; j < ACROSS; j++) {
        const index = at(i, j)
        const own =
          roll * far * mix(1, 0.62, j / (ACROSS - 1)) +
          turning * far * -3600 +
          Math.sin(time * 6.1 - far * 9 - j * 1.1 + seed) * (70 + speed * 0.22) * far
        const [px, py] = [rest[index][0] - root[0] / ACROSS, rest[index][1] - root[1] / ACROSS]
        const goalX = rx + px * cos - py * sin
        const goalY = ry + (px * sin + py * cos)
        const air = AIR - slow
        vx[index] +=
          ((wind - vx[index]) * air +
            (carryX - vx[index]) * HELD +
            (goalX - x[index]) * SHAPE -
            turning * far * 5200) *
          STEP
        vy[index] +=
          (WEIGHT -
            vy[index] * air +
            (carryY - vy[index]) * HELD +
            own +
            (goalY - y[index]) * SHAPE) *
          STEP
        x[index] += vx[index] * STEP
        y[index] += vy[index] * STEP
      }
    }
    for (let round = 0; round < 5; round++) {
      for (const [a, b, wide, least, most] of ties) {
        const [dx, dy] = [x[b] - x[a], y[b] - y[a]]
        const now = Math.hypot(dx, dy) || 1
        const want = clamp(now, wide * least, wide * most)
        if (want === now) {
          continue
        }
        const fix = (now - want) / now
        const share = a < ACROSS ? 0 : 0.5
        x[a] += dx * fix * share
        y[a] += dy * fix * share
        x[b] -= dx * fix * (1 - share)
        y[b] -= dy * fix * (1 - share)
      }
    }
    for (let index = 0; index < many; index++) {
      y[index] = Math.min(y[index], -6)
      if (index >= ACROSS) {
        // The back is in the way in front, and no wind here lifts the cape over the head.
        const front = x[index] - rx - 25
        if (front > 0) {
          x[index] -= front * 0.09
        }
        y[index] += Math.max(0, ry - 70 - y[index]) * 0.2
      }
      vx[index] = clamp((x[index] - oldX[index]) / STEP, -4000, 4000)
      vy[index] = clamp((y[index] - oldY[index]) / STEP, -4000, 4000)
    }
    // Cloth rubs on cloth: neighbours lose the part of the speed that they do not share.
    for (let index = ACROSS; index < many; index++) {
      const back = index - ACROSS
      vx[index] = mix(vx[index], vx[back], 0.02)
      vy[index] = mix(vy[index], vy[back], 0.02)
    }
  }

  return { along, across: ACROSS, rest, x, y, hang, step }
}
