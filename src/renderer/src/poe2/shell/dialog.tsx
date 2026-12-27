import { createContext, use, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useText } from '../i18n/use-text'
import { Icon } from './Icon'

type DialogContent = { title: string; body: React.ReactNode }
type DialogControls = { open: (content: DialogContent) => void; close: () => void }

const DialogContext = createContext<DialogControls>({ open: () => {}, close: () => {} })

export function useDialog(): DialogControls {
  return use(DialogContext)
}

export function DialogProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { t } = useText()
  const [content, setContent] = useState<DialogContent | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const close = useCallback(() => setContent(null), [])
  const controls = useMemo(() => ({ open: setContent, close }), [close])

  useLayoutEffect(() => {
    const dialog = ref.current
    if (content && dialog && !dialog.open) {
      dialog.showModal()
    } else if (!content && dialog?.open) {
      dialog.close()
    }
  }, [content])

  return (
    <DialogContext value={controls}>
      {children}
      <dialog ref={ref} onClose={close} aria-label={content?.title}>
        {content ? (
          <>
            <header>
              <h2>{content.title}</h2>
              <button type="button" aria-label={t('close')} onClick={close}>
                <Icon name="close" />
              </button>
            </header>
            {content.body}
          </>
        ) : null}
      </dialog>
    </DialogContext>
  )
}
