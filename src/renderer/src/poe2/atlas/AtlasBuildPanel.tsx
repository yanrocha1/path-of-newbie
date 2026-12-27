import { useMemo } from 'react'
import {
  ATLAS_CLEAR,
  ATLAS_COMPANY,
  ATLAS_DAMAGE,
  ATLAS_DEFENCE,
  ATLAS_GOALS,
  ATLAS_SURVIVAL,
  ATLAS_TRAITS,
  partWithin,
  pointsUsed,
  routeForBuild,
  textWithin,
  type AtlasBuildRoute,
  type AtlasGoal,
  type AtlasPlan,
  type AtlasSegment,
  type AtlasTrait,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useCalculated } from '../build/calculated'
import { useShownCharacter } from '../build/shown-character'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { RuledTitle } from '../screens/Panel'
import { answerAtlas, useAtlasAnswers } from './atlas-answers'
import { GOAL_WORDS, TRAIT_NAMES, TRAIT_WORDS, useLeftOutWords, useWhyWords } from './use-why-words'

const TRAITS = {
  damage: ATLAS_DAMAGE,
  defence: ATLAS_DEFENCE,
  clear: ATLAS_CLEAR,
  survival: ATLAS_SURVIVAL,
  company: ATLAS_COMPANY
} as const

/** The build's own numbers beside each question. They help to answer; they never answer. */
function useBuildFacts(): Partial<Record<AtlasTrait, string>> {
  const { t, n } = useText()
  const character = useShownCharacter()
  const defences = useCalculated((state) => state.stats?.defences)
  if (!character || character.example) {
    return {}
  }
  const { stats, more } = character
  const said = (label: TextKey, value: number | null | undefined): readonly string[] =>
    value == null || !Number.isFinite(value) ? [] : [`${t(label)} ${n(Math.round(value))}`]
  const facts = {
    defence: [
      ...said('atlasArmour', more ? defences?.armour : null),
      ...said('atlasEvasion', more ? defences?.evasion : null),
      ...said('atlasShield', stats.shield)
    ],
    clear: said('damage', stats.damage),
    survival: said('atlasEffectiveLife', more?.effectiveLife)
  }
  return Object.fromEntries(
    Object.entries(facts).flatMap(([trait, all]) =>
      all.length > 0 ? [[trait, t('atlasFromYourBuild', { fact: all.join(' · ') })]] : []
    )
  )
}

