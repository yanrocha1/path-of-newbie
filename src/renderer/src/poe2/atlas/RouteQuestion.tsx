import { useState } from 'react'
import { NativeChatQuestionCard } from '@/components/native-chat/prompts/NativeChatQuestionCard'
import { atlasWithin } from '../../../../shared/poe2/atlas'
import { useText } from '../i18n/use-text'
import { QuestionOverField } from '../chat/next-prompt'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useShownChat } from '../windows/shown-chat'
import '../styles/poe2-route-offer.css'
import { useAtlasData } from './atlas-data'
import { useCampaign } from './campaign'
import { asksWithoutMechanic, forWhom } from './route-words'

type Option = { readonly label: string; readonly description: string; readonly say: string | null }

/** Buttons for the first question of a route, from the app: they are there with any AI. */
export function RouteQuestion({ onAsk }: { onAsk: (text: string) => void }) {
  const { t } = useText()
  const both = useAtlasData((state) => state.both)
  const atlas = useAtlasData((state) => state.atlas)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const isOver = useCampaign(({ answer }) => answer === 'done')
  const { status, question, answer, problem } = useShownChat()
  const [pickingFor, setPickingFor] = useState<string | null>(null)
  const isAsked =
    status === 'idle' &&
    problem === null &&
    question !== null &&
    // The answer asks something back, and brings no route.
    answer?.trimEnd().endsWith('?') === true
  if (!isAsked || !isOver || !both || !atlas) {
    return null
  }
  const youMake = t('atlasSayYouMake')
  if (question === youMake || !asksWithoutMechanic(question, both)) {
    return null
  }
  const isPicking = pickingFor === answer
  const options: readonly Option[] = isPicking
    ? atlasWithin(atlas, spoilers)
        .filter(({ kind, name }) => kind === 'mechanic' && name)
        .map((tree) => {
          const line = forWhom(tree)
          return {
            label: tree.name,
            description: line ? t(line) : '',
            say: t('atlasSayMechanic', { name: tree.name })
          }
        })
    : [
        { label: t('atlasIChoose'), description: '', say: null },
        { label: t('atlasYouMake'), description: '', say: youMake }
      ]
  const pick = (index: number | undefined): void => {
    const picked = index === undefined ? undefined : options[index]
    if (picked?.say) {
      onAsk(picked.say)
    } else if (picked) {
      setPickingFor(answer ?? null)
    }
  }
  return (
    <div className="route-question">
      <QuestionOverField />
      <NativeChatQuestionCard
        key={isPicking ? 'mechanic' : 'who'}
        prompt={{
          questions: [
            {
              question: t('atlasWhichFirst'),
              header: t('atlas'),
              multiSelect: false,
              options: options.map(({ label, description }) => ({ label, description }))
            }
          ]
        }}
        allowOther={false}
        // One click is the answer: there is nothing else to send with it.
        draft={{ selections: [[]], otherText: [''], onChange: ([chosen]) => pick(chosen?.[0]) }}
        onAnswer={([chosen]) => pick(chosen?.indices[0])}
      />
    </div>
  )
}
