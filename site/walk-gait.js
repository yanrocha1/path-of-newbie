// How the archer steps. Lengths are pixels of the 1254 px painting, x ahead and y down, from the ground
// under the hip. `phase` counts strides (two steps): the near foot lands at 0 and the far one at 0.5.
export const STRIDE = 1592
export const LEG = { thigh: 232, shin: 232, ankle: 86, heel: -44, ball: 94, tip: 147 }
// The share of the stride a foot spends on the ground, and the moment the hip passes over it.
const GROUND = 0.54
const OVER = 0.2175
// The archer stops just past a foot, with the other one set down a little ahead.
export const REST = OVER + 0.035
export const REST_AHEAD = 158
// Standing, the weight is on a straight leg, and the other one rests a little ahead with a soft knee:
// how far ahead and how high the joint of each is under the skirt.
const STANDS = { over: [-30, 15], ahead: [30, 6] }
const MOST_TOE = 1
const LOOSE = 24
// The road is seen a little from above: the near foot walks nearer to us than the far one.
export const NEARER = 7

export const TURN = 2 * Math.PI
export const DEGREE = Math.PI / 180
export const clamp = (value, low, high) => Math.min(Math.max(value, low), high)
export const mix = (a, b, share) => a + (b - a) * share
export const smooth = (share) => {
  const s = clamp(share, 0, 1)
  return s * s * (3 - 2 * s)
}
const wrap = (value) => value - Math.floor(value)

// A smooth curve through [moment, value] pairs that repeats every stride.
function curve(keys) {
  const many = keys.length
  const at = (index) => {
    const turns = Math.floor(index / many)
    const [moment, value] = keys[index - turns * many]
    return [moment + turns, value]
  }
  const slope = (index) => {
    const [[a, from], [b, to]] = [at(index - 1), at(index + 1)]
    return (to - from) / (b - a)
  }
  return (time) => {
    let index = many - 1
    while (index >= 0 && keys[index][0] > time) {
      index--
    }
    const [[a, from], [b, to]] = [at(index), at(index + 1)]
    const wide = b - a
    const s = (time - a) / wide
    const [s2, s3] = [s * s, s * s * s]
    return (
      from * (2 * s3 - 3 * s2 + 1) +
      to * (3 * s2 - 2 * s3) +
      wide * (slope(index) * (s3 - 2 * s2 + s) + slope(index + 1) * (s3 - s2))
    )
  }
}

// Pitch of the foot in degrees: heel first, flat, up on the ball, then the toes come up to land again.
const PITCH = [
  [0, -24],
  [0.05, -12],
  [0.11, 0],
  [0.2, 0],
  [0.275, -2],
  [0.34, 18],
  [0.398, 26],
  [0.5, 40],
  [0.56, 68],
  [0.633, 62],
  [0.7, 60],
  [0.775, 50],
  [0.84, 10],
  [0.898, -31],
  [0.95, -28]
]
const pitchAt = curve(PITCH)
// Height of the hip: it gives after each landing and rides up over the foot.
const BOB = [
  [0, 517],
  [0.06, 503],
  [0.133, 505],
  [0.275, 537],
  [0.39, 563],
  [0.45, 550]
]
const hipAt = curve([...BOB, ...BOB.map(([at, high]) => [at + 0.5, high])])
// The joint of each leg slides a little under the skirt, as a pelvis that drops and turns does.
const JOINT = [
  [0, -33],
  [0.133, -19],
  [0.275, 43],
  [0.398, 43],
  [0.5, 8],
  [0.633, 15],
  [0.775, 26],
  [0.9, -4]
]
const jointAt = curve(JOINT)

// How a foot goes through the air: where it hurries, how high it goes and when, and how far the hip helps.
const SWING = {
  toes: 0.6,
  first: 0.099,
  middle: 0,
  last: 0.063,
  lift: 131.25,
  peak: 2.35,
  yaw: 6.625
}

const near = (share, at) => Math.exp(-(((share - at) / 0.15) ** 2)) * Math.sin(Math.PI * share)

const turned = (x, y, angle) => {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return [x * cos - y * sin, x * sin + y * cos]
}

