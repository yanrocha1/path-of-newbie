// Um "jogo" de mentira que cobre a tela, e quem clica, digita e olha a ordem das janelas para a prova.
//   jogo-de-mentira.exe [meia]   lê uma ordem por linha e responde cada uma:
//   clicar <x> <y> | teclar <letras> | letras | cliques | esperar <ms> | ordem | foto <arquivo em base64> | sair
// Só para máquina descartável: o que ficar na frente do jogo, como o terminal dela, é escondido.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class JogoDeMentira {
  delegate bool Cada(IntPtr janela, IntPtr dado);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cada cada, IntPtr dado);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr janela);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr janela, int como);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint o, uint x, uint y, uint dado, UIntPtr extra);
  [DllImport("user32.dll")] static extern void keybd_event(byte tecla, byte codigo, uint o, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint qual, uint n, IntPtr valor, uint como);

  static IntPtr jogo;
  static string letras = "";
  static int cliques = 0;

  [STAThread]
  static void Main(string[] como) {
    if (Environment.GetEnvironmentVariable("CI") == null) {
      Console.Error.WriteLine("Esta prova mexe no mouse e esconde janelas: só roda na máquina descartável.");
      Environment.Exit(1);
    }
    SetProcessDPIAware();
    // O de fábrica do Windows: quem não está na frente não toma a frente.
    SystemParametersInfo(0x2001, 0, (IntPtr)200000, 0);
    Form janela = new Form();
    janela.FormBorderStyle = FormBorderStyle.None;
    janela.StartPosition = FormStartPosition.Manual;
    Rectangle tela = Screen.PrimaryScreen.Bounds;
    if (como.Length > 0) tela.Width = tela.Width / 2;
    janela.Bounds = tela;
    janela.BackColor = Color.Black;
    janela.KeyPress += delegate(object quem, KeyPressEventArgs tecla) { letras += tecla.KeyChar; };
    janela.MouseDown += delegate { cliques++; };
    janela.Shown += delegate {
      jogo = janela.Handle;
      Console.WriteLine("jogo " + jogo);
      Thread ouve = new Thread(Ouvir);
      ouve.IsBackground = true;
      ouve.Start();
    };
    Application.Run(janela);
  }

  static void Clicar(int x, int y) {
    SetCursorPos(x, y);
    Thread.Sleep(150);
    mouse_event(2, 0, 0, 0, UIntPtr.Zero);
    Thread.Sleep(60);
    mouse_event(4, 0, 0, 0, UIntPtr.Zero);
    Thread.Sleep(450);
  }

  static void Ouvir() {
    bool primeiro = true;
    string linha;
    while ((linha = Console.ReadLine()) != null && linha != "sair") {
      string[] partes = linha.Split(' ');
      if (partes[0] == "clicar") {
        int x = int.Parse(partes[1]), y = int.Parse(partes[2]);
        Clicar(x, y);
        for (int n = 0; primeiro && n < 5 && GetForegroundWindow() != jogo; n++) {
          ShowWindow(GetForegroundWindow(), 0);
          Thread.Sleep(400);
          Clicar(x, y);
        }
        primeiro = false;
        Console.WriteLine("clicou");
      } else if (partes[0] == "teclar") {
        foreach (char letra in partes[1].ToUpperInvariant()) {
          keybd_event((byte)letra, 0, 0, UIntPtr.Zero);
          Thread.Sleep(30);
          keybd_event((byte)letra, 0, 2, UIntPtr.Zero);
          Thread.Sleep(30);
        }
        Thread.Sleep(200);
        Console.WriteLine("teclou");
      } else if (partes[0] == "foto") {
        Rectangle tela = Screen.PrimaryScreen.Bounds;
        using (Bitmap foto = new Bitmap(tela.Width, tela.Height)) {
          using (Graphics nela = Graphics.FromImage(foto)) nela.CopyFromScreen(tela.Location, Point.Empty, tela.Size);
          foto.Save(Encoding.UTF8.GetString(Convert.FromBase64String(partes[1])));
        }
        Console.WriteLine("fotografou");
      } else if (partes[0] == "esperar") {
        Thread.Sleep(int.Parse(partes[1]));
        Console.WriteLine("esperou");
      } else if (partes[0] == "cliques") {
        Console.WriteLine("cliques " + cliques);
      } else if (partes[0] == "letras") {
        Console.WriteLine("letras " + letras);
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
