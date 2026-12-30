// O que o app recebe para achar só a pessoa inventada, também quando é o app instalado.
import { mkdirSync } from 'node:fs'
import { delimiter, join, parse, relative, isAbsolute } from 'node:path'

/** Chaves e pastas das IAs, como no abrir.ps1, e os outros caminhos até as pastas de quem mede. */
const FORA =
  /^(ORCA|POE2|CLAUDE|ANTHROPIC|OPENAI|CODEX|OPENCODE|DEEPSEEK|GEMINI|GOOGLE|XDG|ELECTRON|CLOUDFLARE|CF_|AWS|AZURE|GROQ|MISTRAL|OPENROUTER|XAI|GITHUB|GH_|ONEDRIVE)|KEY|TOKEN|SECRET/i

function dentro(fora, um) {
  const resto = relative(fora, um)
  return resto === '' || (!resto.startsWith('..') && !isAbsolute(resto))
}

/** `daPessoa`: a pasta de usuário de quem mede, que não pode aparecer no que sai daqui. */
export function ambienteDaPessoa(env, { pasta, daPessoa }) {
  const casa = join(pasta, 'casa')
  const dados = join(pasta, 'dados')
  const pessoa = join(pasta, 'pessoa')
  const roaming = join(casa, 'AppData', 'Roaming')
  const local = join(casa, 'AppData', 'Local')
  const temp = join(pasta, 'tmp')
  // O Windows só diz ao app uma pasta que existe, e procura estas a partir de USERPROFILE.
  const daCasa = ['Documents', 'Desktop', 'Downloads', 'Music', 'Pictures', 'Videos'].map((um) =>
    join(casa, um)
  )
  for (const uma of [roaming, local, temp, join(pessoa, 'Documents'), ...daCasa]) {
    mkdirSync(uma, { recursive: true })
  }
  const trocados = {
    HOME: casa,
    USERPROFILE: casa,
    HOMEDRIVE: parse(casa).root.replace(/[\\/]$/, ''),
    HOMEPATH: casa.slice(parse(casa).root.length - 1),
    APPDATA: roaming,
    LOCALAPPDATA: local,
    TEMP: temp,
    TMP: temp,
    // Também no app instalado: troca as pastas que o Windows diz por conta própria.
    ORCA_E2E_USER_DATA_DIR: dados,
    // No Windows o app chama de casa esta pasta dos dados dele (own-house-banner.ts), e confere.
    ORCA_E2E_HOME_DIR: process.platform === 'win32' ? join(dados, 'ai-home') : casa,
    // Documentos e o registro do jogo só valem dentro desta pasta. Sem isto o app instalado usa os de verdade.
    POE2_TEST_PERSON_HOME: pessoa,
    // A janela é mostrada sem receber o foco.
    ORCA_E2E_HEADFUL: '1'
  }
  // No Windows o nome pode vir como Path ou Temp: tira o velho, seja como for escrito.
  const limpo = Object.entries(env).filter(
    ([nome]) => !FORA.test(nome) && !Object.hasOwn(trocados, nome.toUpperCase())
  )
  return {
    ...Object.fromEntries(
      limpo.map(([nome, valor]) => [
        nome,
        /^path$/i.test(nome)
          ? valor
              .split(delimiter)
              .filter((um) => um && !dentro(daPessoa, um))
              .join(delimiter)
          : valor
      ])
    ),
    ...trocados
  }
}
