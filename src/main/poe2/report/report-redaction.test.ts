import { describe, expect, it } from 'vitest'
import { shortenedForReport } from '../../../shared/poe2/report'
import { createReportRedactor, type ReportIdentity } from './report-redaction'

const WINDOWS: ReportIdentity = {
  appFolders: [
    'C:\\Users\\João Silva\\AppData\\Local\\Programs\\Path of Newbie\\resources\\app.asar'
  ],
  folders: ['C:\\Users\\João Silva', 'C:\\Users\\JOOSIL~1\\AppData\\Local\\Temp'],
  names: ['João Silva', 'PC-DO-JOAO']
}
const MAC: ReportIdentity = {
  appFolders: ['/Applications/Path of Newbie.app/Contents/Resources/app.asar'],
  folders: ['/Users/joaosilva'],
  names: ['joaosilva', 'MacBook-de-Joao.local']
}
const NOBODY: ReportIdentity = { appFolders: [], folders: [], names: [] }

function leaks(text: string, identity: ReportIdentity, secrets: readonly string[]): string[] {
  const clean = createReportRedactor(identity, [text])(text)
  const again = createReportRedactor(identity, [clean])(clean)
  return secrets.filter((secret) =>
    [clean, again].some((shown) => shown.toLowerCase().includes(secret.toLowerCase()))
  )
}

