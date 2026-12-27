import {
  ATLAS_CLEAR,
  ATLAS_SURVIVAL,
  type AtlasBuildFit,
  type AtlasBuildProfile,
  type AtlasGoal,
  type AtlasTrait,
  type AtlasWhy
} from './atlas-build-types'

type Verdict =
  | { readonly suits: true; readonly why: readonly AtlasWhy[] }
  | { readonly suits: false; readonly out: { readonly rule: 'goal' | AtlasTrait } }
  | { readonly suits: null; readonly ask: AtlasTrait }

type Check = {
  readonly trait: AtlasTrait
  /** Null when the person did not say. */
  readonly why: AtlasWhy | null
  readonly suits: boolean
}

function checksOf(fit: AtlasBuildFit, profile: AtlasBuildProfile): readonly Check[] {
  const { damage, defence, clear, survival, company } = profile
  const enough = <T extends string>(scale: readonly T[], has: T | null, needs: T): boolean =>
    has !== null && scale.indexOf(has) >= scale.indexOf(needs)
  const checks: Check[] = []
  if (fit.damage) {
    const why = damage && { rule: 'damage' as const, value: damage }
    checks.push({ trait: 'damage', why, suits: damage !== null && fit.damage.includes(damage) })
  }
  if (fit.defence) {
    const why = defence && { rule: 'defence' as const, value: defence }
    checks.push({ trait: 'defence', why, suits: defence !== null && fit.defence.includes(defence) })
  }
  if (fit.clear) {
    const why = clear && { rule: 'clear' as const, value: clear }
    checks.push({ trait: 'clear', why, suits: enough(ATLAS_CLEAR, clear, fit.clear) })
  }
  if (fit.survival) {
    const why = survival && { rule: 'survival' as const, value: survival }
    const suits = enough(ATLAS_SURVIVAL, survival, fit.survival)
    checks.push({ trait: 'survival', why, suits })
  }
  if (fit.company) {
    const why = company && { rule: 'company' as const, value: company }
    checks.push({ trait: 'company', why, suits: company === fit.company })
  }
  return checks
}

/** Compares what the package says a stretch is for with what the person said. */
export function judge(
  fit: AtlasBuildFit,
  profile: AtlasBuildProfile,
  goals: readonly AtlasGoal[]
): Verdict {
  const goal = goals.find((one) => fit.goals.includes(one))
  if (!goal) {
    return { suits: false, out: { rule: 'goal' } }
  }
  const checks = checksOf(fit, profile)
  // A clear no wins over a missing answer: asking would change nothing.
  const no = checks.find(({ why, suits }) => why && !suits)
  if (no) {
    return { suits: false, out: { rule: no.trait } }
  }
  const missing = checks.find(({ why }) => !why)
  if (missing) {
    return { suits: null, ask: missing.trait }
  }
  return {
    suits: true,
    why: [{ rule: 'goal', value: goal }, ...checks.flatMap(({ why }) => why ?? [])]
  }
}

/** What the stretch asks of the person: the less, the earlier. */
export function demand({ clear, survival }: AtlasBuildFit): number {
  return (
    (clear ? ATLAS_CLEAR.indexOf(clear) : 0) + (survival ? ATLAS_SURVIVAL.indexOf(survival) : 0)
  )
}
