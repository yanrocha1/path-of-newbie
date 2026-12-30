// Anota toda vez que uma janela de um dos programas dados aparece num monitor ou fica na frente.
//   vigia-de-janela.exe <registro> <programa>...
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

static class VigiaDeJanela {
  delegate bool Cada(IntPtr janela, IntPtr dado);
  struct Lados { public int E, C, D, B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Cada cada, IntPtr dado);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr janela, out uint processo);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr janela, out Lados lados);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr janela);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr janela);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr janela, uint como);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

  static void Main(string[] args) {
    SetProcessDPIAware();
    HashSet<string> ditas = new HashSet<string>();
    Dictionary<uint, string> nomes = new Dictionary<uint, string>();
    Action<string, IntPtr> anota = delegate(string como, IntPtr janela) {
      uint processo;
      GetWindowThreadProcessId(janela, out processo);
      if (processo == 0) return;
      string nome;
      if (!nomes.TryGetValue(processo, out nome)) {
        try { nome = Process.GetProcessById((int)processo).ProcessName; } catch { return; }
        nomes[processo] = nome;
      }
      if (Array.IndexOf(args, nome) < 1) return;
      if (ditas.Add(como + janela)) File.AppendAllText(args[0], como + " " + nome + " " + DateTime.Now.ToString("HH:mm:ss.fff") + "\n");
    };
    while (true) {
      anota("frente", GetForegroundWindow());
      EnumWindows(delegate(IntPtr janela, IntPtr dado) {
        Lados onde;
        if (IsWindowVisible(janela) && !IsIconic(janela) && GetWindowRect(janela, out onde) &&
            onde.D - onde.E >= 50 && onde.B - onde.C >= 50 && MonitorFromWindow(janela, 0) != IntPtr.Zero) anota("tela", janela);
        return true;
      }, IntPtr.Zero);
      Thread.Sleep(5);
    }
  }
}
