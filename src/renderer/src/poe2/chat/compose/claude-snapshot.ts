import { claudeListedModelLabel } from '../../../../../shared/agent-session/options/model-catalog/claude-model-list-probe'
import type {
  SessionOptionDescriptor,
  SessionOptionSelectChoice
} from '../../../../../shared/native-chat/input/native-chat-session-options'
import {
  claudeFamily,
  claudeVersionOf,
  followsNewest,
  isSameClaudeVersion,
  NO_CLAUDE_PICK,
  type ClaudeVersions
} from '../../../../../shared/poe2/claude-versions'

const LONG = '[1m]'
const familyName = (family: string): string => family.charAt(0).toUpperCase() + family.slice(1)
const versionName = (picked: string, version: string): string =>
  claudeListedModelLabel(picked.endsWith(LONG) ? `${version}${LONG}` : version)

/** What is in brackets is the window ("1M context"), and no version. */
const saysVersion = (label: string): boolean => /\d/.test(label.replace(/\(.*\)/, ''))

/** A name of Claude's that follows the newest version, still without the one it runs. */
export function waitsForVersion(
  choices: readonly SessionOptionSelectChoice[],
  picked: string
): boolean {
  const label = choices.find((choice) => choice.value === picked)?.label
  return label !== undefined && followsNewest(picked) && !saysVersion(label)
}

/** Beside a pinned version, its family: only that one brings the next version by itself. */
function withFamily(
  choices: readonly SessionOptionSelectChoice[],
  versionOf: (picked: string) => string | null
): SessionOptionSelectChoice[] {
  const offered = new Set(choices.map(({ value }) => value))
  return choices.flatMap((choice) => {
    const family = followsNewest(choice.value) ? null : claudeFamily(choice.value)
    if (!family || offered.has(family)) {
      return [choice]
    }
    offered.add(family)
    const version = versionOf(family)
    return version && isSameClaudeVersion(version, choice.value)
      ? [choice]
      : [{ value: family, label: familyName(family) }, choice]
  })
}

/** Claude's models by the versions it told they run. Only names change: what is sent is the same. */
export function claudeSnapshot(
  snapshot: SessionOptionDescriptor[],
  versions: ClaudeVersions | undefined,
  sessionId?: string
): SessionOptionDescriptor[] {
  const isFast = snapshot.find(({ id }) => id === 'fastMode')?.kind.currentValue === true
  const run = sessionId === undefined ? undefined : versions?.chats[sessionId]
  return snapshot.map((option) => {
    if (option.category !== 'model' || option.kind.type !== 'select') {
      return option
    }
    const { currentValue } = option.kind
    // This conversation's own last answer knows better than one of another.
    const versionOf = (picked: string): string | null =>
      run && run.picked === picked && run.isFast === isFast && currentValue === picked
        ? run.model
        : claudeVersionOf(versions, picked, isFast)
    const choices = withFamily(option.kind.choices, versionOf).map((choice) => {
      const version = saysVersion(choice.label) ? null : versionOf(choice.value)
      const named = version ? { ...choice, label: versionName(choice.value, version) } : choice
      // Beside a pinned version Orca folds the family away as an old model; here it is the newest.
      const { legacy, ...current } = named
      return legacy && followsNewest(choice.value) ? current : named
    })
    const usual = currentValue === undefined ? versionOf(NO_CLAUDE_PICK) : null
    return {
      ...option,
      kind: {
        ...option.kind,
        choices,
        ...(usual ? { placeholder: versionName(NO_CLAUDE_PICK, usual) } : {})
      }
    }
  })
}
