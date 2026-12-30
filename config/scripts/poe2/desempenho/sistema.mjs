// O que o sistema diz dos processos do app: memória, processador e de quem cada um é filho.
import { spawn } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as espera } from 'node:timers/promises'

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
export function familia(todos, principal) {
  const porNumero = new Map(todos.map((um) => [um.pid, um]))
  const dentro = new Set([principal])
  for (let antes = 0; antes !== dentro.size;) {
    antes = dentro.size
    for (const { pid, pai, inicio } of todos) {
      // O sistema dá de novo o número de quem já fechou: filho mais velho que o pai não é filho.
      if (dentro.has(pai) && inicio >= (porNumero.get(pai)?.inicio ?? Infinity)) {
        dentro.add(pid)
      }
    }
  }
  return todos.filter(({ pid }) => dentro.has(pid))
}

const comPapel = (todos, principal) =>
  familia(todos, principal).map(({ argumentos, pai: _pai, nome: _nome, ...um }) => ({
    ...um,
    papel: papel(argumentos, um.pid === principal)
  }))

/** O que não pode estar aberto durante a medida, dito para a pessoa. */
export function quemAtrapalha(todos) {
  const aberto = (qual) => todos.some(qual)
  return [
    ...(aberto(({ nome }) => /^PathOfExile\w*(\.exe)?$/i.test(nome)) ? ['o jogo'] : []),
    ...(aberto(
      ({ nome, argumentos }) =>
        /^PathOfNewbie(\.exe)?$/i.test(nome) ||
        (/^electron(\.exe)?$/i.test(nome) && /path-of-newbie|poe2-app/i.test(argumentos))
    )
      ? ['o Path of Newbie']
      : [])
  ]
}

/** Fecha o app e o que nasceu dele, cada um pelo número e pela hora em que abriu. Nunca pelo nome. */
export async function fecharMeus(sistema, app) {
  // Sem a lista, ao menos o próprio app fecha.
  const meus = await sistema.todos().then(
    (todos) => familia(todos, app.pid),
    () => null
  )
  if (app.exitCode === null && app.signalCode === null) {
    const saiu = new Promise((fim) => app.once('exit', fim))
    app.kill()
    await Promise.race([saiu, espera(8000, null, { ref: false })])
  }
  if (!meus) {
    throw new Error('não consegui conferir se todos os processos do app fecharam')
  }
  for (const { pid, inicio } of await sistema.todos()) {
    if (meus.some((um) => um.pid === pid && um.inicio === inicio)) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // Fechou sozinho nesse instante.
      }
    }
  }
}

