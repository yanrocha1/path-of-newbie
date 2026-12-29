import { withoutCampaignNames } from '../../../../shared/poe2/leveling'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Pick } from '../system/Pick'
import { useBuild } from './current-build'

const OURS = /^Level (\d+)-(\d+)$/

/** Chooses among the file's own sets; with a single one there is nothing to choose. */
export function SetPicker(props: {
  label: string
  value: string
  sets: readonly { id: string; title: string }[]
  onChange: (id: string) => void
}): React.JSX.Element | null {
  const { t } = useText()
  // The game's planner gives no names to its stages: these are ours, so they are translated.
  const isOurs = useBuild((state) => state.build?.source.kind === 'planner')
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const titleOf = ({ title }: { title: string }): string => {
    const [, n, to] = (isOurs && OURS.exec(title)) || []
    if (!n || !to) {
      return spoilers ? title : withoutCampaignNames(title)
    }
    return n === to ? t('phaseLevel', { n }) : t('phaseLevels', { n, to })
  }
  if (props.sets.length < 2) {
    return null
  }
  return (
    <Pick
      label={props.label}
      value={props.value}
      options={props.sets.map((set) => ({ value: set.id, name: titleOf(set) }))}
      onChange={props.onChange}
    />
  )
}
