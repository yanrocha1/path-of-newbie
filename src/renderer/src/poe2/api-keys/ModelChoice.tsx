import { useEffect, useId, useMemo, useState } from 'react'
import type { SessionOptionSelectChoice } from '../../../../shared/native-chat/input/native-chat-session-options'
import { keyModels, searchKeyModels } from '../../../../shared/poe2/api-keys/key-models'
import type { KeyProviderId } from '../../../../shared/poe2/api-keys/providers'
import type { AiEntry } from '../ai/ai-registry'
import { lookForModels, modelListKey, useModelLists } from '../chat/model-lists'
import { useText } from '../i18n/use-text'
import { rememberAiOption } from '../preferences/preferences-store'
import { choicesIn } from './key-test-run'
import { modelName } from './key-words'

/** The few that serve well, from the list OpenCode gave. Nothing comes picked: the person pays. */
export function ModelChoice(props: {
  ai: AiEntry
  provider: KeyProviderId
  picked: string | undefined
}): React.JSX.Element | null {
  const { t } = useText()
  const { ai, provider, picked } = props
  const group = useId()
  const [typed, setTyped] = useState('')
  const list = useModelLists((lists) => lists[modelListKey(ai, provider)])
  const isUnread = list === undefined
  useEffect(() => {
    if (isUnread) {
      void lookForModels(ai, provider)
    }
  }, [ai, isUnread, provider])
  const choices = useMemo(() => (list ? choicesIn(ai, provider) : []), [ai, list, provider])
  if (choices.length === 0) {
    return list?.state === 'looking' ? <p role="status">{t('keyReading')}</p> : null
  }
  const { short, suggested } = keyModels(provider, choices, picked)
  const found = searchKeyModels(provider, choices, typed)
  const row = (choice: SessionOptionSelectChoice): React.JSX.Element => (
    <label key={choice.value}>
      <input
        type="radio"
        name={group}
        checked={choice.value === picked}
        onChange={() => rememberAiOption(ai.id, 'model', choice.value)}
      />
      <span>{modelName(choice.label)}</span>
      {choice.value === suggested ? <small>{t('keySuggested')}</small> : null}
    </label>
  )
  return (
    <fieldset className="key-models">
      <legend>{t('keyModel')}</legend>
      <p>{t('keyModelPays')}</p>
      <div>{short.map(row)}</div>
      {provider === 'openrouter' ? (
        <>
          <label className="key-search">
            {t('keySearch')}
            <input
              type="search"
              spellCheck={false}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </label>
          {found.length > 0 ? (
            <div className="key-found">
              {found.filter((choice) => !short.includes(choice)).map(row)}
            </div>
          ) : typed.trim() ? (
            <p role="status">{t('keySearchNone')}</p>
          ) : null}
        </>
      ) : null}
    </fieldset>
  )
}
