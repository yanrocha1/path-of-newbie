import {
  REPORT_AIS,
  REPORT_LIMITS,
  REPORT_SCREENS,
  type Poe2ReportMessage,
  type Poe2ReportRequest,
  type Poe2ReportToSave,
  type Poe2ReportToSend
} from '../../../shared/poe2/report'
import { isItemText } from '../../../shared/poe2/copied-item/item-text'
import { isReportNumber, REPORT_KINDS } from '../../../shared/poe2/report/sent-report'

const FIELDS: readonly (keyof Poe2ReportRequest)[] = [
  'kind',
  'happened',
  'screen',
  'language',
  'ai',
  'errors',
  'includeFacts',
  'item',
  'includeBuild',
  'conversation',
  'images'
]

/** A plain object with these fields and no other. */
function hasExactly(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const keys = Reflect.ownKeys(value)
  return keys.length === fields.length && fields.every((field) => Object.hasOwn(value, field))
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= REPORT_LIMITS.text
}

function isListOf<T>(
  value: unknown,
  limit: number,
  accepts: (entry: unknown) => entry is T
): value is T[] {
  // Array.from also visits the holes, which `every` skips.
  return Array.isArray(value) && value.length <= limit && Array.from(value).every(accepts)
}

function isMessage(value: unknown): value is Poe2ReportMessage {
  return (
    hasExactly(value, ['from', 'text']) &&
    (value.from === 'person' || value.from === 'ai') &&
    isText(value.text)
  )
}

function isImage(value: unknown): value is Uint8Array {
  return (
    value instanceof Uint8Array &&
    value.byteLength > 0 &&
    value.byteLength <= REPORT_LIMITS.imageBytes
  )
}

/** The window may be showing text from anywhere, so anything unexpected refuses the whole request. */
export function isReportRequest(value: unknown): value is Poe2ReportRequest {
  return (
    hasExactly(value, FIELDS) &&
    isText(value.happened) &&
    REPORT_KINDS.some((kind) => kind === value.kind) &&
    REPORT_SCREENS.some((screen) => screen === value.screen) &&
    (value.language === 'pt' || value.language === 'en') &&
    typeof value.ai === 'string' &&
    Object.hasOwn(REPORT_AIS, value.ai) &&
    isListOf(value.errors, REPORT_LIMITS.errors, isText) &&
    typeof value.includeFacts === 'boolean' &&
    (value.item === null || (typeof value.item === 'string' && isItemText(value.item))) &&
    typeof value.includeBuild === 'boolean' &&
    (value.conversation === null ||
      isListOf(value.conversation, REPORT_LIMITS.messages, isMessage)) &&
    isListOf(value.images, REPORT_LIMITS.images, isImage)
  )
}

function isShownText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= REPORT_LIMITS.shownText
}

const TO_SAVE: readonly (keyof Poe2ReportToSave)[] = ['id', 'summary', 'extras']

export function isReportToSave(value: unknown): value is Poe2ReportToSave {
  return hasExactly(value, TO_SAVE) && isShownReport(value)
}

export function isReportToSend(value: unknown): value is Poe2ReportToSend {
  return (
    hasExactly(value, [...TO_SAVE, 'number']) &&
    isShownReport(value) &&
    isReportNumber(value.number)
  )
}

function isShownReport(value: Record<string, unknown>): boolean {
  return (
    typeof value.id === 'string' &&
    isShownText(value.summary) &&
    (value.extras === null || isShownText(value.extras))
  )
}