describe('what a problem report never carries', () => {
  it.each([
    ['plain', 'open C:\\Users\\João Silva\\Documents\\Minhas coisas\\lista.txt failed'],
    [
      'doubled slashes',
      '{"path":"C:\\\\Users\\\\João Silva\\\\Desktop\\\\Minhas coisas\\\\lista.txt"}'
    ],
    ['forward slashes', 'at C:/Users/João Silva/Desktop/Minhas coisas/lista.txt:3:4'],
    ['another case', 'c:\\users\\JOÃO SILVA\\desktop\\lista.txt'],
    ['file address', 'file:///C:/Users/Jo%C3%A3o%20Silva/Desktop/Minhas%20coisas/lista.txt'],
    [
      'encoded twice',
      'file%253A%252F%252F%252FC%253A%252FUsers%252FJo%25C3%25A3o%2520Silva%252Flista.txt'
    ],
    ['escaped letters', 'C:\\\\Users\\\\Jo\\u00e3o Silva\\\\lista.txt'],
    ['separate accent', 'C:\\Users\\Joa\u0303o Silva\\lista.txt'],
    ['long path mark', '\\\\?\\C:\\Users\\João Silva\\lista.txt'],
    ['short name', 'C:\\Users\\JOOSIL~1\\AppData\\Local\\Temp\\x\\lista.txt'],
    ['the name alone', 'Olá João, conta de Silva em PC-DO-JOAO e de joao'],
    ['a hidden letter inside', 'C:\\Users\\Jo\u200bão Sil\u200bva e Sil\u200bva'],
    ['terminal colours inside', 'Sil\u001b[31mva joao']
  ])('this person on Windows: %s', (_name, text) => {
    expect(leaks(text, WINDOWS, ['joão', 'joao', 'silva', 'JOOSIL', 'coisas', 'lista'])).toEqual([])
  })

  it.each([
    ['somebody else', "C:\\Users\\Maria O'Brien\\Desktop\\a.txt"],
    ['somebody else, the folder alone', "the folder C:\\Users\\Maria O'Brien does not exist"],
    ['in Portuguese', 'C:\\Usuários\\Maria OBrien\\a'],
    ['network', '\\\\SERVIDOR-MARIA\\Maria OBrien\\a.txt'],
    ['network, doubled', '"\\\\\\\\SERVIDOR-MARIA\\\\Maria OBrien\\\\a.txt"'],
    ['Linux', "ENOENT: open '/home/maria obrien/.config/x'"],
    ['Mac', 'at /Users/maria/Library/OBrien/x.js:1:2'],
    ['the start missing', '…Users\\Maria OBrien\\a.txt'],
    ['tilde', '~/Fotos da Maria/OBrien.png'],
    ['another disk', 'D:\\Jogos da Maria\\OBrien\\poe2.exe']
  ])('paths of anyone: %s', (_name, text) => {
    expect(leaks(text, NOBODY, ['maria', 'brien'])).toEqual([])
  })

  it('the Mac user and the computer name', () => {
    const text =
      'at x (/Users/joaosilva/Library/a.js:1:2) on MacBook-de-Joao.local as joaosilva, JOAOSILVA'
    expect(leaks(text, MAC, ['joao', 'silva'])).toEqual([])
  })

  it.each([
    ['e-mail', 'login de maria.souza+poe@exemplo.com.br falhou', ['maria', 'souza', 'exemplo']],
    ['e-mail in an address', 'x?u=maria%40exemplo.com', ['maria']],
    ['e-mail in words', 'maria (at) exemplo.com e maria arroba exemplo.com', ['maria']],
    ['accented e-mail', 'joão@exemplo.com', ['joão', 'exemplo']],
    ['game session', 'POESESSID=0123456789abcdef0123456789abcdef', ['0123456789']],
    ['game session, said', 'meu POESESSID é abc123', ['abc123']],
    ['cookie', 'Cookie: a=segredo1; b=segredo2, c=segredo3', ['segredo']],
    ['authorization', 'authorization: Basic c2VncmVkbw==', ['c2Vn']],
    ['short key', 'key sk-ant-abc12345 refused', ['abc12345']],
    ['long key', `sk-proj-${'Ab1_'.repeat(12)}`, ['Ab1_Ab1_']],
    [
      'signed token',
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.s5c_Zx81-QwErTy',
      ['eyJ', 'QwErTy']
    ],
    ['json token', '{"access_token":"xyz-pequeno","code":"ENOENT"}', ['pequeno']],
    ['json inside json', '{\\"refreshToken\\":\\"xyz-pequeno\\"}', ['pequeno']],
    ['password', 'senha: minha,casa-azul', ['minha', 'casa', 'azul']],
    ['password, said', 'a minha senha é casa azul', ['casa', 'azul']],
    ['password, English', 'my password is blue-house', ['blue', 'house']],
    [
      'password in an address',
      'https://maria:casa@exemplo.com/a?token=abc#def',
      ['maria', 'casa', 'abc']
    ],
    ['sign-in answer', 'http://localhost:1455/callback?code=abc123&state=zzz', ['abc123', 'zzz']],
    ['sign-in code', 'código de verificação: 481 920', ['481', '920']],
    ['identifier', 'session 3f2504e0-4f89-11d3-9a0c-0305e82c3301', ['3f2504e0']],
    ['Windows identifier', 'S-1-5-21-1004336348-1177238915-682003330-512', ['1004336348']],
    ['home address of the internet', 'connect 189.40.71.12:443', ['189.40']],
    ['game account', 'sou Exilado#1234 e o Exilado morreu', ['exilado', '1234']],
    [
      'game account page',
      'https://www.pathofexile.com/account/view-profile/Exilado-1234 e o Exilado morreu',
      ['1234', 'exilado']
    ],
    [
      'game account page without https',
      'poe.ninja/poe2/builds/x/character/Exilado-1234/Bruxinha',
      ['1234', 'exilado', 'bruxinha']
    ],
    [
      'game account field',
      '{"accountName":"Exilado","characterName":"Bruxinha"}',
      ['exilado', 'bruxinha']
    ],
    ['game account, said', 'minha conta é Exilado', ['exilado']]
  ])('%s', (_name, text, secrets) => {
    expect(leaks(text, NOBODY, secrets)).toEqual([])
  })

  it('a name found in one text is cut from the others', () => {
    const redact = createReportRedactor(NOBODY, ['sou Exilado#1234', 'o Exilado morreu'])
    expect(redact('o Exilado morreu')).toBe('o [***] morreu')
  })
  it.each([
    [
      'IPv6 with a port',
      'connect ETIMEDOUT 2804:14c:5b:8f00:a1b2:c3d4:e5f6:1234:443',
      ['2804', 'c3d4']
    ],
    ['IPv6, short', 'Meu IP é 2804:14c::1234.', ['2804', '1234']],
    ['IPv6, local', 'fe80::a1b2:c3d4%en0 e [2804:14c::9]:443', ['a1b2', '2804']],
    ['IPv6 in an address', 'http://[2804:14c::9]:80/a?token=abc', ['2804', 'abc']],
    ['IPv4 inside IPv6', '::ffff:189.40.71.12', ['189', '71.12']],
    ['IPv4 and a full stop', 'Meu IP é 189.40.71.12.', ['189.40', '71.12']],
    ['IPv4 in a host', '189-40-71-12.dsl.exemplo.net.br', ['189-40']],
    ['network card', 'placa 3C:22:FB:0a:1b:2c e 3C-22-FB-0A-1B-2C', ['22:fb', '22-fb']],
    [
      'path over two lines',
      'C:\\Users\\Maria\nPereira\\Documentos\\segredo.txt',
      ['maria', 'pereira', 'segredo']
    ],
    [
      'path over two lines, indented',
      'C:\\Users\\Maria\n  Pereira\\Documents\\Contrato Pereira.pdf',
      ['pereira', 'contrato']
    ],
    [
      'path over two lines, Windows',
      'C:\\Users\\Maria\r\nPereira\\Documentos\\segredo.txt',
      ['pereira', 'segredo']
    ],
    [
      'path over four lines',
      '/Users/maria\n/Documents/Minhas\ncoisas/Contrato\nPereira.pdf',
      ['maria', 'coisas', 'contrato', 'pereira']
    ],
    [
      'path broken in its last name',
      'a pasta C:\\Users\\Maria\nPereira não abre',
      ['maria', 'pereira']
    ],
    ['network with other slashes', '//SERVIDOR-MARIA/fotos/maria.png', ['maria', 'fotos']],
    ['network address', 'smb://SERV-MARIA/maria/x', ['maria']],
    ['path from here', '..\\..\\Maria Pereira\\segredo.txt', ['maria', 'pereira', 'segredo']],
    ['path from a variable', '$env:USERPROFILE\\maria\\x e ${HOME}/maria/x', ['maria']],
    ['path without its start', 'Pereira\\Documentos\\segredo.txt', ['pereira', 'segredo']],
    ['half an e-mail', 'falhou para carlos.pereira@g', ['carlos', 'pereira']],
    [
      'e-mail in disguise',
      'carlos arroba gmail ponto com, carlos(arroba)gmail.com',
      ['carlos', 'gmail']
    ],
    ['password with a full stop', 'minha senha é casa.azul!7', ['casa', 'azul', '!7']],
    ['password in the past', 'minha senha era casa-azul', ['casa', 'azul']],
    ['password typed', 'digitei a senha casa-azul e nada', ['casa', 'azul']],
    ['password typed, English', 'I typed the password bluehouse twice', ['bluehouse']],
    ['password of the site', 'a senha do site é casa azul', ['casa', 'azul']],
    ['code from the e-mail', 'o código que veio no email é 481920', ['481920']],
    ['code', 'código: 481920', ['481920']],
    ['code in two halves', 'veio o código 481 920', ['481', '920']],
    ['device code', 'device code ABCD-12345', ['abcd', '12345']],
    ['key over two lines', 'sk-ant-api03-Ab1\nCd2EfGhIjKl', ['Ab1', 'Cd2Ef']],
    ['long key over two lines', `${'aB3'.repeat(10)}\n${'cD4'.repeat(6)}`, ['aB3', 'cD4']],
    [
      'profile page',
      'https://www.pathofexile.com/account/view-profile/Exilado-1234 e o Exilado morreu',
      ['exilado', '1234']
    ],
    [
      'profile page of a character',
      'https://poe.ninja/poe2/profile/Exilado-1234/character/BruxaDoZe e a BruxaDoZe caiu',
      ['exilado', 'bruxadoze']
    ],
    ['character', 'personagem: BruxaDoZe', ['bruxadoze']],
    ['character, said', 'Meu personagem é BruxaDoZe e ela morreu. BruxaDoZe sumiu', ['bruxadoze']],
    ['character, said in lower case', 'my character is called bruxadoze', ['bruxadoze']],
    ['user name with a full stop', 'meu usuário é maria.souza', ['maria', 'souza']],
    ['character called like a class', 'personagem: Bruxa do Zé Silva morreu', ['zé', 'silva']],
    ['character after an article', 'meu personagem é o Exilado', ['exilado']],
    ['account after an article', 'minha conta é a Exilada', ['exilada']],
    ['character beside its word', 'meu personagem Exilado sumiu', ['exilado']],
    ['password changed', 'troquei a senha para casa azul', ['casa', 'azul']],
    ['whisper', '@From <ABC> BruxaDoZe: Hi, I would like to buy', ['bruxadoze']],
    [
      'game log',
      'BruxaDoZe (Infernalist) is now level 90\nBruxaDoZe has been slain.',
      ['bruxadoze']
    ],
    [
      'game log in Portuguese',
      'BruxaDoZe (Infernalista) chegou ao nível 90 e a BruxaDoZe sumiu',
      ['bruxadoze']
    ],
    [
      'death in the game log in Portuguese',
      '2026/12/01 10:00:09 1 3ef [INFO Client 1] : BruxaDoZe morreu.\nBruxaDoZe sumiu',
      ['bruxadoze']
    ],
    ['account with a dash', 'sou Ex-ilado#1234', ['ilado', '1234', 'Ex-']]
  ])('found in the first check: %s', (_name, text, secrets) => {
    expect(leaks(text, NOBODY, secrets)).toEqual([])
  })

  it.each([
    'Meu IP:2804:14c:5b:8f00:a1b2:c3d4:e5f6:1234 caiu',
    'IPv6:2804:14c::9',
    'remote:2804:14c:5b:8f00::1:443',
    'ip::2804:14c:5b:8f00::1'
  ])('IPv6 glued to its label: %s', (text) => {
    expect(leaks(text, NOBODY, ['2804', '14c', '8f00', '::9', '1234', '443'])).toEqual([])
  })

  it.each([
    'C:\\Users\\Maria\\Documentos\\Contrato da Joana Prado.pdf',
    'C:\\Users\\Maria\\fotos do natal da joana\\praia.jpg',
    'D:\\Trabalho\\contrato assinado por joana prado.pdf',
    '/Users/maria/Fotos do Natal/joana e pedro/praia.jpg',
    '/home/maria/documentos/carta de amor para joana.odt'
  ])('a path broken anywhere: %s', (path) => {
    const words = path.split(/[\\/ .:]+/).filter((word) => word.length > 1)
    const left = [...path.matchAll(/[ \\/]/g)]
      // Before the second slash it is not a path yet.
      .filter(({ index }) => index > path.indexOf(path.includes('\\') ? '\\' : '/', 1))
      .flatMap(({ 0: at, index }) => [
        `${path.slice(0, index)}\n${path.slice(at === ' ' ? index + 1 : index)}`,
        `${path.slice(0, index + 1)}\n${path.slice(index + 1)}`
      ])
      .map((broken) => createReportRedactor(NOBODY)(`Abri ${broken}`))
      .filter((clean) => words.some((word) => clean.includes(word)))
    expect(left).toEqual([])
  })

  it('thousands of different accounts, without failing', () => {
    const accounts = Array.from({ length: 60_000 }, (_, index) => `exilado${index.toString(36)}x`)
    const redact = createReportRedactor(NOBODY, [
      accounts.map((account) => `${account}#1234`).join(' '),
      'personagem: Bruxinha'
    ])
    expect(redact('Fechou quando exilado7sx e bruxinha entraram com BruxaDoZe')).toBe(
      '[***] quando [***] e [***] entraram com [***]'
    )
  })

  it.each([
    ['joaosilva', 'João Silva aqui, joao.silva e JoãoSilva2024'],
    ['joao', 'joao123, JoãoSilva2024 e Joao_2'],
    ['joaos7', 'joaos2 e joaos']
  ])('the user name %s, glued or spaced', (name, text) => {
    expect(leaks(text, { ...NOBODY, names: [name] }, ['joao', 'joão'])).toEqual([])
  })
})

