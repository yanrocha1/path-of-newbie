// Faz o papel da janela do jogo: quando aparece copiar.txt na pasta dada, vem para a frente e põe o
// texto na área de transferência, como o Ctrl+C do jogo. Anota em frente.txt se ficou mesmo na frente.
// O provar-roteiro.ps1 compila isto como PathOfExileSteam.exe na máquina do GitHub.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

static class JogoDeMentira {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr janela);
  [DllImport("user32.dll")] static extern void keybd_event(byte tecla, byte codigo, uint como, UIntPtr mais);

  [STAThread]
  static void Main(string[] args) {
    string pedido = Path.Combine(args[0], "copiar.txt");
    string frente = Path.Combine(args[0], "frente.txt");
    var janela = new Form { Text = "Jogo de mentira", Width = 500, Height = 300 };
    var relogio = new Timer { Interval = 300 };
    relogio.Tick += delegate {
      if (!File.Exists(pedido)) return;
      string texto;
      try {
        texto = File.ReadAllText(pedido);
        File.Delete(pedido);
      } catch (IOException) { return; }
      relogio.Stop();
      // O Windows só deixa trocar a janela da frente logo depois de uma tecla. Se ela já está na
      // frente, o Alt abriria o menu dela e pararia tudo.
      if (GetForegroundWindow() != janela.Handle) {
        keybd_event(0x12, 0, 0, UIntPtr.Zero);
        SetForegroundWindow(janela.Handle);
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        janela.Activate();
      }
      Application.DoEvents();
      // O app olha quem está na frente antes de ler a cópia.
      System.Threading.Thread.Sleep(1500);
      Clipboard.SetDataObject(texto, true, 10, 100);
      File.WriteAllText(frente, GetForegroundWindow() == janela.Handle ? "sim" : "não");
      relogio.Start();
    };
    relogio.Start();
    Application.Run(janela);
  }
}