function Question<T extends string>(props: {
  label: string
  hint?: string
  options: readonly { value: T; label: string }[]
  isChosen: (value: T) => boolean
  onPress: (value: T) => void
}): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label} className="atlas-question">
      <h2>{props.label}</h2>
      {props.hint ? <p className="muted">{props.hint}</p> : null}
      <div className="atlas-chips">
        {props.options.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={props.isChosen(value)}
            onClick={() => props.onPress(value)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

function MadeRoute(props: { tree: AtlasTree; made: AtlasBuildRoute }): React.JSX.Element {
  const { t } = useText()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const whyWords = useWhyWords()
  const { tree, made } = props
  return (
    <>
      <RuledTitle>{t('atlasBuildPlanName')}</RuledTitle>
      {made.plan ? (
        <>
          <ol className="atlas-made">
            {made.plan.parts.map((whole, index) => {
              const part = partWithin(whole, spoilers)
              const points = whole.steps.map(({ point }) => point)
              return (
                <li key={points[0]}>
                  <b>{part.title || t('atlasPart', { n: index + 1 })}</b>
                  <small>
                    {whyWords(part.why)} · {t('atlasCosts', { n: pointsUsed(tree, points) })}
                  </small>
                </li>
              )
            })}
          </ol>
          <p className="muted">{t('atlasOrderNote')}</p>
        </>
      ) : (
        <p>{t('atlasNothingFits')}</p>
      )}
      {made.over > 0 ? (
        <p className="loss">{t('atlasOver', { n: made.over })}</p>
      ) : (
        <p className="muted">{t('atlasSpare', { n: made.spare })}</p>
      )}
    </>
  )
}

/** What the rules left out, and what they cannot tell. */
function StayedOut({ made }: { made: AtlasBuildRoute }): React.JSX.Element {
  const { t } = useText()
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const leftOutWords = useLeftOutWords()
  const titleOf = ({ title }: AtlasSegment): string =>
    textWithin(title, spoilers) || t('atlasHiddenPart')
  return (
    <>
      {made.open.length > 0 ? (
        <>
          <RuledTitle>{t('atlasOpen')}</RuledTitle>
          <p className="muted">{t('atlasOpenNote')}</p>
          <ul className="atlas-made">
            {made.open.map(({ segment, ask }) => (
              <li key={segment.id}>
                <b>{titleOf(segment)}</b>
                <small>
                  {ask ? t('atlasOpenAsk', { question: t(TRAIT_NAMES[ask]) }) : t('atlasOpenNone')}
                </small>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {made.left.length > 0 ? (
        <>
          <RuledTitle>{t('atlasLeftOut')}</RuledTitle>
          <ul className="atlas-made">
            {made.left.map(({ segment, why }) => (
              <li key={segment.id}>
                <b>{titleOf(segment)}</b>
                <small>{leftOutWords(why)}</small>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  )
}

type Now = Parameters<typeof routeForBuild>[4]

/** The goals some stretch of this tree is for: without any, there is nothing to ask. */
function goalsHere(tree: AtlasTree, segments: readonly AtlasSegment[]): readonly AtlasGoal[] {
  return ATLAS_GOALS.filter((goal) =>
    segments.some((segment) => segment.tree === tree.id && segment.fit?.goals.includes(goal))
  )
}

/** The route the rules make out of the answers; null while the person has a goal to pick. It is
 *  worked out only while its panel is `open`. */
export function useBuildRoute(
  tree: AtlasTree,
  segments: readonly AtlasSegment[],
  { placed, options }: Now,
  open: boolean
): AtlasBuildRoute | null {
  const { profile, goals } = useAtlasAnswers()
  return useMemo(() => {
    if (!open) {
      return null
    }
    const known = goalsHere(tree, segments)
    const wanted = goals.filter((goal) => known.includes(goal))
    return wanted.length > 0 || known.length === 0
      ? routeForBuild(tree, segments, profile, wanted, { placed, options })
      : null
  }, [open, tree, segments, profile, goals, placed, options])
}

/** Asks about the build and the goals, and shows what the rules make out of the answers. */
export function AtlasBuildPanel(props: {
  tree: AtlasTree
  segments: readonly AtlasSegment[]
  made: AtlasBuildRoute | null
  onUse: (plan: AtlasPlan) => void
  onCancel: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { tree, segments, made } = props
  const { profile, goals } = useAtlasAnswers()
  const facts = useBuildFacts()
  const here = segments.filter((segment) => segment.tree === tree.id)
  // Only what some stretch depends on is worth asking.
  const asked = ATLAS_TRAITS.filter((trait) => here.some(({ fit }) => fit?.[trait] !== undefined))
  const wanted = goalsHere(tree, segments)
  const canTell = wanted.length > 0
  const plan = made?.plan ?? null
  const toggleGoal = (goal: AtlasGoal): void =>
    answerAtlas({
      profile,
      goals: goals.includes(goal) ? goals.filter((one) => one !== goal) : [...goals, goal]
    })
  const toggleTrait = (trait: AtlasTrait, value: string): void => {
    const next = { ...profile, [trait]: profile[trait] === value ? null : value }
    answerAtlas({ profile: next, goals })
  }
  return (
    <div className="atlas-build">
      <RuledTitle>{t('atlasFromBuild')}</RuledTitle>
      <p className="muted">{t(canTell ? 'atlasBuildHelp' : 'atlasNoFit')}</p>
      {canTell ? (
        <Question
          label={t('atlasAskGoals')}
          hint={t('atlasGoalOrder')}
          options={wanted.map((goal) => {
            const rank = goals.filter((one) => wanted.includes(one)).indexOf(goal)
            return {
              value: goal,
              label: `${rank === -1 ? '' : `${rank + 1}. `}${t(GOAL_WORDS[goal])}`
            }
          })}
          isChosen={(goal) => goals.includes(goal)}
          onPress={toggleGoal}
        />
      ) : null}
      {asked.map((trait) => {
        const words: Readonly<Record<string, TextKey>> = TRAIT_WORDS[trait]
        return (
          <Question
            key={trait}
            label={t(TRAIT_NAMES[trait])}
            hint={facts[trait]}
            options={TRAITS[trait].flatMap((value: string) => {
              const key = words[value]
              return key ? [{ value, label: t(key) }] : []
            })}
            isChosen={(value) => profile[trait] === value}
            onPress={(value) => toggleTrait(trait, value)}
          />
        )
      })}
      {made ? null : <p role="status">{t('atlasPickGoal')}</p>}
      {made && canTell ? <MadeRoute tree={tree} made={made} /> : null}
      <div className="buttons">
        {canTell ? (
          <button
            type="button"
            className="primary"
            disabled={!plan}
            onClick={() => (plan ? props.onUse(plan) : undefined)}
          >
            {t('atlasUseRoute')}
          </button>
        ) : null}
        <button type="button" className="quiet" onClick={props.onCancel}>
          {t(canTell ? 'cancel' : 'atlasBack')}
        </button>
      </div>
      {made ? <StayedOut made={made} /> : null}
    </div>
  )
}
