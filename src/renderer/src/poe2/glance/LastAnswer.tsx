import type { GlanceSnapshot, GlanceView } from '../../../../shared/poe2/windows/glance'
import type { Poe2Texts } from '../i18n/texts'
import { Icon } from '../shell/Icon'
import { isAiProblem, sayProblem } from './ai-problem'
import { Answer } from './Answer'
import { act, Notice } from './MiniNotice'

/** What the AI said last, why it may not be whole, and the step that follows. */
export function LastAnswer(props: {
  snapshot: GlanceSnapshot
  question: GlanceView['question']
  texts: Poe2Texts
}): React.JSX.Element {
  const { snapshot, texts } = props
  const { t } = texts
  const { status, question, answer, problem } = snapshot.chat
  const answering = status === 'answering'
  // Said once: beside the field when the question was asked here.
  const saidBelow = isAiProblem(props.question.state) && !props.question.elsewhere
  const unanswered = saidBelow ? null : problem
  return (
    <>
      {answer ? (
        <Answer text={answer} question={question} />
      ) : (
        <p className="quiet">
          {answering ? question : status === 'idle' && !problem ? t('winNoAnswerText') : null}
        </p>
      )}
      {unanswered ? (
        <Notice
          kind="problem"
          role="status"
          words={sayProblem(texts, 'winLastNotAnswered', unanswered)}
        />
      ) : null}
      {snapshot.build === 'choose' ? (
        <button type="button" className="next" onClick={() => act({ name: 'open-app' })}>
          <Icon name="alert" size={17} />
          {t('winBuildChoose')}
        </button>
      ) : snapshot.build === 'updated' ? (
        <p className="next" role="status">
          <Icon name="accept" size={17} />
          {t('winBuildUpdated')}
        </p>
      ) : null}
      {status === 'needs-you' ? (
        <button type="button" className="next" onClick={() => act({ name: 'open-app' })}>
          <Icon name="alert" size={17} />
          {t('winNeedsYou')}
        </button>
      ) : snapshot.nextStep && !answering ? (
        <p className="next">
          <Icon name="arrow" size={17} />
          <span>
            <b>{t('winNextStep')}:</b> {snapshot.nextStep}
          </span>
        </p>
      ) : null}
    </>
  )
}
