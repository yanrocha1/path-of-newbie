import type { Poe2MyReport, Poe2ReportKind, Poe2ReportWait } from '../../../../shared/poe2/report'
import type { Localized } from '../i18n/use-text'

/** public/poe2-start-report.js cannot read this file and has its own words. */
export const REPORT_TEXT = {
  title: { pt: 'Relatar um problema', en: 'Report a problem' },
  /** Over the window it opens. */
  tellUs: { pt: 'Relatar um problema', en: 'Report a problem' },
  /** On the button: the last one was not sent, one is in the queue, and one has an answer. */
  waiting: {
    pt: 'Relatar um problema: o último não foi enviado',
    en: 'Report a problem: the last one was not sent'
  },
  inQueue: {
    pt: 'Relatar um problema: um relato está na fila',
    en: 'Report a problem: a report is in the queue'
  },
  hasNews: {
    pt: 'Relatar um problema: chegou uma resposta',
    en: 'Report a problem: an answer arrived'
  },
  private: {
    pt: 'Nada sai daqui sem você apertar o botão, e dá para ver tudo antes.',
    en: 'Nothing leaves without you pressing the button, and you can see it all first.'
  },
  onlyFile: {
    pt: 'Nada é enviado. O app salva um arquivo e você manda para quem quiser.',
    en: 'Nothing is sent. The app saves a file, and you send it to whoever you want.'
  },
  kind: { pt: 'Tipo do relato', en: 'Kind of report' },
  screen: { pt: 'Tela', en: 'Screen' },
  shoot: { pt: 'Fotografar o app', en: 'Photograph the app' },
  shootFailed: {
    pt: 'Não deu para fotografar o app. Ponha uma foto.',
    en: 'The app could not be photographed. Add a picture.'
  },
  speak: { pt: 'Falar', en: 'Speak' },
  addPhoto: { pt: 'Adicionar foto', en: 'Add a picture' },
  photo: { pt: 'Foto', en: 'Picture' },
  removeImage: { pt: 'Remover', en: 'Remove' },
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
  send: { pt: 'Enviar', en: 'Send' },
  sending: { pt: 'Enviando…', en: 'Sending…' },
  retry: { pt: 'Tentar de novo', en: 'Try again' },
  along: { pt: 'Vai junto', en: 'Goes along' },
  seeShort: { pt: 'Ver', en: 'See' },
  see: { pt: 'Ver o que vai junto', en: 'See what goes along' },
  sent: { pt: 'Recebido, obrigado.', en: 'Received, thank you.' },
  sentText: {
    pt: 'A resposta aparece em Meus relatos.',
    en: 'The answer shows in My reports.'
  },
  queued: { pt: 'Na fila', en: 'In the queue' },
  giveUp: { pt: 'Desistir', en: 'Give up' },
  tooLate: { pt: 'Ele já saiu.', en: 'It already left.' },
  answerHere: { pt: 'A resposta aparece aqui no app.', en: 'The answer shows here in the app.' },
  mine: { pt: 'Meus relatos', en: 'My reports' },
  mineText: { pt: 'Os que você enviou deste PC.', en: 'The ones you sent from this PC.' },
  mineEmpty: { pt: 'Nenhum relato ainda', en: 'No reports yet' },
  mineEmptyText: {
    pt: 'O que você enviar deste PC aparece aqui, com a resposta.',
    en: 'What you send from this PC shows here, with the answer.'
  },
  onlyPhoto: { pt: 'Só foto', en: 'Only a picture' },
  isNew: { pt: 'novo', en: 'new' },
  crashedTitle: { pt: 'O app fechou sozinho', en: 'The app closed by itself' },
  crashedText: {
    pt: 'Foi na última vez que você usou. Quer relatar? Nada sai sem você apertar Enviar.',
    en: 'It was the last time you used it. Want to report it? Nothing leaves until you press Send.'
  },
  crashedTell: { pt: 'Relatar', en: 'Report' },
  crashedNo: { pt: 'Agora não', en: 'Not now' },
  /** What the field starts with: the person may change it. */
  crashedStart: { pt: 'O app fechou sozinho.', en: 'The app closed by itself.' },
  another: { pt: 'Fazer outro relato', en: 'Make another report' },
  empty: {
    pt: 'Escreva ou fale o que aconteceu, ou ponha uma foto.',
    en: 'Write or say what happened, or add a picture.'
  },
  refused: {
    pt: 'Não deu para enviar: o serviço recusou. Está tudo guardado aqui.',
    en: 'It was not sent: the service refused it. Everything is still here.'
  },
  crowded: {
    pt: 'Já há dez relatos na fila. Desista de um ou salve o arquivo.',
    en: 'Ten reports are already in the queue. Give up on one, or save the file.'
  },
  unkept: {
    pt: 'Não saiu, e não deu para guardar neste PC. Tente de novo ou salve o arquivo.',
    en: 'It did not leave, and this PC could not keep it. Try again, or save the file.'
  },
  big: {
    pt: 'As fotos juntas são grandes demais. Remova uma e envie de novo.',
    en: 'The pictures together are too large. Remove one and send again.'
  },
  facts: { pt: 'Versão, Windows e erros recentes', en: 'Version, Windows and recent errors' },
  item: { pt: 'Último item copiado', en: 'Last copied item' },
  build: { pt: 'Minha build', en: 'My build' },
  conversation: { pt: 'A conversa com o assistente', en: 'The conversation with the assistant' },
  review: {
    pt: 'Isto é tudo o que vai. O app corta o que parece pessoal, mas pode ter sobrado algo. Leia e apague o que quiser. Só o número do relato, para achar a resposta, não aparece aqui.',
    en: 'This is all that goes. The app cuts what looks personal, but something may be left. Read it and erase anything you want. Only the report’s number, to find the answer, is not here.'
  },
  seeAgain: {
    pt: 'Você tinha apagado algo e depois mudou o relato. Confira de novo.',
    en: 'You had erased something and then changed the report. Check it again.'
  },
  whole: { pt: 'Relato', en: 'Report' },
  extras: { pt: 'Item, build e conversa', en: 'Item, build and conversation' },
  save: { pt: 'Salvar arquivo', en: 'Save file' },
  copy: { pt: 'Copiar resumo', en: 'Copy summary' },
  back: { pt: 'Voltar', en: 'Back' },
  saved: {
    pt: 'Arquivo salvo. Agora é só enviar para quem vai ajudar.',
    en: 'File saved. Now send it to whoever will help.'
  },
  copied: {
    pt: 'Resumo copiado, sem item, build, conversa e fotos.',
    en: 'Summary copied, without the item, build, conversation and pictures.'
  },
  failed: { pt: 'Não deu certo. Tente de novo.', en: 'That did not work. Try again.' },
  conversationFailed: {
    pt: 'Não deu para ler a conversa. Tente de novo ou desmarque essa opção.',
    en: 'The conversation could not be read. Try again or untick that option.'
  }
} as const satisfies Record<string, Localized>

