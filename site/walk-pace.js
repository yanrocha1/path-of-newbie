// What the archer decides: when to leave, how fast to go, where to stop and when to turn round.
// Only whole steps: every stop is at a rest of walk-gait.js, and the archer leaves it with the foot ahead.
import { REST, STRIDE, clamp } from './walk-gait.js'

const OVER_FOOT = 35
const FASTEST = 1.5 * STRIDE
const BRAKE = 2300
const TURNING = 0.44
const SETTLING = 0.46
const LEAVING = 0.125

export function makePace(start) {
  let x = start
  let phase = REST
  let facing = 1
  let speed = 0
  let settle = 1
  // The rest that the archer is leaving or going to, in strides.
  let rest = REST
  let doing = 'stand'
  let turned = 0

  const restAfter = (place) => REST + Math.ceil((place - REST) * 2 - 1e-6) / 2

  function advance(time, target, scrolling) {
    const ahead = (target - x) * facing
    if (doing === 'turn') {
      turned += time / TURNING
      if (turned >= 1) {
        x -= facing * 2 * OVER_FOOT
        facing = -facing
        turned = 0
        doing = 'stand'
      }
    } else if (doing === 'stand') {
      if (ahead < STRIDE * -0.36) {
        doing = 'turn'
      } else if (ahead > STRIDE * (scrolling ? 0.2 : 0.3)) {
        doing = 'walk'
      }
    }
    if (doing === 'walk' || doing === 'settle') {
      walk(time, ahead, scrolling)
    }
  }

  function walk(time, ahead, scrolling) {
    const leaving = settle === 1 && phase - rest < LEAVING
    if (doing === 'walk') {
      // The stop is the rest nearest to where the scroll is, never one already behind.
      const first = restAfter(Math.max(phase, leaving ? rest + 0.4 : phase))
      const keeps = scrolling && ahead > STRIDE * 0.1
      const wanted = Math.round((phase + ahead / STRIDE - first) * 2) / 2
      const stop = first + Math.max(wanted, keeps && first - phase < 0.26 ? 0.5 : 0)
      const left = (stop - phase) * STRIDE
      const cruise = clamp(scrolling ? ahead * 3 : left * 2.4, STRIDE * 0.62, FASTEST)
      const want = Math.min(cruise, Math.sqrt(2 * BRAKE * left) + 30)
      speed += clamp(want - speed, -BRAKE * 1.3 * time, 2100 * time)
      phase = Math.min(stop, phase + (speed * time) / STRIDE)
      x += facing * speed * time
      if (!leaving && settle === 1) {
        settle = 0
      }
      if (settle === 0 && left < STRIDE * 0.13) {
        doing = 'settle'
        rest = stop
      }
      return
    }
    const left = (rest - phase) * STRIDE
    speed = Math.min(speed, Math.sqrt(2 * BRAKE * 0.7 * Math.max(0, left)) + 12)
    const go = Math.min(left, speed * time)
    phase += go / STRIDE
    x += facing * go
    settle = Math.min(1, settle + time / SETTLING)
    if (left < 0.5 && settle === 1) {
      phase = rest
      speed = 0
      doing = 'stand'
    }
  }

  return {
    advance,
    get x() {
      return x
    },
    get facing() {
      return facing
    },
    get doing() {
      return doing
    },
    // What walk-rig.js needs to know.
    get state() {
      const turning = doing === 'turn'
      return {
        phase,
        settle,
        parted: settle ? phase - rest : 0,
        speed: turning ? 0 : facing * speed,
        gone: phase * STRIDE,
        // A turn goes round the foot that carries the weight, and shows, one after the other, the paintings
        // from behind: three quarters, the back, and three quarters to the other side.
        pivot: turning ? x - facing * OVER_FOOT : x,
        stands: turning ? -OVER_FOOT : 0,
        facing: turning && turned > 0.64 ? -facing : facing,
        view:
          !turning || turned < 0.08 || turned > 0.94 ? 0 : Math.abs(turned - 0.5) < 0.14 ? 2 : 1,
        whirl: turning ? Math.sin(Math.PI * turned) : 0
      }
    }
  }
}
