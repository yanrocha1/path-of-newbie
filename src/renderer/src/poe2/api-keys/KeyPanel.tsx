import { useId, useState } from 'react'
import {
  KEY_PROVIDER_FACTS,
  KEY_PROVIDERS,
  providerOfModel,
  type KeyProviderId
} from '../../../../shared/poe2/api-keys/providers'
import type { AiEntry } from '../ai/ai-registry'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { openOutside } from '../screens/open-outside'
import { Icon } from '../shell/Icon'
import { useApiKeysRead } from './api-keys-store'
import { DATA_WORDS, modelName, SAVE_WORDS, TEST_WORDS } from './key-words'
import {
  eraseKept,
  forgetRun,
  keepAndTest,
  putInUse,
  testKept,
  useKeyRun,
  type KeyRun
} from './key-test-run'
import { ModelChoice } from './ModelChoice'
import '../styles/poe2-api-keys.css'

const isBusy = ({ is }: KeyRun): boolean => is === 'saving' || is === 'reading' || is === 'testing'

/** How the test goes, in one line. */
function RunLine({ run, provider }: { run: KeyRun; provider: KeyProviderId }) {
  const { t } = useText()
  const company = KEY_PROVIDER_FACTS[provider].name
  switch (run.is) {
    case 'rest':
      return null
    case 'saving':
    case 'reading':
      return <p role="status">{t('keyReading')}</p>
    case 'testing':
      return <p role="status">{t('keyTesting', { model: modelName(run.model) })}</p>
    case 'refused':
      return (
        <p className="loss" role="alert">
          {t(SAVE_WORDS[run.reason])}
        </p>
      )
    case 'noList':
      return (
        <p className="loss" role="alert">
          {t('keyNoList')}
        </p>
      )
    case 'tested':
      return run.result === 'works' ? (
        <p className="key-works" role="status">
          <Icon name="accept" size={20} />
          {t('keyWorks', { model: modelName(run.model) })}
        </p>
      ) : (
        <p className="loss" role="alert">
          {t(TEST_WORDS[run.result], { company })}
        </p>
      )
  }
}

function KeyField(props: {
  ai: AiEntry
  provider: KeyProviderId
  run: KeyRun
  /** Unset without a key to go back to. */
  onBack?: () => void
  onKept: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai, provider, run } = props
  const [key, setKey] = useState('')
  const send = async (): Promise<void> => {
    if (await keepAndTest(ai, provider, key)) {
      setKey('')
      props.onKept()
    }
  }
  return (
    <form
      className="code-field"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <label>
        {t('keyPaste')}
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={key}
          onChange={(event) => {
            setKey(event.target.value)
            forgetRun(provider)
          }}
        />
      </label>
      <button type="submit" className="primary" disabled={!key.trim() || isBusy(run)}>
        {t('keyTest')}
      </button>
      {props.onBack ? (
        <button type="button" className="quiet" onClick={props.onBack}>
          {t('keyBack')}
        </button>
      ) : null}
      <p className="fine-print">{t('keyTestSays')}</p>
    </form>
  )
}

function KeptKey(props: {
  ai: AiEntry
  provider: KeyProviderId
  four: string
  active: boolean
  run: KeyRun
  onChange: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai, provider, run } = props
  const [isErasing, setErasing] = useState(false)
  return (
    <div className="key-kept">
      <p>
        <Icon name="locked" size={18} />
        {t('keyKept', { four: props.four })}
      </p>
      <div className="buttons">
        {isErasing ? (
          <>
            <button type="button" className="secondary" autoFocus onClick={() => setErasing(false)}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="secondary is-loss"
              onClick={() => void eraseKept(provider)}
            >
              {t('keyEraseSure')}
            </button>
          </>
        ) : (
          <>
            {props.active ? (
              <button
                type="button"
                className="secondary"
                disabled={isBusy(run)}
                onClick={() => void testKept(ai, provider)}
              >
                {t(run.is === 'rest' ? 'keyTest' : 'keyTestAgain')}
              </button>
            ) : (
              <button type="button" className="primary" onClick={() => void putInUse(ai, provider)}>
                {t('keyUse')}
              </button>
            )}
            <button type="button" className="secondary" onClick={props.onChange}>
              {t('keyChange')}
            </button>
            <button type="button" className="secondary" onClick={() => setErasing(true)}>
              {t('keyErase')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** The whole way of a key, in the first run, beside the conversation and in the settings: whose it is,
 *  the key, one test and the model the person picks. */
export function KeyPanel({ ai }: { ai: AiEntry }): React.JSX.Element {
  const { t } = useText()
  const group = useId()
  const keys = useApiKeysRead()
  const [looking, setLooking] = useState<KeyProviderId | null>(null)
  const [isChanging, setChanging] = useState(false)
  const picked = usePoe2Preferences((state) => state.aiOptions[ai.id]?.model)
  const provider = looking ?? keys?.active ?? null
  const run = useKeyRun(provider ?? 'deepseek')
  const kept = keys?.keys.find((each) => each.provider === provider)
  const active = provider !== null && keys?.active === provider
  const isRefused = run.is === 'tested' && run.result !== 'works' && run.result !== 'noModel'
  const facts = provider && KEY_PROVIDER_FACTS[provider]
  if (keys && !keys.canKeep) {
    return (
      <p className="loss" role="alert">
        {t('keyCannotLock')}
      </p>
    )
  }
  return (
    <div className="key-panel">
      <fieldset>
        <legend>{t('keyWhose')}</legend>
        <div className="key-whose">
          {KEY_PROVIDERS.map((id) => {
            const saved = keys?.keys.find((each) => each.provider === id)
            return (
              <label key={id}>
                <input
                  type="radio"
                  name={group}
                  checked={id === provider}
                  onChange={() => {
                    setLooking(id)
                    setChanging(false)
                  }}
                />
                <b>{KEY_PROVIDER_FACTS[id].name}</b>
                {saved ? <small>{t('keyKeptShort', { four: saved.lastFour })}</small> : null}
              </label>
            )
          })}
        </div>
      </fieldset>
      {provider && facts ? (
        <>
          {kept && !isChanging ? (
            <KeptKey
              key={provider}
              ai={ai}
              provider={provider}
              four={kept.lastFour}
              active={active}
              run={run}
              onChange={() => {
                forgetRun(provider)
                setChanging(true)
              }}
            />
          ) : (
            <>
              <button type="button" className="action" onClick={() => openOutside(facts.keyPage)}>
                <Icon name="openOutside" size={17} />
                {t('keyMake')}
              </button>
              <KeyField
                key={provider}
                ai={ai}
                provider={provider}
                run={run}
                onBack={kept ? () => setChanging(false) : undefined}
                onKept={() => setChanging(false)}
              />
            </>
          )}
          <RunLine run={run} provider={provider} />
          {kept && active && !isChanging && !isBusy(run) && !isRefused ? (
            <ModelChoice
              ai={ai}
              provider={provider}
              picked={providerOfModel(picked) === provider ? picked : undefined}
            />
          ) : null}
          <div className="key-data">
            <p className="fine-print">{t(DATA_WORDS[provider])}</p>
            {facts.dataPage ? (
              <button
                type="button"
                className="action"
                onClick={() => facts.dataPage && openOutside(facts.dataPage)}
              >
                <Icon name="openOutside" size={17} />
                {t('keyDataLink')}
              </button>
            ) : null}
          </div>
        </>
      ) : null}
      <details className="fine-print">
        <summary>{t('keySafeTitle')}</summary>
        <p>{t('keySafe')}</p>
        <p>{t('keySafeLimit')}</p>
      </details>
    </div>
  )
}
