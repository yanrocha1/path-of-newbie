import { useRef, useState } from 'react'
import {
  ATLAS_PLAN_TEXT_LIMIT,
  readPlanText,
  type AtlasPlanProblem,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import { useText, type TextKey } from '../i18n/use-text'
import { changeAtlas } from './atlas-progress'

const PROBLEMS: Record<AtlasPlanProblem['code'], TextKey> = {
  unreadable: 'atlasUnreadable',
  'too-large': 'atlasTooLarge',
  empty: 'atlasEmptyPlan',
  'repeated-points': 'atlasRepeatedPoints',
  'not-connected': 'atlasNotConnected',
  'other-tree': 'atlasOtherTreePlan',
  'unknown-points': 'atlasUnknownPoints',
  'too-many-points': 'atlasTooManyPoints'
}

/** Brings a plan in from its text or its file. A wrong one changes nothing. */
export function AtlasPlanImport(props: { tree: AtlasTree; onDone: () => void }): React.JSX.Element {
  const { t } = useText()
  const [pasted, setPasted] = useState('')
  const [problem, setProblem] = useState<AtlasPlanProblem | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const read = (text: string): void => {
    const result = readPlanText(props.tree, text)
    if (result.ok) {
      changeAtlas(props.tree.id, { plan: result.plan, passed: [] })
      props.onDone()
    } else {
      setProblem(result.problem)
    }
  }
  const readFile = async (chosen: File | undefined): Promise<void> => {
    if (!chosen) {
      return
    }
    try {
      // A character takes up to four bytes; the exact limit is checked on the text.
      if (chosen.size > ATLAS_PLAN_TEXT_LIMIT * 4) {
        setProblem({ code: 'too-large' })
      } else {
        read(await chosen.text())
      }
    } catch (error) {
      console.error('[poe2] the plan file was not read', error)
      setProblem({ code: 'unreadable' })
    }
  }
  return (
    <form
      className="import"
      onSubmit={(event) => {
        event.preventDefault()
        read(pasted)
      }}
    >
      <p className="muted">{t('atlasImportHelp')}</p>
      <textarea
        rows={4}
        aria-label={t('atlasPlanText')}
        placeholder={t('atlasPlanText')}
        value={pasted}
        spellCheck={false}
        onChange={(event) => {
          setPasted(event.target.value)
          setProblem(null)
        }}
      />
      <div className="buttons">
        <button type="submit" className="primary" disabled={!pasted.trim()}>
          {t('atlasReadPlan')}
        </button>
        <button type="button" className="secondary" onClick={() => file.current?.click()}>
          {t('chooseFile')}
        </button>
        <input
          ref={file}
          type="file"
          hidden
          accept=".json,.txt"
          onChange={(event) => {
            void readFile(event.target.files?.[0])
            // The same file can be chosen again after it was fixed.
            event.target.value = ''
          }}
        />
      </div>
      <p role="status" className="loss">
        {problem ? t(PROBLEMS[problem.code], { n: 'count' in problem ? problem.count : 0 }) : null}
      </p>
    </form>
  )
}
