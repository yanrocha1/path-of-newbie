import { withoutAnswerBlocks } from '../../../../shared/poe2/answer-blocks'
import { withoutAtlasBlock } from '../../../../shared/poe2/atlas/atlas-block'
import { withoutMarks } from '../../../../shared/poe2/read-marks'
import { shortenedForReport, type Poe2ReportMessage } from '../../../../shared/poe2/report'

/** A message as the screen shows it: the block of Atlas steps can say what its card hides. */
export function shownForReport(
  from: Poe2ReportMessage['from'],
  written: string,
  /** The answer was interrupted. */
  stopped = false
): Poe2ReportMessage[] {
  const text = (
    from === 'ai' ? withoutMarks(withoutAnswerBlocks(written, stopped)) : withoutAtlasBlock(written)
  ).trim()
  return text ? [{ from, text: shortenedForReport(text) }] : []
}
