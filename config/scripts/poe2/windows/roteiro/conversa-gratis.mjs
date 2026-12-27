#!/usr/bin/env node
// Uma pergunta só para o OpenCode grátis de verdade, num perfil novo e sem nada de mentira. O app baixa
// o OpenCode sozinho, como no PC de quem acabou de instalar. Serviço que não responde é "não deu".
//   node conversa-gratis.mjs <porta de inspeção> <pasta do resultado>
import { join } from 'node:path'
import { abrirLivro, conferir, NaoDeu } from './livro.mjs'
import { pessoa } from './pessoa.mjs'
import { abrirTela, ate } from './tela.mjs'

const [porta, saida] = process.argv.slice(2)
const tela = await abrirTela(Number(porta), join(saida, 'fotos'))
const { naJanela, foto, texto } = tela
const eu = pessoa(tela, saida)
const passo = abrirLivro(join(saida, 'livro.json'), async (id, resultado) => {
  if (resultado !== 'passou') {
    await foto(`gratis-${id}`)
  }
})

await passo(
  'gratis-pronto',
  'A3.1',
  'O app baixa o OpenCode e termina o primeiro uso',
  async () => {
    await tela.tamanho(1440)
    await eu.andar('connector', 60, {
      language: () => naJanela(`await click('.setup label', /^Português/)`),
      ai: () => naJanela(`await click('.setup label', /^OpenCode/)`)
    })
    const passou = await ate(170, () =>
      naJanela(`
      const setup = document.querySelector('.setup')
      if (setup?.dataset.step !== 'connector') return true
      return /já está neste PC/.test(setup.innerText)
    `)
    )
    if (!passou) {
      throw new NaoDeu(
        `o OpenCode não baixou em 170 s: ${(await texto('.setup main')).slice(0, 200)}`
      )
    }
    return (await eu.andar(null, 60)).join(', ')
  }
)

await passo(
  'gratis',
  'A3.2',
  'Uma pergunta ao OpenCode grátis tem resposta',
  async () => {
    await eu.perguntar('Responda só com o número: quanto é 20 mais 22?')
    const antes = await texto()
    conferir(antes.includes('20 mais 22'), 'a pergunta não apareceu na conversa')
    const respondeu = await ate(150, async () =>
      /Trabalhou por[^\n]*\n[\s\S]*?^\s*42\.?\s*$/m.test(await texto())
    )
    await foto('gratis-resposta')
    if (!respondeu) {
      throw new NaoDeu('o serviço grátis não respondeu em 150 s; veja a foto gratis-resposta')
    }
    return 'uma pergunta só'
  },
  ['gratis-pronto']
)

naJanela.close()
