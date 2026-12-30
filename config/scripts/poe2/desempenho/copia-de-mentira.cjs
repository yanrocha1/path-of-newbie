// Só para medir fora do Windows, onde o app não tem como saber de uma cópia. Entra pelo `-r` do Electron
// e troca, na memória, a leitura da área de transferência por um arquivo. O app no disco não muda.
// Uma tela sem gerenciador de janelas também não minimiza: aqui o SIGUSR2 esconde a janela.
const fs = require('node:fs')
const Module = require('node:module')

const arquivo = process.env.POE2_MEDIR_COPIA
delete process.env.POE2_MEDIR_COPIA
globalThis.poe2CopiaDeMentira = () => {
  const ler = () => {
    try {
      return JSON.parse(fs.readFileSync(arquivo, 'utf8'))
    } catch {
      return { vez: 0, texto: '' }
    }
  }
  return { count: () => ler().vez, isPrivate: () => false, read: async () => ler().texto }
}

process.on('SIGUSR2', () => {
  for (const janela of require('electron').BrowserWindow.getAllWindows()) {
    janela.hide()
  }
})

const COMECO =
  /if\(process\.platform!==[`'"]win32[`'"]\)return null;(?=try\{let\{load:\w+\}=[^;]{0,120}user32\.dll[^;]{0,120}GetClipboardSequenceNumber)/
const compilar = Module.prototype._compile
Module.prototype._compile = function (fonte, ...resto) {
  const trocada = fonte.replace(COMECO, 'return globalThis.poe2CopiaDeMentira();')
  if (trocada !== fonte) {
    Module.prototype._compile = compilar
  }
  return compilar.call(this, trocada, ...resto)
}
