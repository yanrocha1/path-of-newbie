import { useId } from 'react'
import { Check, Lightbulb, MessageCircle, NotebookPen, Plus, SmilePlus, Tag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { cn } from '@/lib/class-names'
import {
  ABOUT_LIMIT,
  AGENT_STYLES,
  NAME_LIMIT,
  type AgentStyle
} from '../../../../../shared/poe2/player'
import { AgentFace, FACES } from '../../agent/AgentFace'
import { useAgent } from '../../agent/use-agent'
import { useText, type TextKey } from '../../i18n/use-text'
import { updatePreferences, usePoe2Preferences } from '../../preferences/preferences-store'
import { OptionRow, RowIcon } from '../rows'

const STYLES: Record<AgentStyle, { name: TextKey; sample: TextKey }> = {
  direct: { name: 'styleDirect', sample: 'styleDirectSample' },
  explain: { name: 'styleExplain', sample: 'styleExplainSample' },
  playful: { name: 'stylePlayful', sample: 'stylePlayfulSample' }
}
const STARTERS: readonly TextKey[] = ['aboutNew', 'aboutCheap', 'aboutSimple', 'aboutNoDeath']

const CHOICE =
  'relative cursor-pointer rounded-lg border outline-none transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring active:bg-accent'

function choiceTone(chosen: boolean): string {
  return chosen
    ? 'border-primary bg-accent text-foreground'
    : 'border-border bg-background/50 text-foreground/85 hover:border-muted-foreground hover:bg-accent/50'
}

function FacePicker(): React.JSX.Element {
  const { t } = useText()
  const face = usePoe2Preferences((state) => state.agentFace)
  const group = useId()
  return (
    <div
      role="radiogroup"
      aria-label={t('agentFace')}
      className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2"
    >
      {FACES.map(({ id, name }) => (
        <label
          key={id}
          className={cn(
            CHOICE,
            choiceTone(id === face),
            'flex flex-col items-center gap-1 px-1 pt-2.5 pb-1.5 text-xs'
          )}
        >
          <input
            type="radio"
            className="sr-only"
            name={group}
            checked={id === face}
            onChange={() => updatePreferences({ agentFace: id })}
          />
          <AgentFace face={id} size={56} />
          {t(name)}
          {id === face ? (
            <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3" strokeWidth={3} aria-hidden />
            </span>
          ) : null}
        </label>
      ))}
    </div>
  )
}

function StylePicker(): React.JSX.Element {
  const { t } = useText()
  const style = usePoe2Preferences((state) => state.agentStyle)
  const group = useId()
  return (
    <div
      role="radiogroup"
      aria-label={t('agentStyle')}
      className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-2"
    >
      {AGENT_STYLES.map((id) => (
        <label key={id} className={cn(CHOICE, choiceTone(id === style), 'flex flex-col px-3 py-2')}>
          <input
            type="radio"
            className="sr-only"
            name={group}
            checked={id === style}
            onChange={() => updatePreferences({ agentStyle: id })}
          />
          <span className="flex items-center justify-between text-sm font-medium">
            {t(STYLES[id].name)}
            {id === style ? <Check className="size-4 text-primary" aria-hidden /> : null}
          </span>
          <span className="mt-0.5 text-settings-detail text-muted-foreground">
            {t(STYLES[id].sample)}
          </span>
        </label>
      ))}
    </div>
  )
}

function AboutMe(): React.JSX.Element {
  const { t } = useText()
  const about = usePoe2Preferences((state) => state.aboutMe)
  const write = (text: string): void => updatePreferences({ aboutMe: text.slice(0, ABOUT_LIMIT) })
  return (
    <>
      <Textarea
        id="settings-about-me"
        rows={3}
        maxLength={ABOUT_LIMIT}
        className="resize-none select-text"
        placeholder={t('aboutMeExample')}
        value={about}
        onChange={(event) => write(event.target.value)}
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {STARTERS.filter((key) => !about.includes(t(key))).map((key) => (
          <Button
            key={key}
            variant="outline-strong"
            size="xs"
            onClick={() => write([about.trim(), t(key)].filter(Boolean).join(' '))}
          >
            <Plus />
            {t(key)}
          </Button>
        ))}
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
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
      <div className="flex items-center gap-4 rounded-xl border border-border bg-card px-5 py-3.5">
        <AgentFace face={agent.face} size={76} />
        <div className="min-w-0">
          <p className="text-lg font-semibold wrap-anywhere">{agent.name}</p>
          <p className="text-sm text-muted-foreground">{t(STYLES[agentStyle].sample)}</p>
        </div>
      </div>
      <SettingsGroup title={t('agentWho')}>
        <OptionRow
          icon={<RowIcon icon={SmilePlus} />}
          label={t('agentFace')}
          text={t('agentFaceText')}
          below
        >
          <FacePicker />
        </OptionRow>
        <OptionRow
          icon={<RowIcon icon={Tag} />}
          label={t('agentName')}
          htmlFor="settings-agent-name"
          text={t('agentNameText')}
        >
          <Input
            id="settings-agent-name"
            className="h-8 w-56 select-text"
            maxLength={NAME_LIMIT}
            placeholder={t('agentNameExample')}
            value={agentName}
            onChange={(event) => updatePreferences({ agentName: event.target.value })}
          />
        </OptionRow>
        <OptionRow icon={<RowIcon icon={MessageCircle} />} label={t('agentStyle')} below>
          <StylePicker />
        </OptionRow>
        <OptionRow
          icon={<RowIcon icon={Lightbulb} />}
          label={t('suggestNext')}
          htmlFor="settings-suggest-next"
          text={t('suggestNextText')}
        >
          <Switch
            id="settings-suggest-next"
            checked={suggestsNext}
            onCheckedChange={(next) => updatePreferences({ suggestsNext: next })}
          />
        </OptionRow>
      </SettingsGroup>
      <SettingsGroup title={t('aboutMeTitle')}>
        <OptionRow
          icon={<RowIcon icon={NotebookPen} />}
          label={t('aboutMe')}
          htmlFor="settings-about-me"
          text={t('aboutMeText')}
          below
        >
          <AboutMe />
        </OptionRow>
      </SettingsGroup>
      <p className="-mt-3 text-settings-detail text-muted-foreground">{t('agentNote')}</p>
    </>
  )
}
