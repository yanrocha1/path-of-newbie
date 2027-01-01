// O jogo de mentira da conferência com o app instalado: clica, digita, copia e conta as janelas de todos.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

static class JogoDoApp {
  delegate bool Cada(IntPtr janela, IntPtr dado);
  [DllImport("user32.dll")] static extern bool EnumWindows(Cada cada, IntPtr dado);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr j);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr j);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr j, uint qual);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr j, int qual);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr j, out uint p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr j, StringBuilder n, int t);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr j, StringBuilder n, int t);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr j, int qual, out int valor, int t);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint o, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] static extern void keybd_event(byte t, byte c, uint o, UIntPtr e);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr j, int como);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr j, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(uint p);
  [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint q, uint n, IntPtr v, uint c);
  [DllImport("user32.dll")] static extern uint GetGuiResources(IntPtr p, uint qual);
  static Form jogo; static IntPtr meu; static string letras = "";

  [STAThread]
  static void Main(string[] args) {
    SetProcessDPIAware();
    SystemParametersInfo(0x2001, 0, (IntPtr)200000, 0);
    jogo = new Form(); jogo.Text = "Jogo de mentira";
    jogo.FormBorderStyle = FormBorderStyle.None; jogo.StartPosition = FormStartPosition.Manual;
    jogo.Bounds = Screen.PrimaryScreen.Bounds; jogo.BackColor = Color.Black;
    jogo.KeyPress += delegate(object q, KeyPressEventArgs t) { if (t.KeyChar > ' ') letras += t.KeyChar; };
    jogo.Shown += delegate { meu = jogo.Handle; Console.WriteLine("jogo " + meu); Thread o = new Thread(Ouvir); o.IsBackground = true; o.Start(); };
    Application.Run(jogo);
  }
  static string Classe(IntPtr j) { StringBuilder n = new StringBuilder(200); GetClassName(j, n, 200); return n.ToString(); }
  static string Titulo(IntPtr j) { StringBuilder n = new StringBuilder(200); GetWindowText(j, n, 200); return n.ToString(); }
  static string Uma(IntPtr j) {
    uint p; GetWindowThreadProcessId(j, out p); int coberta; DwmGetWindowAttribute(j, 14, out coberta, 4);
    int mais = GetWindowLong(j, -20); bool v = IsWindowVisible(j);
    // A regra do Windows para a barra de tarefas e o Alt+Tab.
    bool naBarra = v && coberta == 0 && ((mais & 0x40000) != 0 || ((mais & 0x80) == 0 && (mais & 0x8000000) == 0 && GetWindow(j, 4) == IntPtr.Zero));
    return "{\"h\":\"" + j + "\",\"pid\":" + p + ",\"classe\":\"" + Classe(j).Replace("\\", "/").Replace("\"", "") + "\",\"titulo\":\"" + Titulo(j).Replace("\\", "/").Replace("\"", "") + "\",\"visivel\":" + (v ? "true" : "false") + ",\"minimizada\":" + (IsIconic(j) ? "true" : "false") + ",\"naBarra\":" + (naBarra ? "true" : "false") + "}";
  }
  static void Tecla(byte t) { keybd_event(t, 0, 0, UIntPtr.Zero); Thread.Sleep(30); keybd_event(t, 0, 2, UIntPtr.Zero); Thread.Sleep(40); }
  static void Ouvir() {
    string linha; bool primeiro = true;
    while ((linha = Console.ReadLine()) != null && linha != "sair") {
      string[] p = linha.Split(' '); string r = "ok";
      try {
        if (p[0] == "clicar" || p[0] == "mover") {
          for (int n = 0; n < 5; n++) {
            SetCursorPos(int.Parse(p[1]), int.Parse(p[2])); Thread.Sleep(150);
            mouse_event(1, 1, 0, 0, UIntPtr.Zero); Thread.Sleep(80);
            if (p[0] == "mover") break;
            mouse_event(2, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(60); mouse_event(4, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(450);
            if (!primeiro || GetForegroundWindow() == meu) break;
            string c = Classe(GetForegroundWindow());
            if (c.StartsWith("CASCADIA") || c.StartsWith("Console")) ShowWindow(GetForegroundWindow(), 0);
            Thread.Sleep(400);
          }
          if (p[0] == "clicar") primeiro = false;
        } else if (p[0] == "teclar") { foreach (char c in p[1]) Tecla((byte)char.ToUpperInvariant(c)); Thread.Sleep(200); }
        else if (p[0] == "tecla") { Tecla(byte.Parse(p[1])); Thread.Sleep(300); }
        else if (p[0] == "alttab") { keybd_event(0x12, 0, 0, UIntPtr.Zero); Thread.Sleep(60); Tecla(0x09); Thread.Sleep(400); keybd_event(0x12, 0, 2, UIntPtr.Zero); Thread.Sleep(900); }
        else if (p[0] == "tabs") { keybd_event(0x12, 0, 0, UIntPtr.Zero); Thread.Sleep(60); for (int n = 0; n < int.Parse(p[1]); n++) { Tecla(0x09); Thread.Sleep(250); } keybd_event(0x12, 0, 2, UIntPtr.Zero); Thread.Sleep(900); }
        else if (p[0] == "letras") r = letras;
        else if (p[0] == "copiar") { string t = Encoding.UTF8.GetString(Convert.FromBase64String(p[1])); jogo.Invoke((MethodInvoker)delegate { Clipboard.SetDataObject(t, true, 10, 100); }); }
        else if (p[0] == "abrir") { System.Diagnostics.ProcessStartInfo c = new System.Diagnostics.ProcessStartInfo(Encoding.UTF8.GetString(Convert.FromBase64String(p[1]))); c.UseShellExecute = true; System.Diagnostics.Process.Start(c); Thread.Sleep(5000); }
        else if (p[0] == "mensagem") { uint pid; GetWindowThreadProcessId((IntPtr)long.Parse(p[1]), out pid); if (p.Length < 6) AllowSetForegroundWindow(pid); r = PostMessage((IntPtr)long.Parse(p[1]), uint.Parse(p[2]), (IntPtr)long.Parse(p[3]), (IntPtr)long.Parse(p[4])).ToString(); Thread.Sleep(300); }
        else if (p[0] == "foto") { Rectangle b = Screen.PrimaryScreen.Bounds; using (Bitmap i = new Bitmap(b.Width, b.Height)) { using (Graphics g = Graphics.FromImage(i)) g.CopyFromScreen(b.Location, Point.Empty, b.Size); i.Save(Encoding.UTF8.GetString(Convert.FromBase64String(p[1])));
          // O registro da rodada leva a foto, em pequeno: é o que dá para ler de fora.
          using (Bitmap m = new Bitmap(i, b.Width * 3 / 4, b.Height * 3 / 4)) using (System.IO.MemoryStream s = new System.IO.MemoryStream()) { m.Save(s, System.Drawing.Imaging.ImageFormat.Jpeg); r = Convert.ToBase64String(s.ToArray()); } } }
        else if (p[0] == "peso") { System.Diagnostics.Process a = System.Diagnostics.Process.GetProcessById(int.Parse(p[1])); r = "{\"mb\":" + (a.PrivateMemorySize64 / 1048576) + ",\"user\":" + GetGuiResources(a.Handle, 1) + ",\"gdi\":" + GetGuiResources(a.Handle, 0) + ",\"handles\":" + a.HandleCount + "}"; }
        else if (p[0] == "barra") {
          // O clique no botão do app na barra de tarefas, pedido ao próprio Windows.
          r = "não achei o botão";
          foreach (System.Windows.Automation.AutomationElement barra in System.Windows.Automation.AutomationElement.RootElement.FindAll(System.Windows.Automation.TreeScope.Children, new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.ClassNameProperty, "Shell_TrayWnd")))
            foreach (System.Windows.Automation.AutomationElement b in barra.FindAll(System.Windows.Automation.TreeScope.Descendants, new System.Windows.Automation.PropertyCondition(System.Windows.Automation.AutomationElement.ControlTypeProperty, System.Windows.Automation.ControlType.Button))) {
              object como; if (!b.Current.Name.Contains("Path of Newbie")) continue;
              if (b.TryGetCurrentPattern(System.Windows.Automation.InvokePattern.Pattern, out como)) { ((System.Windows.Automation.InvokePattern)como).Invoke(); r = "apertei: " + b.Current.Name; break; }
              if (b.TryGetCurrentPattern(System.Windows.Automation.TogglePattern.Pattern, out como)) { ((System.Windows.Automation.TogglePattern)como).Toggle(); r = "apertei: " + b.Current.Name; break; }
            }
        }
        else if (p[0] == "frente") r = Uma(GetForegroundWindow());
        else if (p[0] == "janelas") { List<string> t = new List<string>(); EnumWindows(delegate(IntPtr j, IntPtr d) { t.Add(Uma(j)); return true; }, IntPtr.Zero); r = "[" + string.Join(",", t.ToArray()) + "]"; }
      } catch (Exception e) { r = "ERRO " + e.Message.Replace("\n", " ").Replace("\r", " "); }
      Console.WriteLine(r);
    }
    Environment.Exit(0);
  }
}