function linux(pastaDeTrabalho) {
  const copia = join(pastaDeTrabalho, 'copia.json')
  let vez = 0
  writeFileSync(copia, JSON.stringify({ vez, texto: '' }))
  const numero = (texto, nome) =>
    (Number(new RegExp(`^${nome}:\\s+(\\d+) kB`, 'm').exec(texto)?.[1] ?? 0) * 1024) / MB
  async function todos() {
    const lista = []
    for (const nome of readdirSync('/proc')) {
      if (!/^\d+$/.test(nome)) {
        continue
      }
      try {
        const estado = readFileSync(`/proc/${nome}/stat`, 'utf8')
        const argumentos = readFileSync(`/proc/${nome}/cmdline`, 'utf8')
        const campos = estado.slice(estado.lastIndexOf(')') + 2).split(' ')
        lista.push({
          pid: Number(nome),
          pai: Number(campos[1]),
          // Em centésimos de segundo.
          cpuMs: (Number(campos[11]) + Number(campos[12])) * 10,
          inicio: Number(campos[19]),
          nome: basename(argumentos.split('\0')[0]),
          argumentos: argumentos.replaceAll('\0', ' ')
        })
      } catch {
        // Acabou enquanto era lido.
      }
    }
    return lista
  }
  return {
    // O Ctrl+C só é visto no Windows. Aqui um arquivo faz o papel da área de transferência.
    abrirCom: ['-r', join(import.meta.dirname, 'copia-de-mentira.cjs')],
    ambiente: { POE2_MEDIR_COPIA: copia },
    todos,
    async processos(principal) {
      return comPapel(await todos(), principal).map((um) => {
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
    // Aqui a tela é a do xvfb, que ninguém vê.
    guardarJanela: async () => {},
    janela: async () => null,
    minimizar: async (principal) => process.kill(principal, 'SIGUSR2'),
    fechar: async () => {}
  }
}

/** Um PowerShell só, aberto do começo ao fim: abrir um a cada leitura pesaria na medida. */
const AJUDANTE = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -IgnoreWarnings -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
// Põe cada janela do app fora de qualquer monitor, ainda escondida, e conta se alguma escapou.
public static class Guarda {
  delegate bool Cada(IntPtr janela, IntPtr dado);
  struct Lados { public int E, C, D, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Cada cada, IntPtr dado);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr janela, out uint processo);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr janela, out Lados lados);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr janela);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr janela);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int qual);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr modo);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr janela, IntPtr atras, int x, int y, int l, int a, uint como);
  public static int NaTela, NaFrente, Vistas;
  static readonly HashSet<IntPtr> conhecidas = new HashSet<IntPtr>();
  public static void Ligar(uint processo) {
    Thread vigia = new Thread(delegate() {
      SetThreadDpiAwarenessContext(new IntPtr(-4));
      while (true) { Olhar(processo); Thread.Sleep(5); }
    });
    vigia.IsBackground = true;
    vigia.Priority = ThreadPriority.AboveNormal;
    vigia.Start();
  }
  static void Olhar(uint processo) {
    uint dono;
    GetWindowThreadProcessId(GetForegroundWindow(), out dono);
    if (dono == processo) NaFrente++;
    int fim = GetSystemMetrics(76) + GetSystemMetrics(78);
    EnumWindows(delegate(IntPtr janela, IntPtr dado) {
      uint de; Lados onde;
      GetWindowThreadProcessId(janela, out de);
      if (de != processo || IsIconic(janela) || !GetWindowRect(janela, out onde)) return true;
      if (onde.D - onde.E < 50 || onde.B - onde.C < 50) return true;
      if (conhecidas.Add(janela)) Vistas++;
      if (onde.E >= fim) return true;
      if (IsWindowVisible(janela)) NaTela++;
      // Sem mudar o tamanho, sem dar o foco e atrás de todas.
      SetWindowPos(janela, new IntPtr(1), fim + 500, 0, 0, 0, 0x4000 | 0x0200 | 0x0010 | 0x0001);
      return true;
    }, IntPtr.Zero);
  }
}
'@
Add-Type -Namespace Medir -Name Janela -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr janela, int como);'
$antes = $null
function Copiado {
  $guardado = [Windows.Forms.DataObject]::new()
  if ([Windows.Forms.Clipboard]::ContainsText()) { $guardado.SetText([Windows.Forms.Clipboard]::GetText()) }
  if ([Windows.Forms.Clipboard]::ContainsFileDropList()) { $guardado.SetFileDropList([Windows.Forms.Clipboard]::GetFileDropList()) }
  if ([Windows.Forms.Clipboard]::ContainsImage()) { $guardado.SetImage([Windows.Forms.Clipboard]::GetImage()) }
  , $guardado
}
while ($null -ne ($linha = [Console]::In.ReadLine())) {
  $pedido, $dado = $linha -split ' ', 2
  try {
    $resposta = switch ($pedido) {
      'processos' {
        $proprio = @{}
        Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess, WorkingSetPrivate |
          ForEach-Object { $proprio[[int]$_.IDProcess] = $_.WorkingSetPrivate }
        @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name, CommandLine, CreationDate, KernelModeTime, UserModeTime, WorkingSetSize |
          ForEach-Object { [ordered]@{
            pid = $_.ProcessId; pai = $_.ParentProcessId; nome = $_.Name
            inicio = if ($_.CreationDate) { $_.CreationDate.ToFileTimeUtc() } else { 0 }
            cpuMs = ($_.KernelModeTime + $_.UserModeTime) / 10000
            emUso = $_.WorkingSetSize; proprio = $proprio[[int]$_.ProcessId]
            argumentos = if ($_.CommandLine) { $_.CommandLine } else { $_.Name } } })
      }
      'guardar' { [Guarda]::Ligar([uint32]$dado); $true }
      'janela' { @{ vistas = [Guarda]::Vistas; naTela = [Guarda]::NaTela; naFrente = [Guarda]::NaFrente } }
      'copiar' {
        if ($null -eq $antes) { $antes = Copiado }
        $texto = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($dado))
        $em = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
        [Windows.Forms.Clipboard]::SetDataObject($texto, $true, 10, 20)
        $em
      }
      # 7: minimiza sem dar a vez a outra janela.
      'minimizar' { [Medir.Janela]::ShowWindowAsync((Get-Process -Id $dado).MainWindowHandle, 7) }
      'fechar' { if ($antes -and $antes.GetFormats().Count) { [Windows.Forms.Clipboard]::SetDataObject($antes, $true, 10, 20) }; $true }
    }
    ConvertTo-Json @{ certo = $resposta } -Compress -Depth 4
  } catch { ConvertTo-Json @{ erro = $_.Exception.Message } -Compress }
}
`

function windows() {
  const ajudante = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-STA',
      '-OutputFormat',
      'Text',
      '-EncodedCommand',
      Buffer.from(AJUDANTE, 'utf16le').toString('base64')
    ],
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
  const todos = () => pedir('processos')
  return {
    abrirCom: [],
    ambiente: {},
    todos,
    processos: async (principal) =>
      comPapel(await todos(), principal).map(({ emUso, proprio, ...um }) => ({
        ...um,
        emUsoMB: emUso / MB,
        proprioMB: (proprio ?? 0) / MB
      })),
    copiar: (texto) => pedir(`copiar ${Buffer.from(texto).toString('base64')}`),
    guardarJanela: (principal) => pedir(`guardar ${principal}`),
    janela: () => pedir('janela'),
    minimizar: (principal) => pedir(`minimizar ${principal}`),
    async fechar() {
      await pedir('fechar').catch(() => {})
      ajudante.stdin.end()
    }
  }
}

export const abrirSistema = (pastaDeTrabalho) =>
  process.platform === 'win32' ? windows() : linux(pastaDeTrabalho)
