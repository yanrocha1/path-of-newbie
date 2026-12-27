// poe2: keeps what fails in this window and, while the app cannot open, asks for the same report as
// poe2/report. A plain script like poe2-start-failure.js: whatever broke the app must not break this.
;(function () {
  const MAX_ERRORS = 20
  const MAX_TEXT = 4000
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024
  const IMAGE_TYPES = ['image/png', 'image/jpeg']
  const TEXTS = {
    pt: {
      title: 'Relatar um problema',
      private:
        'Nada é enviado. O app monta um arquivo, mostra tudo antes e você manda para quem quiser.',
      happened: 'O que aconteceu?',
      expected: 'O que você esperava?',
      build: 'Incluir minha build',
      chooseImage: 'Escolher print',
      orPaste: 'ou cole aqui',
      imageChosen: 'Print incluído.',
      imageCare: 'O print vai como está. Veja se não aparece nome, conta ou e-mail.',
      imageBad: 'Não deu para usar esse print. Use PNG ou JPEG de até 10 MB.',
      removeImage: 'Tirar',
      next: 'Ver o relato',
      back: 'Voltar',
      save: 'Salvar arquivo',
      copy: 'Copiar resumo',
      review:
        'Isto é tudo o que vai no arquivo. O app corta o que parece pessoal, mas pode ter sobrado um nome, um personagem, uma senha, um e-mail, um endereço de internet ou uma pasta do PC. Leia e apague ou mude o que quiser.',
      whole: 'Relato',
      extras: 'Build',
      expired: 'Este relato não vale mais. Volte e abra de novo.',
      saved: 'Arquivo salvo. Agora é só mandar para quem vai ajudar.',
      copied: 'Resumo copiado, sem build e print.',
      failed: 'Não deu certo. Tente de novo.'
    },
    en: {
      title: 'Report a problem',
      private:
        'Nothing is sent. The app makes a file, shows it all first, and you send it to whoever you want.',
      happened: 'What happened?',
      expected: 'What did you expect?',
      build: 'Include my build',
      chooseImage: 'Choose a screenshot',
      orPaste: 'or paste it here',
      imageChosen: 'Screenshot included.',
      imageCare: 'The screenshot goes as it is. Check that no name, account or e-mail shows.',
      imageBad: 'That screenshot cannot be used. Use PNG or JPEG up to 10 MB.',
      removeImage: 'Remove',
      next: 'See the report',
      back: 'Back',
      save: 'Save file',
      copy: 'Copy summary',
      review:
        'This is all that goes in the file. The app cuts what looks personal, but a name, a character, a password, an e-mail, an internet address or a PC folder may have been left. Read it and erase or change anything you want.',
      whole: 'Report',
      extras: 'Build',
      expired: 'This report is no longer valid. Go back and open it again.',
      saved: 'File saved. Now send it to whoever will help.',
      copied: 'Summary copied, without the build and screenshot.',
      failed: 'That did not work. Try again.'
    }
  }
  const errors = []

  /** Never cut inside a word, and marked with `…`, so the program also drops what was cut in half. */
  function shortened(text) {
    return text.length <= MAX_TEXT ? text : `${text.slice(0, MAX_TEXT - 1).replace(/\S+$/, '')}…`
  }

  function described(value) {
    if (value instanceof Error) {
      const own = value.stack || `${value.name}: ${value.message}`
      return value.cause instanceof Error ? `${own}\ncause: ${described(value.cause)}` : own
    }
    return typeof value === 'string' ? value : ''
  }

  function keep(text) {
    const clean = shortened(text.trim())
    if (clean && !errors.includes(clean)) {
      errors.push(clean)
      errors.splice(0, errors.length - MAX_ERRORS)
    }
  }

  function guarded(action) {
    try {
      action()
    } catch {
      // Keeping an error must never cause another.
    }
  }

  window.addEventListener(
    'error',
    (event) =>
      guarded(() => {
        const source = event.target && event.target !== window && event.target.src
        keep(
          source
            ? `did not load: ${source}`
            : described(event.error) || `${event.message} (${event.filename}:${event.lineno})`
        )
      }),
    true
  )
  window.addEventListener('unhandledrejection', (event) =>
    guarded(() => keep(`not handled: ${described(event.reason) || typeof event.reason}`))
  )
  const originalError = console.error
  console.error = function (...values) {
    guarded(() => {
      // Only failures: other notices may repeat what the person wrote.
      if (String(values[0]).startsWith('[poe2') || values.some((value) => value instanceof Error)) {
        keep(values.map(described).filter(Boolean).join(' '))
      }
    })
    return originalError.apply(this, values)
  }

  function element(tag, properties, ...children) {
    const created = Object.assign(document.createElement(tag), properties)
    created.append(...children)
    return created
  }

  function open(host, { language, ai, onClose }) {
    const texts = TEXTS[language]
    const status = element('p', { role: 'status' })
    const happened = element('textarea', { rows: 3, maxLength: MAX_TEXT })
    const expected = element('textarea', { rows: 3, maxLength: MAX_TEXT })
    const build = element('input', { type: 'checkbox' })
    const file = element('input', { type: 'file', accept: IMAGE_TYPES.join(',') })
    file.hidden = true
    const chooseImage = button(texts.chooseImage, () => file.click())
    const imageNote = element('span', { textContent: texts.orPaste })
    const removeImage = button(texts.removeImage, () => takeImage(null))
    const next = element('button', { type: 'submit', textContent: texts.next })
    let image = null

    function button(textContent, onclick) {
      return element('button', { type: 'button', className: 'quiet', textContent, onclick })
    }

    async function takeImage(chosen) {
      const accepted = chosen && IMAGE_TYPES.includes(chosen.type) && chosen.size <= MAX_IMAGE_BYTES
      image = accepted ? new Uint8Array(await chosen.arrayBuffer()) : null
      removeImage.hidden = !image
      chooseImage.hidden = Boolean(image)
      imageNote.textContent = image ? texts.imageChosen : texts.orPaste
      status.textContent = image ? texts.imageCare : chosen ? texts.imageBad : ''
      if (!image) {
        file.value = ''
      }
    }

    async function attempt(action, done) {
      status.textContent = ''
      try {
        if (await action()) {
          status.textContent = done
        }
      } catch {
        status.textContent = texts.failed
      }
    }

    async function review() {
      const report = await window.api.poe2Report.preview({
        happened: happened.value,
        expected: expected.value,
        screen: 'did-not-open',
        language,
        ai,
        errors: [...errors],
        includeBuild: build.checked,
        conversation: null,
        images: image ? [image] : [],
        name: ''
      })
      if (!report.ok) {
        status.textContent = report.reason === 'image' ? texts.imageBad : texts.failed
        return
      }
      const editable = (textContent, label, rows) =>
        element('textarea', { value: textContent, ariaLabel: label, rows, spellcheck: false })
      const summary = editable(report.summary, texts.whole, 14)
      const extras = report.extras === null ? null : editable(report.extras, texts.extras, 6)
      const save = async () => {
        const outcome = await window.api.poe2Report.save({
          id: report.id,
          summary: summary.value,
          extras: extras && extras.value
        })
        if (outcome === 'expired') {
          status.textContent = texts.expired
          return false
        }
        if (outcome === 'failed') {
          throw new Error(outcome)
        }
        return outcome === 'saved'
      }
      const copy = async () => {
        await window.api.ui.writeClipboardText(summary.value)
        return true
      }
      const saveButton = element('button', {
        type: 'button',
        textContent: texts.save,
        onclick: () => attempt(save, texts.saved)
      })
      host.replaceChildren(
        element('h1', { textContent: texts.title }),
        element('p', { textContent: texts.review }),
        summary,
        ...(extras ? [extras] : []),
        ...report.images.map((src) => element('img', { src, alt: '' })),
        element(
          'div',
          { className: 'buttons' },
          saveButton,
          button(texts.copy, () => attempt(copy, texts.copied)),
          button(texts.back, showForm)
        ),
        status
      )
      status.textContent = ''
      saveButton.focus()
    }

    const form = element(
      'form',
      {
        onsubmit: (event) => {
          event.preventDefault()
          next.disabled = true
          void attempt(review, '').finally(() => {
            next.disabled = false
          })
        },
        onpaste: (event) => {
          const pasted = [...event.clipboardData.files].find((entry) =>
            entry.type.startsWith('image/')
          )
          if (pasted) {
            event.preventDefault()
            void takeImage(pasted)
          }
        }
      },
      element('label', {}, texts.happened, happened),
      element('label', {}, texts.expected, expected),
      element('div', { className: 'buttons' }, chooseImage, removeImage, imageNote, file),
      element('label', { className: 'tick' }, build, texts.build),
      element('div', { className: 'buttons' }, next, button(texts.back, close))
    )
    removeImage.hidden = true
    file.addEventListener('change', () => file.files[0] && void takeImage(file.files[0]))

    // The menu's Paste asks the page to paste, and the part of the app that answers is not here.
    const stopPasting = window.api.ui.onAppMenuPaste(() => {
      if (document.getElementById('root').childElementCount === 0) {
        window.api.ui.performNativePaste()
      }
    })

    function close() {
      stopPasting()
      onClose()
    }

    function showForm() {
      status.textContent = ''
      host.replaceChildren(
        element('h1', { textContent: texts.title }),
        element('p', { textContent: texts.private }),
        form,
        status
      )
      happened.focus()
    }
    showForm()
  }

  window.poe2StartReport = { title: (language) => TEXTS[language].title, errors, open }
})()
