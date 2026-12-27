import { useMemo, type ComponentPropsWithoutRef, type ElementType } from 'react'
import type { ExtraProps } from 'react-markdown'
import type { CommentMarkdownExtension } from '@/components/comment-markdown/CommentMarkdown'
import type { HighlightTarget, MarkFinder } from '../../../../shared/poe2/highlight-targets'
import { withoutMarks } from '../../../../shared/poe2/read-marks'
import { showSavedSets } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { showPiece } from '../shell/shell-place'
import { useHighlightNumber } from './highlight-store'
import { useMarkFinder } from './mark-finder'
import { usePieceName } from './piece-name'

const SCHEME = 'poe2:'
// Hast property sanitize must let through to the span renderer.
const MARK_PROPERTY = 'dataHelperMark'

type MarkdownNode = {
  type: string
  url?: string
  value?: string
  data?: { hName?: string; hProperties?: Record<string, string> }
  children?: MarkdownNode[]
}

/** A mark becomes a span and never a link, so it opens nothing. What the reader could not see as
 *  code, or a text it never read, still loses its marks here. */
function drawMarks(node: MarkdownNode, find: MarkFinder | null): void {
  // A leaf, such as a formula, must not gain an empty `children`: Markdown would try to read it.
  if (!node.children) {
    return
  }
  node.children = node.children.flatMap((child) => {
    drawMarks(child, find)
    if (child.value !== undefined) {
      child.value = withoutMarks(child.value)
    }
    if (child.type !== 'link' || !child.url?.toLowerCase().startsWith(SCHEME)) {
      return [child]
    }
    const target = find?.(child.url.slice(SCHEME.length)) ?? null
    if (!target) {
      return child.children ?? []
    }
    child.data = { hName: 'span', hProperties: { [MARK_PROPERTY]: target } }
    return [child]
  })
}

type Worded = { value?: string; children?: readonly Worded[] }

function wordsOf(node: Worded): string {
  return node.value ?? node.children?.map((child) => wordsOf(child)).join('') ?? ''
}

function AnswerMark(props: {
  words: string
  target: HighlightTarget
  answerId: string
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { words, target, answerId, children } = props
  const number = useHighlightNumber(target, answerId)
  const pieceName = usePieceName()
  if (number === null) {
    return <>{children}</>
  }
  const says = t('showPiece', { piece: pieceName(target), n: number })
  return (
    <button
      type="button"
      className="poe2-mark"
      data-number={number}
      // The words first, then the piece they stand for: the drawn number says nothing by itself.
      aria-label={`${words}. ${says}`}
      title={says}
      onClick={() => {
        showSavedSets()
        showPiece(target, number)
      }}
    >
      {children}
    </button>
  )
}

type SpanProps = ComponentPropsWithoutRef<'span'> & ExtraProps & { 'data-helper-mark'?: string }

/** Adds the marks to the chat's Markdown; without an answer's id they are plain words. */
export function useMarkExtension(
  base: CommentMarkdownExtension,
  answerId: string | undefined
): CommentMarkdownExtension {
  const find = useMarkFinder()
  return useMemo(() => {
    const Span: ElementType = base.components.span ?? 'span'
    return {
      ...base,
      remarkPlugins: [
        ...base.remarkPlugins,
        () => (tree: MarkdownNode) => drawMarks(tree, answerId === undefined ? null : find)
      ],
      sanitizeAttributes: {
        ...base.sanitizeAttributes,
        span: [...(base.sanitizeAttributes.span ?? []), MARK_PROPERTY]
      },
      components: {
        ...base.components,
        span: function MarkSpan({ 'data-helper-mark': written, ...props }: SpanProps) {
          const target = written ? find(written) : null
          return target && answerId !== undefined ? (
            <AnswerMark
              words={props.node ? wordsOf(props.node) : ''}
              target={target}
              answerId={answerId}
            >
              {props.children}
            </AnswerMark>
          ) : (
            <Span {...props} />
          )
        }
      }
    }
  }, [base, answerId, find])
}
