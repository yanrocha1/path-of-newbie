// O que o sistema diz dos processos do app: memória, processador e de quem cada um é filho.
import { spawn } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const MB = 1024 * 1024

/** O nome que uma pessoa entende, tirado dos argumentos do Chromium. */
function papel(argumentos, ehPrincipal) {
  if (ehPrincipal) {
    return 'programa principal'
  }
  const tipo = /--type=([\w-]+)/.exec(argumentos)?.[1]
  const sub = /--utility-sub-type=(\S+)/.exec(argumentos)?.[1]
  if (sub) {
    return sub.startsWith('node.') ? 'motor ou ajudante Node' : `ajudante ${sub.split('.')[0]}`
  }
  const nomes = {
    renderer: 'tela',
    'gpu-process': 'placa de vídeo',
    'crashpad-handler': 'registro de quedas',
    zygote: 'molde do Linux'
  }
  if (tipo) {
    return nomes[tipo] ?? tipo
  }
  if (/chrome_crashpad_handler/.test(argumentos)) {
    return nomes['crashpad-handler']
  }
  return `outro: ${argumentos.trim().split(/\s+/)[0].split(/[\\/]/).at(-1)}`
}

/** O processo dado e todos os que nasceram dele, em qualquer profundidade. */
function familia(todos, principal) {
  const dentro = new Set([principal])
  for (let antes = 0; antes !== dentro.size;) {
    antes = dentro.size
    for (const { pid, pai } of todos) {
      if (dentro.has(pai)) {
        dentro.add(pid)
      }
    }
  }
  return todos
    .filter(({ pid }) => dentro.has(pid))
    .map(({ argumentos, pai: _pai, ...um }) => ({
      ...um,
      papel: papel(argumentos, um.pid === principal)
    }))
}

function linux(pastaDeTrabalho) {
  const copia = join(pastaDeTrabalho, 'copia.json')
  let vez = 0
  writeFileSync(copia, JSON.stringify({ vez, texto: '' }))
  const numero = (texto, nome) =>
    (Number(new RegExp(`^${nome}:\\s+(\\d+) kB`, 'm').exec(texto)?.[1] ?? 0) * 1024) / MB
  return {
    // O Ctrl+C só é visto no Windows. Aqui um arquivo faz o papel da área de transferência.
    abrirCom: ['-r', join(import.meta.dirname, 'copia-de-mentira.cjs')],
    ambiente: { POE2_MEDIR_COPIA: copia },
    async processos(principal) {
      const todos = []
      for (const nome of readdirSync('/proc')) {
        if (!/^\d+$/.test(nome)) {
          continue
        }
        try {
          const estado = readFileSync(`/proc/${nome}/stat`, 'utf8')
          const campos = estado.slice(estado.lastIndexOf(')') + 2).split(' ')
          todos.push({
            pid: Number(nome),
            pai: Number(campos[1]),
            // Em centésimos de segundo.
            cpuMs: (Number(campos[11]) + Number(campos[12])) * 10,
            argumentos: readFileSync(`/proc/${nome}/cmdline`, 'utf8').replaceAll('\0', ' ')
          })
        } catch {
          // Acabou enquanto era lido.
        }
      }
      return familia(todos, principal).map((um) => {
        try {
          const partes = readFileSync(`/proc/${um.pid}/smaps_rollup`, 'utf8')
          return {
            ...um,
            emUsoMB: numero(partes, 'Rss'),
            // Só o que ele escreveu: o resto o Linux divide com outra cópia do app, se houver uma.
            proprioMB: numero(partes, 'Private_Dirty')
          }
        } catch {
          return { ...um, emUsoMB: 0, proprioMB: 0 }
        }
      })
    },
    async copiar(texto) {
      vez += 1
      const em = Date.now()
      writeFileSync(copia, JSON.stringify({ vez, texto }))
      return em
    },
    minimizar: async (principal) => process.kill(principal, 'SIGUSR2'),
    fechar: async () => {}
  }
}

/** Um PowerShell só, aberto do começo ao fim: abrir um a cada leitura pesaria na medida. */
const AJUDANTE = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Namespace Medir -Name Janela -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr janela, int como);'
$antes = $null
while ($null -ne ($linha = [Console]::In.ReadLine())) {
  $pedido, $dado = $linha -split ' ', 2
  try {
    $resposta = switch ($pedido) {
      'processos' {
        $proprio = @{}
        Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess, WorkingSetPrivate |
          ForEach-Object { $proprio[[int]$_.IDProcess] = $_.WorkingSetPrivate }
        @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CommandLine, KernelModeTime, UserModeTime, WorkingSetSize |
          ForEach-Object { [ordered]@{
            pid = $_.ProcessId; pai = $_.ParentProcessId
            cpuMs = ($_.KernelModeTime + $_.UserModeTime) / 10000
            emUso = $_.WorkingSetSize; proprio = $proprio[[int]$_.ProcessId]
            argumentos = if ($_.CommandLine) { $_.CommandLine } else { $_.Name } } })
      }
      'copiar' {
        if ($null -eq $antes) { $antes = [Windows.Forms.Clipboard]::GetText() }
        $texto = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($dado))
        $em = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        [Windows.Forms.Clipboard]::SetDataObject($texto, $true, 10, 20)
        $em
      }
      # 7: minimiza sem dar a vez a outra janela.
      'minimizar' { [Medir.Janela]::ShowWindowAsync((Get-Process -Id $dado).MainWindowHandle, 7) }
      'fechar' { if ($antes) { [Windows.Forms.Clipboard]::SetDataObject($antes, $true, 10, 20) }; $true }
    }
    ConvertTo-Json @{ certo = $resposta } -Compress -Depth 4
  } catch { ConvertTo-Json @{ erro = $_.Exception.Message } -Compress }
}
`

function windows() {
  const ajudante = spawn(
    'powershell.exe',
    ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(AJUDANTE, 'utf16le').toString('base64')],
    { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true }
  )
  const esperando = []
  createInterface({ input: ajudante.stdout }).on('line', (linha) =>
    esperando.shift()?.(JSON.parse(linha))
  )
  ajudante.on('exit', () => {
    for (const responder of esperando.splice(0)) {
      responder({ erro: 'o PowerShell que mede fechou' })
    }
  })
  async function pedir(pedido) {
    const { certo, erro } = await new Promise((responder) => {
      esperando.push(responder)
      ajudante.stdin.write(`${pedido}\n`)
    })
    if (erro) {
      throw new Error(erro)
    }
    return certo
  }
  return {
    abrirCom: [],
    ambiente: {},
    processos: async (principal) =>
      familia(await pedir('processos'), principal).map(({ emUso, proprio, ...um }) => ({
        ...um,
        emUsoMB: emUso / MB,
        proprioMB: (proprio ?? 0) / MB
      })),
    copiar: (texto) => pedir(`copiar ${Buffer.from(texto).toString('base64')}`),
    minimizar: (principal) => pedir(`minimizar ${principal}`),
    async fechar() {
      await pedir('fechar').catch(() => {})
      ajudante.stdin.end()
    }
  }
}

export const abrirSistema = (pastaDeTrabalho) =>
  process.platform === 'win32' ? windows() : linux(pastaDeTrabalho)
