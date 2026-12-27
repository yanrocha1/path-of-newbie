// Vira opencode2.exe na máquina do GitHub: só abre o ia-do-roteiro.mjs com o Node. O app limpa o
// ambiente das IAs, então o caminho de cada coisa vem do abrir-ia.txt, ao lado deste programa.
using System;
using System.Diagnostics;
using System.IO;

static class AbrirIa {
  static int Main(string[] args) {
    string pasta = Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);
    string[] linhas = File.ReadAllLines(Path.Combine(pasta, "abrir-ia.txt"));
    string tudo = "\"" + linhas[1] + "\"";
    foreach (string parte in args) tudo += " \"" + parte.Replace("\"", "\\\"") + "\"";
    var como = new ProcessStartInfo(linhas[0], tudo) { UseShellExecute = false };
    como.EnvironmentVariables["POE2_ROTEIRO_IA"] = pasta;
    using (var ia = Process.Start(como)) {
      ia.WaitForExit();
      return ia.ExitCode;
    }
  }
}
