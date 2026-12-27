// Toca toda vez que alguém abre para ler um dos arquivos que recebe: anota o nome e a hora em
// <registro> e volta a vigiar. Usa o aviso do próprio Windows (oplock), que segura quem abriu até ser
// solto; ver se o arquivo existe ou qual o tamanho dele não toca.
//   vigia-de-login.exe <registro> <arquivo>...
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class VigiaDeLogin {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateFileW(string nome, uint acesso, uint divide, IntPtr seguranca, uint modo, uint opcoes, IntPtr modelo);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool DeviceIoControl(IntPtr arquivo, uint pedido, IntPtr entra, int entraTamanho, IntPtr sai, int saiTamanho, IntPtr voltou, IntPtr espera);
  [DllImport("kernel32.dll")]
  static extern bool CloseHandle(IntPtr arquivo);

  const uint PedeAviso = 0x00090008; // FSCTL_REQUEST_BATCH_OPLOCK
  const int Pendente = 997;
  static string registro;
  static int prontos;

  static void Escreve(string texto) {
    lock (typeof(VigiaDeLogin)) File.AppendAllText(registro, texto + "\n", new UTF8Encoding(false));
  }

  static void Vigia(string arquivo) {
    bool primeira = true;
    int erros = 0;
    while (true) {
      IntPtr aberto = CreateFileW(arquivo, 0x80, 7, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero);
      using (ManualResetEvent tocou = new ManualResetEvent(false)) {
        NativeOverlapped pedido = new NativeOverlapped();
        pedido.EventHandle = tocou.SafeWaitHandle.DangerousGetHandle();
        IntPtr memoria = Marshal.AllocHGlobal(Marshal.SizeOf(pedido));
        Marshal.StructureToPtr(pedido, memoria, false);
        bool acabou = DeviceIoControl(aberto, PedeAviso, IntPtr.Zero, 0, IntPtr.Zero, 0, IntPtr.Zero, memoria);
        if (acabou || Marshal.GetLastWin32Error() != Pendente) {
          CloseHandle(aberto);
          erros++;
          // Alguém ainda está com ele aberto. Se não soltar, a vigia falhou, e isso também é dito.
          if (erros == 100) Escreve("SEM VIGIA " + arquivo);
          Thread.Sleep(50);
          continue;
        }
        erros = 0;
        if (primeira) { primeira = false; Interlocked.Increment(ref prontos); }
        tocou.WaitOne();
        Escreve("abriu " + arquivo + " " + DateTime.Now.ToString("HH:mm:ss.fff"));
        CloseHandle(aberto);
        Marshal.FreeHGlobal(memoria);
      }
      Thread.Sleep(50);
    }
  }

  static int Main(string[] args) {
    registro = args[0];
    for (int i = 1; i < args.Length; i++) {
      string arquivo = args[i];
      Thread vigia = new Thread(() => Vigia(arquivo));
      vigia.IsBackground = true;
      vigia.Start();
    }
    while (prontos < args.Length - 1) Thread.Sleep(50);
    Escreve("vigiando");
    Thread.Sleep(Timeout.Infinite);
    return 0;
  }
}
