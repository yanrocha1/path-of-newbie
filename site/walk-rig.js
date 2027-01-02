// The body of the archer: bones, springs and the paintings that bend with them.
// Places are in units of the 1254 px painting, x ahead and y down, from between the hips.
import { PARTS, SHEET } from './walk-parts.js'
import { makeCape } from './walk-cape.js'
import { DEGREE, LEG, TURN, clamp, gaitAt, mix, smooth } from './walk-gait.js'

// The body is one painting, made over the third of the four poses: see README.md.
const WAIST = [9, -131]
const NECK = [70, -355]
const SHOULDER = [-120, -276]
const FAR_SHOULDER = [25, -330]
const ARM = [155, 132]
const FAR_ARM = [179, 140]
const GRIP = [74, 16]
const STRAP = [-143, -219]
const RING = 150
// The knot of the cape that the loose end of the cloak goes with.
const LOOSE = 30

// From the back to the front: the part, its columns and its rows.
const LAYERS = [
  ['quiver', 1, 1],
  ['capeUnder', 0, 0],
  ['cape', 0, 0],
  ['lantern', 1, 1],
  ['armFar', 18, 6],
  ['legFar', 9, 32],
  ['legNear', 9, 32],
  ['body', 16, 36],
  ['armNear', 6, 20],
  ['drape', 8, 8],
  ['bow', 2, 8],
  ['turnSide', 1, 1],
  ['turnBack', 1, 1]
]
// The free arm comes out from under the cloak and hangs over the skirt: the body is painted in two goes.
const SPLIT = 19
const FRONT = [
  'quiver',
  'capeUnder',
  'cape',
  'lantern',
  'armFar',
  'legFar',
  'legNear',
  'skirt',
  'armNear',
  'drape',
  'body',
  'bow'
]
// From behind, in the middle of a turn: where the flame of the painted lantern is.
const FLAME = [-226, -615]

const wave = Math.sin
// A spring: it follows a place with its own weight.
const spring = (value = 0) => ({ value, speed: 0 })
function pull(it, to, stiff, loose, time) {
  it.speed += ((to - it.value) * stiff - it.speed * loose) * time
  it.value += it.speed * time
}

// One point goes through the bones: these two are its place while it does.
let px = 0
let py = 0
function rotate(angle, aboutX, aboutY) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const [x, y] = [px - aboutX, py - aboutY]
  px = aboutX + x * cos - y * sin
  py = aboutY + x * sin + y * cos
}