describe('what a problem report keeps', () => {
  it.each([
    'A minha conta é desconectada toda vez que abro a Árvore',
    'o login é lento e depois de 30 segundos dá erro de rede',
    'The user is sent back to the first screen',
    'Meu personagem é uma bruxa nível 90 e a senha é pedida de novo',
    'O app morreu quando meu personagem chegou ao nível 90',
    'Issue #1234: o erro #4058 aparece',
    'versão 0.3.1.2 às 12:34:56, no arquivo index.js:12:34',
    'código de erro 4058, exit code 3221225477, error code: 481920',
    'O MacBook travou no local da build, no meu desktop',
    'O problema\nA tela e/ou o mapa somem.\n\nEntre 1/2 e 3/4 do tempo'
  ])('says what happened: %s', (text) => {
    const identity = {
      ...NOBODY,
      names: ['MacBook-Pro-de-Joao.local', 'DESKTOP-7G2K9QX', 'Build', 'PC']
    }
    expect(createReportRedactor(identity, [text])(text)).toBe(text)
  })

  it.each([
    ['O app fechou sozinho', 'C:\\Users\\Maria'],
    ['A tela e/ou o mapa somem em 23/12', 'C:\\Users\\Maria'],
    ['A tela e/ou o mapa somem em 23/12', '/Users/maria'],
    ['Cliquei de novo e nada', 'C:\\Users\\Maria\\a.txt'],
    ['depois sumiu', '/Users/maria/fotos'],
    ['Abri o arquivo lista.txt e nada', 'C:\\Users\\Maria'],
    ['uso a versão 0.5 do app', 'C:\\Users\\Maria']
  ])('the line after a path: %s, %s', (line, path) => {
    expect(createReportRedactor(NOBODY)(`a pasta ${path}\n${line}`)).toBe(`a pasta [***]\n${line}`)
  })

  it('the rest of the line of a path', () => {
    const text = (path: string): string =>
      `a pasta ${path} não abre\nO app/jogo fechou em lista.txt`
    expect(createReportRedactor(NOBODY)(text('C:\\Users\\Maria'))).toBe(text('[***]'))
  })

  it('an error code is no secret of the environment', () => {
    expect(createReportRedactor(NOBODY)('ERROR_CODE=ECONNREFUSED')).toBe('ERROR_CODE: ECONNREFUSED')
  })

  it('where in the app it failed', () => {
    const root = WINDOWS.appFolders[0]!
    const redact = createReportRedactor(WINDOWS)
    expect(redact(`TypeError: x is null\n    at open (${root}\\out\\main\\index.js:12:34)`)).toBe(
      'TypeError: x is null\n    at open (app\\out\\main\\index.js:12:34)'
    )
    const address = `file:///${encodeURI(root.replaceAll('\\', '/'))}/out/renderer/assets/index-Bx12Zz90.js:1:2`
    expect(redact(`at a (${address})`)).toBe('at a (app/out/renderer/assets/index-Bx12Zz90.js:1:2)')
  })

  it.each([
    'Cliquei em Importar e a janela ficou preta.\nEsperava ver a árvore e/ou o mapa.',
    "ENOENT: no such file or directory, code: 'ENOENT', errno: -4058",
    'Electron 42.1.0, Windows 10.0.26100.1742, 127.0.0.1',
    'beginStructuredAgentLaunchSettlement failed after 30000 ms',
    'Contagion 20/21, 35% de vida, +2 to Level of all Chaos Spell Skills'
  ])('%s', (text) => {
    expect(createReportRedactor(WINDOWS, [text])(text)).toBe(text)
  })
})

