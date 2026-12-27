import { ptGemini } from './pt-gemini'
import { ptApiKeys } from './pt-api-keys'

export const ptAccounts = {
  ...ptGemini,
  ...ptApiKeys,
  limitNotInformed: 'limite de uso não informado',
  limitNotRead: 'não consegui ler',
  limitNotReadShort: 'limite não lido',
  limitsReadAt: 'Lido: {when}',
  account: 'Conta',
  accountSignInAgain: 'Precisa entrar de novo',
  accountSwitchNote: 'O app nunca troca de conta sozinho.',
  accountNameless: 'Conta sem nome informado',
  accountSwitched: 'Agora em uso: {name}.',
  accountSwitchedChatgpt:
    'A conversa aberta segue em {name}; recontá-la gasta um pouco do limite dessa conta.',
  accountSwitchedClaude: 'A conversa aberta segue em {name} a partir da próxima pergunta.',
  accountChoose: 'Escolher conta',
  accountOld: 'De uma versão de teste: entre uma vez'
}
