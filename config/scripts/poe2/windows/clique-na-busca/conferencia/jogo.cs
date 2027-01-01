// Um "jogo" de mentira que cobre a tela, e quem clica e olha a ordem das janelas para a prova.
//   jogo-de-mentira.exe       lê uma ordem por linha: clicar <x> <y> | ordem | sair
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

static class JogoDeMentira {
  delegate bool Cada(IntPtr janela, IntPtr dado);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cada cada, IntPtr dado);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr janela);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint o, uint x, uint y, uint dado, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint qual, uint n, IntPtr valor, uint como);

  [STAThread]
  static void Main(string[] como) {
    SetProcessDPIAware();
    // O de fábrica do Windows: quem não está na frente não toma a frente.
    SystemParametersInfo(0x2001, 0, (IntPtr)200000, 0);
    Form jogo = new Form();
    jogo.FormBorderStyle = FormBorderStyle.None;
    jogo.StartPosition = FormStartPosition.Manual;
    Rectangle tela = Screen.PrimaryScreen.Bounds;
    if (como.Length > 0) tela.Width = tela.Width / 2;
    jogo.Bounds = tela;
    jogo.BackColor = Color.Black;
    jogo.Shown += delegate {
      Console.WriteLine("jogo " + jogo.Handle);
      Thread ouve = new Thread(Ouvir);
      ouve.IsBackground = true;
      ouve.Start();
    };
    Application.Run(jogo);
  }

  static void Ouvir() {
    string linha;
    while ((linha = Console.ReadLine()) != null && linha != "sair") {
      string[] partes = linha.Split(' ');
      if (partes[0] == "clicar") {
        SetCursorPos(int.Parse(partes[1]), int.Parse(partes[2]));
        Thread.Sleep(200);
        mouse_event(2, 0, 0, 0, UIntPtr.Zero);
        Thread.Sleep(60);
        mouse_event(4, 0, 0, 0, UIntPtr.Zero);
        Thread.Sleep(700);
        Console.WriteLine("clicou");
      } else {
        List<string> todas = new List<string>();
        EnumWindows(delegate(IntPtr janela, IntPtr dado) {
          if (IsWindowVisible(janela)) todas.Add(janela.ToString());
          return true;
        }, IntPtr.Zero);
        Console.WriteLine("ordem " + GetForegroundWindow() + " " + string.Join(" ", todas.ToArray()));
      }
    }
    Environment.Exit(0);
  }
}
