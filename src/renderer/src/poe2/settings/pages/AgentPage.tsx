import { useId } from 'react'
import { Lightbulb, MessageCircle, NotebookPen, SmilePlus, Tag } from 'lucide-react'
import {
  ABOUT_LIMIT,
  AGENT_STYLES,
  NAME_LIMIT,
  type AgentStyle
} from '../../../../../shared/poe2/player'
import { BOT_OF_FACE } from '../../agent/bot-look'
import { BotPicker } from '../../agent/BotPicker'
import { useAgent } from '../../agent/use-agent'
import { useText, type TextKey } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { Bot } from '../../system/Bot'
import { Button } from '../../system/Button'
import { Field } from '../../system/Field'
import { LongField } from '../../system/LongField'
import { SettingGroup, SettingOption, SettingRow } from '../../system/Settings'

const STYLES: Record<AgentStyle, { name: TextKey; sample: TextKey }> = {
  direct: { name: 'styleDirect', sample: 'styleDirectSample' },
  explain: { name: 'styleExplain', sample: 'styleExplainSample' },
  playful: { name: 'stylePlayful', sample: 'stylePlayfulSample' }
}
const STARTERS: readonly TextKey[] = ['aboutNew', 'aboutCheap', 'aboutSimple', 'aboutNoDeath']

function StylePicker(): React.JSX.Element {
  const { t } = useText()
  const style = usePoe2Preferences((state) => state.agentStyle)
  const group = useId()
  return (
    <SettingGroup title={t('agentStyle')}>
      <div role="radiogroup" aria-label={t('agentStyle')}>
        {AGENT_STYLES.map((id) => (
          <SettingOption
            key={id}
            group={group}
            symbol={MessageCircle}
            name={t(STYLES[id].name)}
            text={t(STYLES[id].sample)}
            checked={id === style}
            onPick={() => updatePreferences({ agentStyle: id })}
          />
        ))}
      </div>
    </SettingGroup>
  )
}

function AboutMe(): React.JSX.Element {
  const { t } = useText()
  const about = usePoe2Preferences((state) => state.aboutMe)
  const write = (text: string): void => updatePreferences({ aboutMe: text.slice(0, ABOUT_LIMIT) })
  return (
    <>
      <LongField
        label={t('aboutMe')}
        labelHidden
        maxLength={ABOUT_LIMIT}
        placeholder={t('aboutMeExample')}
        value={about}
        onChange={(event) => write(event.target.value)}
      />
      <div className="settings-starters">
        {STARTERS.filter((key) => !about.includes(t(key))).map((key) => (
          <Button
            key={key}
            symbol="new"
            onClick={() => write([about.trim(), t(key)].filter(Boolean).join(' '))}
          >
            {t(key)}
          </Button>
        ))}
        <span>
          {about.length} / {ABOUT_LIMIT}
        </span>
      </div>
    </>
  )
}

export function AgentPage(): React.JSX.Element {
  const { t } = useText()
  const agent = useAgent()
  const { agentName, agentStyle, suggestsNext } = usePoe2Preferences()
  return (
    <>
      <div className="settings-bot">
        <Bot look={BOT_OF_FACE[agent.face]} silent />
        <div>
          <h3>{agent.name}</h3>
          <p>{t(STYLES[agentStyle].sample)}</p>
        </div>
      </div>
      <SettingGroup title={t('agentWho')}>
        <SettingRow
          symbol={SmilePlus}
          name={t('agentFace')}
          text={t('agentFaceText')}
          below={
            <BotPicker
              value={agent.face}
              onPick={(agentFace) => updatePreferences({ agentFace })}
            />
          }
        />
        <SettingRow symbol={Tag} name={t('agentName')} text={t('agentNameText')}>
          <Field
            label={t('agentName')}
            labelHidden
            maxLength={NAME_LIMIT}
            placeholder={t('agentNameExample')}
            value={agentName}
            onChange={(event) => updatePreferences({ agentName: event.target.value })}
          />
        </SettingRow>
        <SettingRow
          symbol={Lightbulb}
          name={t('suggestNext')}
          text={t('suggestNextText')}
          on={suggestsNext}
          onChange={(next) => updatePreferences({ suggestsNext: next })}
        />
      </SettingGroup>
      <StylePicker />
      <SettingGroup title={t('aboutMeTitle')}>
        <SettingRow
          symbol={NotebookPen}
          name={t('aboutMe')}
          text={t('aboutMeText')}
          below={<AboutMe />}
        />
      </SettingGroup>
      <p className="settings-foot">{t('agentNote')}</p>
    </>
  )
}
