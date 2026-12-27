import type { Localized } from '../i18n/use-text'

/** public/poe2-start-report.js cannot read this file and has its own words. */
export const REPORT_TEXT = {
  title: { pt: 'Relatar um problema', en: 'Report a problem' },
  /** On the button, while the last one waits to be tried again. */
  waiting: {
    pt: 'Relatar um problema: o último não foi mandado',
    en: 'Report a problem: the last one was not sent'
  },
  private: {
    pt: 'Nada sai daqui sem você apertar o botão, e dá para ver tudo antes.',
    en: 'Nothing leaves without you pressing the button, and you can see it all first.'
  },
  onlyFile: {
    pt: 'Nada é enviado. O app salva um arquivo e você manda para quem quiser.',
    en: 'Nothing is sent. The app saves a file, and you send it to whoever you want.'
  },
  happened: { pt: 'O que aconteceu?', en: 'What happened?' },
  speak: { pt: 'Falar', en: 'Speak' },
  addPhoto: { pt: 'Pôr foto', en: 'Add a picture' },
  photo: { pt: 'Foto', en: 'Picture' },
  removeImage: { pt: 'Tirar', en: 'Remove' },
  dropHere: { pt: 'Solte a foto aqui.', en: 'Drop the picture here.' },
  imageCare: {
    pt: 'A foto vai como está. Veja se não aparece nome, conta ou e-mail.',
    en: 'The picture goes as it is. Check that no name, account or e-mail shows.'
  },
  imageBad: {
    pt: 'Não deu para usar essa foto. Tente um print da tela.',
    en: 'That picture cannot be used. Try a screenshot.'
  },
  threeAtMost: { pt: 'Cabem até três fotos.', en: 'Up to three pictures fit.' },
  name: { pt: 'Seu nome, se quiser', en: 'Your name, if you want' },
  send: { pt: 'Mandar', en: 'Send' },
  sending: { pt: 'Mandando…', en: 'Sending…' },
  retry: { pt: 'Tentar de novo', en: 'Try again' },
  see: { pt: 'Ver o que vai junto', en: 'See what goes along' },
  sent: { pt: 'Recebido, obrigado.', en: 'Received, thank you.' },
  another: { pt: 'Contar outro problema', en: 'Tell another problem' },
  empty: {
    pt: 'Escreva ou fale o que aconteceu, ou ponha uma foto.',
    en: 'Write or say what happened, or add a picture.'
  },
  offline: {
    pt: 'Não deu para mandar: a internet falhou. Está tudo guardado aqui.',
    en: 'It was not sent: the internet failed. Everything is still here.'
  },
  slow: {
    pt: 'Não deu para mandar: demorou demais. Está tudo guardado aqui.',
    en: 'It was not sent: it took too long. Everything is still here.'
  },
  refused: {
    pt: 'Não deu para mandar: o serviço recusou. Está tudo guardado aqui.',
    en: 'It was not sent: the service refused it. Everything is still here.'
  },
  hour: {
    pt: 'Já chegaram muitos relatos seus nesta hora. Tente daqui a pouco: está tudo guardado aqui.',
    en: 'Many reports of yours arrived this hour. Try again later: everything is still here.'
  },
  full: {
    pt: 'O serviço está cheio por hoje. Tente amanhã ou salve o arquivo.',
    en: 'The service is full for today. Try tomorrow, or save the file.'
  },
  big: {
    pt: 'As fotos juntas são grandes demais. Tire uma e mande de novo.',
    en: 'The pictures together are too large. Remove one and send again.'
  },
  build: { pt: 'Incluir minha build', en: 'Include my build' },
  conversation: { pt: 'Incluir a conversa atual', en: 'Include the current conversation' },
  review: {
    pt: 'Isto é tudo o que vai. O app corta o que parece pessoal, mas pode ter sobrado algo. Leia e apague o que quiser.',
    en: 'This is all that goes. The app cuts what looks personal, but something may be left. Read it and erase anything you want.'
  },
  seeAgain: {
    pt: 'Você tinha apagado algo e depois mudou o relato. Confira de novo.',
    en: 'You had erased something and then changed the report. Check it again.'
  },
  whole: { pt: 'Relato', en: 'Report' },
  extras: { pt: 'Build e conversa', en: 'Build and conversation' },
  save: { pt: 'Salvar arquivo', en: 'Save file' },
  copy: { pt: 'Copiar resumo', en: 'Copy summary' },
  back: { pt: 'Voltar', en: 'Back' },
  saved: {
    pt: 'Arquivo salvo. Agora é só mandar para quem vai ajudar.',
    en: 'File saved. Now send it to whoever will help.'
  },
  copied: {
    pt: 'Resumo copiado, sem build, conversa e fotos.',
    en: 'Summary copied, without the build, conversation and pictures.'
  },
  failed: { pt: 'Não deu certo. Tente de novo.', en: 'That did not work. Try again.' },
  conversationFailed: {
    pt: 'Não deu para ler a conversa. Tente de novo ou desmarque essa opção.',
    en: 'The conversation could not be read. Try again or untick that option.'
  }
} as const satisfies Record<string, Localized>