export function makeArcher() {
  // The sheet and the net of every part. The vertices are x, y, sheet x, sheet y and shade.
  const pieces = []
  const nets = {}
  let many = 0
  for (const [name, columns, rows] of LAYERS) {
    const [sx, sy, wide, high, left, top, dense = SHEET.dense] = PARTS[name]
    const piece = { name, first: many, local: [], sheet: [] }
    const corner = (u, v) => {
      piece.local.push(left + (u * wide) / dense, top + (v * high) / dense)
      piece.sheet.push((sx + u * wide) / SHEET.wide, (sy + v * high) / SHEET.high)
    }
    let [across, down] = [columns, rows]
    if (!columns) {
      piece.cape = makeCape(12, CAPES[name].shape, CAPES[name])
      const { rest } = piece.cape
      across = piece.cape.across * 2 - 2
      down = piece.cape.along * 2 - 2
      for (let i = 0; i <= down; i++) {
        for (let j = 0; j <= across; j++) {
          const [x, y] = between(piece.cape, i, j, (index) => rest[index])
          corner(((x - left) * SHEET.dense) / wide, ((y - top) * SHEET.dense) / high)
        }
      }
    } else {
      for (let i = 0; i <= down; i++) {
        for (let j = 0; j <= across; j++) {
          corner(j / across, i / down)
        }
      }
    }
    const net = (nets[name] = [])
    for (let i = 0; i < down; i++) {
      for (let j = 0; j < across; j++) {
        const a = many + i * (across + 1) + j
        const b = a + across + 1
        net.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    if (name === 'body') {
      nets.skirt = net.splice(SPLIT * across * 6)
    }
    piece.many = (across + 1) * (down + 1)
    piece.wide = across + 1
    many += piece.many
    pieces.push(piece)
  }
  const points = new Float32Array(many * 5)
  for (const { first, sheet, many: own } of pieces) {
    for (let index = 0; index < own; index++) {
      points[(first + index) * 5 + 2] = sheet[index * 2]
      points[(first + index) * 5 + 3] = sheet[index * 2 + 1]
    }
  }

  const springs = {}
  for (const name of ['arm', 'elbow', 'wrist', 'front', 'back', 'hem', 'life', 'lean', 'lift']) {
    springs[name] = spring()
  }
  for (const name of ['bow', 'quiver', 'tip', 'nod']) {
    springs[name] = spring()
  }
  const lamp = { angle: 0, speed: 0, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, fresh: true }
  let clock = 0
  let pose
  let state
  let fresh = true
  let bones = {}

  // A point of the trunk: it bends at the waist, breathes, and turns against the hips.
  function body(x, y) {
    px = x
    py = y
    const up = smooth((-y - 105) / 190)
    px += bones.breath * up * (x > WAIST[0] ? 1.5 : -0.8)
    py -= bones.breath * up * 1.6
    rotate(bones.chest * up, ...WAIST)
    rotate(bones.tilt, 0, 0)
    px += bones.sway
    py -= bones.high
  }
  // From the archer to the road.
  const onRoad = (x) => state.pivot + (x - state.stands) * state.facing

  function think(time) {
    clock += time
    const { phase, settle, parted, speed } = state
    const walking = smooth(Math.abs(speed) / 420)
    pull(springs.life, walking, 60, 15, time)
    const life = springs.life.value
    const idle = 1 - clamp(life, 0, 1)
    const sway = idle * 5 * wave(clock * 0.8)
    const sink = idle * (2.2 * wave(clock * 1.75 - 0.5) + 2)
    pose = gaitAt(phase, settle, parted, sway, sink)
    const beat = TURN * pose.time
    const twice = beat * 2
    const { near, far, yaw } = pose
    bones = {
      sway,
      high: pose.high,
      tilt: (idle * -1.5 + life * 0.3 * wave(twice - 0.4)) * DEGREE,
      breath: idle * 2.4 * wave(clock * 1.75) + 0.6 * wave(clock * 2.4),
      chest: 0,
      yaw: yaw * life
    }
    pull(springs.lean, idle * -4 + clamp((Math.abs(speed) - 1300) / 300, 0, 3), 40, 11, time)
    bones.chest = (springs.lean.value + life * (0.2 + 0.6 * Math.cos(twice))) * DEGREE

    // The free arm answers the near leg, each joint a little later than the one above it.
    pull(springs.arm, mix(7, 16 + 3 * Math.cos(beat - 0.1), life), 130, 15, time)
    pull(springs.elbow, mix(7, 4 - 4 * Math.cos(beat - 0.75), life), 90, 11, time)
    pull(springs.wrist, mix(3, 2 - 5 * Math.cos(beat - 1.5), life), 80, 9, time)

    // The thighs push the flaps of the skirt, which fall back by their own weight.
    const ahead = Math.max(near.upper, far.upper) / DEGREE
    const behind = Math.min(near.upper, far.upper) / DEGREE
    pull(springs.front, clamp((ahead - 60) * 1.15, -24, 9), 330, 25, time)
    pull(springs.back, clamp((behind + 26) * 0.35, -10, 10), 170, 17, time)
    pull(springs.hem, springs.front.speed * 0.035, 120, 9, time)
    pull(springs.bow, life * (0.75 + 0.7 * Math.cos(twice + 0.8)), 85, 7, time)
    pull(springs.quiver, life * (0.6 + 0.9 * Math.cos(twice + 0.9)), 70, 6, time)
    pull(springs.tip, -life * (2.5 + 2.4 * wave(twice + 0.3)), 60, 7, time)
    // The head keeps its own height and its own line better than the trunk does.
    pull(springs.lift, pose.high, 45, 13, time)
    pull(springs.nod, life * 1.5 + idle * 1.6 * wave(clock * 0.8 + 2), 30, 9, time)

    const grip = lanternArm()
    if (state.view) {
      lamp.fresh = true
    }
    const [gx, gy] = [onRoad(grip[0]), grip[1]]
    if (lamp.fresh) {
      Object.assign(lamp, { x: gx, y: gy, vx: 0, vy: 0, ax: 0, ay: 0, fresh: false })
    }
    const [vx, vy] = [(gx - lamp.x) / time, (gy - lamp.y) / time]
    lamp.ax = mix(lamp.ax, clamp((vx - lamp.vx) / time, -9000, 9000), 0.12)
    lamp.ay = mix(lamp.ay, clamp((vy - lamp.vy) / time, -4000, 4000), 0.12)
    Object.assign(lamp, { x: gx, y: gy, vx, vy })
    const wind = vx * -0.55 + 260 * wave(clock * 1.1) * wave(clock * 0.43)
    lamp.speed +=
      (-((5600 + lamp.ay) / RING) * Math.sin(lamp.angle) +
        ((wind - lamp.ax * 0.6) / RING) * Math.cos(lamp.angle) -
        3.4 * lamp.speed) *
      time
    lamp.angle = clamp(lamp.angle + lamp.speed * time, -0.9, 0.9)

    const pin = (x, y) => {
      body(x, y)
      return [state.gone + px, py]
    }
    for (const { cape } of pieces) {
      if (cape && fresh) {
        cape.hang(pin)
      }
      cape?.step(pin, Math.abs(speed), state.whirl)
    }
    const { cape } = pieces.find(({ name }) => name === 'cape')
    const [restX, restY] = pin(...cape.rest[LOOSE])
    bones.fall = [cape.x[LOOSE] - restX, cape.y[LOOSE] - restY]
    fresh = false
  }

  function lanternArm() {
    body(...FAR_SHOULDER)
    const shoulder = [px + bones.yaw * 16, py]
    const lift = (springs.lift.value - pose.high) * 0.16
    const upper = (35 + bones.yaw * 3) * DEGREE
    const fore = (-20 - lift + bones.yaw * 3) * DEGREE
    const elbow = [
      shoulder[0] + Math.cos(upper) * FAR_ARM[0],
      shoulder[1] + Math.sin(upper) * FAR_ARM[0]
    ]
    px = elbow[0] + FAR_ARM[1] + GRIP[0]
    py = elbow[1] + GRIP[1]
    rotate(fore, ...elbow)
    bones.farArm = { shoulder, upper, fore }
    return [px, py]
  }

  // A limb painted straight down (or ahead, for `flat`), with its joints at `lengths`.
  function limb(x, y, [first, second], angles, zone, flat) {
    px = x
    py = y
    const s = flat ? x : y
    const end = first + second
    const last = smooth((s - end) / (zone * 1.2) + 0.5) * (angles[2] - angles[1])
    const middle = smooth((s - first) / (zone * 2) + 0.5)
    rotate(last, flat ? end : 0, flat ? 0 : end)
    rotate(middle * (angles[1] - angles[0]), flat ? first : 0, flat ? 0 : first)
    rotate(angles[0], 0, 0)
    return middle * (1 - middle) * 4
  }

  // The paintings from behind look to the left.
  const turned = (x, y) => {
    px = state.stands - x
    py = y
    return 1
  }

  const bend = {
    turnSide: turned,
    turnBack: turned,
    leg(x, y, leg) {
      px = x
      py = y
      const end = LEG.thigh + LEG.shin
      if (leg.bend && y > end - 20) {
        rotate(
          -leg.bend * smooth((x - LEG.ball) / (leg.bend > 0 ? 44 : 90) + 0.5),
          LEG.ball,
          end + LEG.ankle
        )
      }
      rotate((leg.pitch + leg.lower) * smooth((y - end) / 84 + 0.5), 0, end)
      py += Math.min(y, end) * (leg.longer - 1)
      const middle = smooth((y - LEG.thigh) / 150 + 0.5)
      const fold = leg.upper - leg.lower
      rotate(middle * fold, 0, LEG.thigh * leg.longer)
      rotate(-leg.upper, 0, 0)
      px += leg.hip[0]
      py += leg.hip[1]
      const inside = smooth((-x - 5) / 50) * middle * (1 - middle) * 4
      return 1 - inside * clamp(fold, 0, 1) * 0.35
    },
    legNear: (x, y) => bend.leg(x, y, pose.near),
    legFar: (x, y) => bend.leg(x, y, pose.far),
    body(x, y) {
      if (y > -150) {
        // The thighs push the hem. The flaps swing from the belt, and the cloth between them opens.
        const low = smooth((y + 125) / 170)
        const share = smooth((x + 105) / 250)
        const end = smooth((y - 20) / 150)
        const angle = mix(springs.back.value, springs.front.value, share) + springs.hem.value * end
        px = x
        py = y
        rotate(-angle * DEGREE * low, mix(-35, 50, share), -118)
        body(px, py)
        return 1
      }
      const head = smooth((-y - 352) / 76)
      const high = smooth((-y - 440) / 130)
      px = x
      py = y
      rotate(springs.tip.value * DEGREE * high, 80, -440)
      const [hx, hy] = [px, py]
      const near = 1 - clamp((x - 20) / 130, -1, 1) ** 2
      body(hx - bones.yaw * 7 * near * smooth((-y - 150) / 120) * (1 - head), hy)
      if (!head) {
        return 1
      }
      // The hood turns about the neck by less than the trunk does.
      const [bx, by] = [px, py]
      body(...NECK)
      const [nx, ny] = [px, py]
      px = nx + hx - NECK[0]
      py = ny + hy - NECK[1]
      rotate((bones.chest + bones.tilt) * 0.42 + springs.nod.value * DEGREE, nx, ny)
      py += clamp(pose.high - springs.lift.value, -14, 14) * 0.55
      px = mix(bx, px, head)
      py = mix(by, py, head)
      return 1
    },
    armNear(x, y) {
      const [a, e, w] = [springs.arm.value, springs.elbow.value, springs.wrist.value]
      const upper = a * DEGREE
      const fold = limb(x, y, ARM, [upper, upper - e * DEGREE, upper - (e + w * 0.6) * DEGREE], 34)
      const [ax, ay] = [px, py]
      body(...SHOULDER)
      px += ax - bones.yaw * 24
      py += ay
      return 1 - fold * smooth(x / 30) * 0.16
    },
    // The cloak over the shoulder goes with the trunk, and its loose end with the cape that goes on from it.
    drape(x, y) {
      body(x, y)
      const loose = smooth((-x - 95) / 190) * 0.3
      px += bones.fall[0] * loose
      py += bones.fall[1] * loose
      return 1
    },
    armFar(x, y) {
      const { shoulder, upper, fore } = bones.farArm
      limb(x, y, FAR_ARM, [upper, fore, fore * 0.55], 32, true)
      px += shoulder[0]
      py += shoulder[1]
      return 0.9
    },
    lantern(x, y) {
      px = x
      py = y
      rotate(-lamp.angle, 0, 0)
      px += lamp.x
      py += lamp.y
      return 1.06
    }
  }
  bend.quiver = (x, y) => gearRigid(x, y, springs.quiver.value)
  bend.bow = (x, y) => gearRigid(x, y, springs.bow.value)
  // Hard things do not bend with the back: they hang from the strap.
  function gearRigid(x, y, angle) {
    body(...STRAP)
    const [sx, sy] = [px, py]
    px = x - STRAP[0] + sx
    py = y - STRAP[1] + sy
    rotate(bones.chest * 0.9 + bones.tilt + angle * DEGREE, sx, sy)
    return 1
  }

  function write() {
    for (const { name, first, local, many: own, cape, wide } of pieces) {
      let at = first * 5
      if (cape) {
        writeCape(cape, at, wide, own, name)
        continue
      }
      const shape = bend[name]
      const free = name === 'lantern'
      for (let index = 0; index < own; index++, at += 5) {
        const shade = shape(local[index * 2], local[index * 2 + 1])
        points[at] = free ? px : onRoad(px)
        points[at + 1] = py
        points[at + 4] = shade
      }
    }
    return points
  }

  function writeCape(cape, start, wide, own, name) {
    const under = name === 'capeUnder'
    for (let index = 0; index < own; index++) {
      const [i, j] = [Math.floor(index / wide), index % wide]
      const at = start + index * 5
      const [x, y] = between(cape, i, j, (k) => [cape.x[k], cape.y[k]])
      points[at] = onRoad(x - state.gone)
      points[at + 1] = y
    }
    // Light comes along the folds: cloth that faces up is brighter, cloth that gathers is darker.
    const rows = own / wide
    for (let index = 0; index < own; index++) {
      const [i, j] = [Math.floor(index / wide), index % wide]
      const at = start + index * 5
      const a = start + (Math.max(0, i - 1) * wide + j) * 5
      const b = start + (Math.min(rows - 1, i + 1) * wide + j) * 5
      const slope = Math.atan2(points[b + 1] - points[a + 1], Math.abs(points[b] - points[a]) + 1)
      const fold = clamp(slope - cape.slopes[index], -1, 1)
      points[at + 4] = clamp(1 - fold * 0.34, 0.66, 1.25) * (under ? 0.8 : 1)
    }
  }
  for (const { cape, many: own, wide } of pieces) {
    if (cape) {
      const rows = own / wide
      const place = (i, j) => between(cape, i, j, (index) => cape.rest[index])
      cape.slopes = Array.from({ length: own }, (_, index) => {
        const [i, j] = [Math.floor(index / wide), index % wide]
        const [a, b] = [place(Math.max(0, i - 1), j), place(Math.min(rows - 1, i + 1), j)]
        return Math.atan2(b[1] - a[1], Math.abs(b[0] - a[0]) + 1)
      })
    }
  }

  return {
    nets,
    front: FRONT,
    orders: [FRONT, ['turnSide'], ['turnBack']].map(
      (names) => new Uint16Array(names.flatMap((name) => nets[name]))
    ),
    get view() {
      return state.view
    },
    pieces,
    write,
    get pose() {
      return pose
    },
    // Where the light of the lantern is now.
    get flame() {
      if (state.view) {
        return [state.pivot - FLAME[0] * state.facing, FLAME[1]]
      }
      return [lamp.x + Math.sin(lamp.angle) * RING, lamp.y + Math.cos(lamp.angle) * RING]
    },
    onRoad: (x) => onRoad(x),
    move(next, time) {
      state = next
      think(time)
    },
    forget() {
      fresh = true
      lamp.fresh = true
      springs.lift.value = 534
    }
  }
}

// A point between the knots of the cloth, on a curve through them: half a knot for each step.
function between({ along, across }, i, j, knot) {
  const through = (at, last, take) => {
    const low = Math.min(Math.floor(at), last - 1)
    const t = at - low
    if (!t) {
      return take(low)
    }
    const [a, b, c, d] = [Math.max(0, low - 1), low, low + 1, Math.min(last, low + 2)].map(take)
    const curve = (k) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
    return [curve(0), curve(1)]
  }
  return through(i / 2, along - 1, (row) =>
    through(j / 2, across - 1, (column) => knot(row * across + column))
  )
}

const track = (list) => {
  const lengths = [0]
  for (let index = 1; index < list.length; index++) {
    const [[ax, ay], [bx, by]] = [list[index - 1], list[index]]
    lengths.push(lengths[index - 1] + Math.hypot(bx - ax, by - ay))
  }
  return (share) => {
    const at = share * lengths.at(-1)
    const index = Math.max(
      1,
      lengths.findIndex((length) => length >= at - 1e-6)
    )
    const t = (at - lengths[index - 1]) / (lengths[index] - lengths[index - 1])
    return [0, 1].map((k) => mix(list[index - 1][k], list[index][k], t))
  }
}
const cloth = (above, below) => {
  const [top, bottom] = [track(above), track(below)]
  return (u, v) => {
    const [a, b] = [top(u), bottom(u)]
    return [mix(a[0], b[0], v), mix(a[1], b[1], v)]
  }
}
// The edges of the painted cape, from the shoulders to the tips.
const shape = cloth(
  [
    [20, -452],
    [-143, -290],
    [-222, -226],
    [-300, -142],
    [-356, 45],
    [-357, 159]
  ],
  [
    [26, -330],
    [-62, -37],
    [-120, 92],
    [-236, 218],
    [-318, 286]
  ]
)
const CAPES = { cape: { shape }, capeUnder: { shape, slow: 0.25, seed: 1.9 } }
