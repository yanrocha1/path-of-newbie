// Fecha a janela principal do app como o X dela: o app pergunta o que tiver de perguntar e sai sozinho.
//   node fechar.mjs <porta de inspeção>
import { setTimeout as wait } from 'node:timers/promises'
import { windowOfApp } from '../janela-do-app.mjs'

const naJanela = await windowOfApp(Number(process.argv[2]))
// A resposta pode não chegar: a janela some antes.
await Promise.race([naJanela('setTimeout(() => window.close(), 100)').catch(() => {}), wait(3000)])
naJanela.close()
