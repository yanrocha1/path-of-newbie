import { buildName } from '../../../../shared/poe2/build/build-name'
import { useAgent } from '../agent/use-agent'
import { useBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { keptName } from '../build/kept-words'
import { useLastCopied } from '../copied-item/last-copied'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Block } from '../system/Block'
import { changeDraft, takesItem, useReportDraft } from './report-draft'
import { REPORT_TEXT } from './report-words'

type Part = 'facts' | 'item' | 'build' | 'conversation'

/** What goes with the words, each by the person's own tick. What the app does not have is not here. */
export function ReportAlong({ see }: { see: React.ReactNode }): React.JSX.Element {
  const text = useText()
  const { l } = text
  const draft = useReportDraft()
  const { name: bot } = useAgent()
  const isWithoutAi = usePoe2Preferences((state) => state.aiLater)
  const item = useLastCopied(({ card }) => card)
  const build = useBuild((state) => state.build)
  const label = useKeptBuilds(({ kept }) => kept.find(({ current }) => current)?.label)
  const ticked: Record<Part, boolean> = {
    facts: draft.facts,
    item: takesItem(draft),
    build: draft.build,
    conversation: draft.conversation
  }
  const row = (part: Part, aside: React.ReactNode): React.JSX.Element => (
    <li className="po-row">
      <div>
        <label>
          <input
            type="checkbox"
            checked={ticked[part]}
            onChange={(event) => changeDraft({ [part]: event.target.checked })}
          />
          {l(REPORT_TEXT[part])}
        </label>
        <span className="po-row-aside">{aside}</span>
      </div>
    </li>
  )
  return (
    <Block title={l(REPORT_TEXT.along)} className="along">
      <ul className="po-rows">
        {row('facts', see)}
        {item ? row('item', item.head.name ?? item.head.base) : null}
        {build
          ? row('build', keptName(text, { label: label ?? '', name: buildName(build) }))
          : null}
        {isWithoutAi ? null : row('conversation', bot)}
      </ul>
    </Block>
  )
}