describe('the build in a problem report', () => {
  const code = `eNr${'tVx-9bA_c'.repeat(700)}==`
  const lines = code.match(/.{1,76}/g)!.join('\n')
  const redact = createReportRedactor({ ...NOBODY, names: ['joaosilva'] })

  it.each([
    'abre https://pobb.in/aB3_dE-fG9hK e nada',
    'abre pobb.in/aB3dEfG9hK12.',
    '(https://pobb.in/aB3dEfG9hK12/raw)',
    'pobb.in/pob/98765432109, some a árvore'
  ])('keeps the short link whole: %s', (text) => {
    expect(redact(text)).toBe(text)
  })

  it.each([
    ['https://pobb.in/u/Exilado/aB3dEfG9hK12', 'https://pobb.in'],
    ['https://pobb.in/aB3dEfG9hK12?user=maria', 'https://pobb.in'],
    ['https://pobb.in/joaosilva-9', 'pobb.in']
  ])('still cuts what names somebody: %s', (link, left) => {
    expect(redact(`abre ${link} e nada`)).toBe(`abre ${left} e nada`)
  })

  it.each([
    ['on one line', code],
    ['over lines', lines]
  ])('says where the code was, %s', (_name, pasted) => {
    const text = `Colei isto:\n${pasted}\n\nO dano foi 91523 e a tela sumiu`
    const said = 'Colei isto:\n[código de build]\n\nO dano foi 91523 e a tela sumiu'
    expect(redact(text)).toBe(said)
    // The longest text goes shortened, and the code is longer than that alone.
    expect(redact(shortenedForReport(text))).toBe(said)
    expect(createReportRedactor(NOBODY, [], '[build code]')(pasted)).toBe('[build code]')
  })

  it('takes no other long code for a build', () => {
    expect(redact(`veio ${'aB3'.repeat(30)} aqui`)).toBe('veio [***] aqui')
    expect(redact('um sinal \ue000 \ue001 solto')).toBe('um sinal   solto')
  })
})