// The leg between a hip joint and a foot: `x` is where the flat foot would have its ankle.
function reach(hipX, hipY, x, ground, pitch, grounded, loose, calm) {
  const turn = pitch * DEGREE
  // The foot rolls over its heel, then over its ball with the toes flat, then over the tip of the toes.
  const bend = turn > 0 ? Math.min(turn, MOST_TOE) * grounded : 0
  const extra = Math.max(0, turn - MOST_TOE)
  // The toes come up before the heel lands.
  const up = SWING.toes * smooth(-pitch / 20)
  let ankle
  if (turn <= 0) {
    const [ax, ay] = turned(-LEG.heel, -LEG.ankle, turn)
    ankle = [x + LEG.heel + ax, ay + ground]
  } else {
    const [ax, ay] = turned(-LEG.ball, -LEG.ankle, Math.min(turn, MOST_TOE))
    const [bx, by] = turned(LEG.ball - LEG.tip + ax, ay, extra)
    ankle = [x + LEG.tip + bx, by + ground]
  }
  // Whatever part of the sole is lowest is what touches the road.
  const [tipX, tipY] = turned(LEG.tip - LEG.ball, 0, -bend)
  const sole = [
    [LEG.heel, LEG.ankle],
    [LEG.ball, LEG.ankle],
    [LEG.ball + tipX, LEG.ankle + tipY]
  ].map((point) => turned(...point, turn)[1])
  const lowest = Math.max(...sole)
  // In the air the change from toe to heel is soft, so that the knee does not jump with it.
  const round = loose
    ? loose * Math.log(sole.reduce((sum, y) => sum + Math.exp((y - lowest) / loose), 0))
    : 0
  ankle[1] = ground - lowest - round
  const [across, down] = [ankle[0] - hipX, ankle[1] - hipY]
  // A leg that gets long gives a little in both bones, so that the knee never snaps straight.
  const far = Math.hypot(across, down)
  // In the air it starts to give sooner, so that the knee folds without a snap.
  const [most, soft] = [0.999, mix(mix(0.965, 0.9, loose / LOOSE), 0.99, calm)].map(
    (share) => share * (LEG.thigh + LEG.shin)
  )
  const span =
    far < soft ? far : soft + (most - soft) * (1 - Math.exp((soft - far) / (most - soft)))
  const longer = far / span
  const [thigh, shin] = [LEG.thigh * longer, LEG.shin * longer]
  const fold = Math.acos((thigh ** 2 + far ** 2 - shin ** 2) / (2 * thigh * far))
  const upper = Math.atan2(across, down) + fold
  const knee = [hipX + Math.sin(upper) * thigh, hipY + Math.cos(upper) * thigh]
  const lower = Math.atan2(ankle[0] - knee[0], ankle[1] - knee[1])
  return { hip: [hipX, hipY], knee, ankle, upper, lower, pitch: turn, bend: bend + up, longer }
}

function footAt(time) {
  const swing = Math.max(0, (time - GROUND) / (1 - GROUND))
  // On the ground this goes back exactly as fast as the hip goes forward: the foot stays put.
  const early =
    swing +
    SWING.first * near(swing, 0.2) +
    SWING.middle * near(swing, 0.51) +
    SWING.last * near(swing, 0.78)
  const x = STRIDE * (OVER - time + smooth(early))
  // The toes leave the road before the foot goes ahead: they never drag.
  const clear = 16 * (swing / 0.05) * Math.exp(1 - swing / 0.05)
  const lift = swing ? SWING.lift * Math.sin(Math.PI * swing ** SWING.peak) ** 1.2 + clear : 0
  return { x, lift, pitch: pitchAt(time), swing }
}

// The pose at `phase`. `settle` goes from 0, walking, to 1, both feet down; `parted` is how far, in
// strides, the hip is past the place of that rest: the foot ahead waits for the hip before it leaves.
export function gaitAt(phase, settle = 0, parted = 0, sway = 0, sink = 0) {
  const time = wrap(phase)
  const nearStands = settle > 0 ? wrap(phase - parted - REST + 0.25) < 0.5 : false
  const calm = smooth(settle) * (1 - smooth(parted / 0.12))
  const yaw = Math.cos(TURN * (time - 0.02)) * (1 - calm * 0.8)
  const high = mix(hipAt(time), 534, calm) - sink
  const list = Math.sin(TURN * (time - 0.03)) * (1 - calm) * 9
  const legs = [0, 0.5].map((half) => {
    const own = wrap(time + half)
    const foot = footAt(own)
    let { x, lift, pitch } = foot
    const [jointX, jointY] = nearStands === (half === 0) ? STANDS.over : STANDS.ahead
    let grounded = foot.swing ? 1 - smooth(foot.swing / 0.45) : 1
    if (settle && nearStands === (half === 1 / 2)) {
      const rest = REST_AHEAD - STRIDE * (REST - OVER + parted)
      if (parted > 0) {
        const go = smooth((parted - 0.02) / 0.1)
        x = mix(rest, Math.max(x, rest), go)
        lift *= go
        pitch = mix(0, pitch, go)
        grounded = mix(1, grounded, go)
      } else {
        const down = smooth(settle)
        x = mix(x, rest, smooth(settle / 0.86))
        lift = mix(lift, 0, down) + 16 * Math.sin(Math.PI * settle) ** 2
        pitch = mix(pitch, 0, down) - 9 * Math.sin(Math.PI * Math.min(1, settle * 1.1)) ** 2
      }
    }
    const side = half ? -1 : 1
    const loose = LOOSE * smooth(foot.swing / 0.25) * smooth((1 - foot.swing) / 0.25) * (1 - calm)
    return {
      ...reach(
        sway + side * yaw * SWING.yaw + jointX * calm,
        -high - mix(jointAt(own), jointY, calm) + side * list * 0.5,
        x,
        side * NEARER - lift,
        pitch,
        grounded,
        loose,
        calm
      ),
      lift,
      x,
      time: own,
      down: lift < 0.5
    }
  })
  return { time, high, yaw, list, near: legs[0], far: legs[1] }
}