/** What the field asks, by the kind. */
export const REPORT_ASKS: Readonly<Record<Poe2ReportKind, Localized>> = {
  broken: { pt: 'O que aconteceu?', en: 'What happened?' },
  number: {
    pt: 'Qual número está errado, e quanto devia ser?',
    en: 'Which number is wrong, and what should it be?'
  },
  idea: { pt: 'O que você queria que o app fizesse?', en: 'What would you like the app to do?' }
}

export const REPORT_STATES: Readonly<Record<Poe2MyReport['state'], Localized>> = {
  queued: { pt: 'Na fila', en: 'In the queue' },
  arrived: { pt: 'Chegou', en: 'Arrived' },
  seen: { pt: 'Visto', en: 'Seen' },
  /** The version comes after it. */
  fixed: { pt: 'Consertado na versão', en: 'Fixed in version' },
  answered: { pt: 'Respondido', en: 'Answered' }
}

export const REPORT_WAITS: Readonly<Record<Poe2ReportWait, Localized>> = {
  offline: { pt: 'sem internet', en: 'no internet' },
  slow: { pt: 'a internet está lenta', en: 'the internet is slow' },
  hour: { pt: 'muitos relatos seus nesta hora', en: 'many reports of yours this hour' },
  full: { pt: 'o serviço encheu por hoje', en: 'the service is full for today' },
  strange: { pt: 'o serviço não respondeu', en: 'the service did not answer' }
}

/** Under "In the queue", right after the press. */
export const REPORT_QUEUED: Readonly<Record<Poe2ReportWait, Localized>> = {
  offline: {
    pt: 'Você está sem internet. O relato ficou guardado e sai sozinho quando ela voltar.',
    en: 'You have no internet. The report is kept and leaves by itself when it is back.'
  },
  slow: {
    pt: 'A internet está lenta. O relato ficou guardado, e o app tenta de novo sozinho.',
    en: 'The internet is slow. The report is kept, and the app tries again by itself.'
  },
  hour: {
    pt: 'Foram muitos relatos nesta hora. Este ficou guardado e sai sozinho mais tarde.',
    en: 'That was many reports this hour. This one is kept and leaves by itself later.'
  },
  full: {
    pt: 'O serviço encheu por hoje. O relato ficou guardado e sai sozinho depois.',
    en: 'The service is full for today. The report is kept and leaves by itself later.'
  },
  strange: {
    pt: 'O serviço não respondeu. O relato ficou guardado, e o app tenta de novo sozinho.',
    en: 'The service did not answer. The report is kept, and the app tries again by itself.'
  }
}
