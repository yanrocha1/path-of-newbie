// Programa de mentira com o nome de uma IA. Anota o que recebeu do Windows e não fala com ninguém.
// Sabe só o bastante para entrar numa conta de mentira e responder uma pergunta: entrega o endereço da
// página, espera a "pessoa" autorizar (o provar-app-instalado.mjs cria autorizou-<nome>.txt) e guarda o
// login na casa que o app deu. Enquanto espera, anota quem abrir aquela página, mesmo que feche logo.
// O provar-instalador.ps1 compila isto na máquina do GitHub, como claude, codex, opencode e navegador.
using System;
using System.Collections;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class IaDeMentira {
  static string programa = Process.GetCurrentProcess().MainModule.FileName;
  static string nome = Path.GetFileNameWithoutExtension(programa).ToLowerInvariant();
  static string casa;
  static string sessao;

  static int Main(string[] args) {
    string tudo = string.Join(" ", args).Replace("\r", " ").Replace("\n", " ");
    Anota(tudo);
    if (Array.IndexOf(args, "--version") >= 0) {
      Console.WriteLine(nome == "codex" ? "codex-cli 0.150.0" : nome == "opencode" ? "1.18.31" : "2.1.357 (Claude Code)");
      return 0;
    }
    if (nome == "opencode" && Array.IndexOf(args, "models") >= 0) {
      Console.WriteLine("mentira/modelo\n{\n  \"name\": \"Modelo de mentira\"\n}");
      return 0;
    }
    if (nome == "opencode" && Array.IndexOf(args, "acp") >= 0) return Conversa(OpenCode);
    casa = Environment.GetEnvironmentVariable(nome == "claude" ? "CLAUDE_CONFIG_DIR" : "CODEX_HOME");
    if (!string.IsNullOrEmpty(casa)) {
      if (nome == "claude" && tudo.Contains("auth status")) {
        Console.WriteLine(Entrou()
          ? "{\"loggedIn\":true,\"authMethod\":\"claude.ai\",\"email\":\"claude@mentira.exemplo\",\"orgId\":\"org-mentira\",\"orgName\":\"Mentira\",\"subscriptionType\":\"pro\"}"
          : "{\"loggedIn\":false,\"authMethod\":\"none\"}");
        return Entrou() ? 0 : 1;
      }
      if (nome == "claude" && tudo.Contains("stream-json")) {
        sessao = Regex.Match(tudo, "--(?:session-id|resume)[ =]([0-9a-f-]{36})").Groups[1].Value;
        return Conversa(Claude);
      }
      if (nome == "codex" && tudo.Contains("app-server")) return Conversa(Codex);
    }
    // Um navegador fica aberto um pouco.
    Thread.Sleep(3000);
    return 1;
  }

  static int Conversa(Action<string> entende) {
    Console.InputEncoding = new UTF8Encoding(false);
    string linha;
    while ((linha = Console.In.ReadLine()) != null) entende(linha);
    return 0;
  }

  // A resposta diz se a pergunta da prova chegou de verdade.
  static string Resposta(string linha) {
    return "Resposta de mentira do " + nome + (linha.Contains("oi da prova") ? ": ouvi a pergunta" : ": sem a pergunta");
  }

  static void Anota(string tudo) {
    string pasta = Path.Combine(Path.GetDirectoryName(programa), "registro");
    Directory.CreateDirectory(pasta);
    StringBuilder texto = new StringBuilder("# " + tudo + "\n");
    foreach (DictionaryEntry item in Environment.GetEnvironmentVariables()) {
      texto.Append(item.Key + "=" + item.Value.ToString().Replace("\r", " ").Replace("\n", " ") + "\n");
    }
    string arquivo = Path.Combine(pasta, nome + "-" + Process.GetCurrentProcess().Id + "-" + DateTime.Now.Ticks);
    File.WriteAllText(arquivo + ".parte", texto.ToString(), new UTF8Encoding(false));
    File.Move(arquivo + ".parte", arquivo + ".txt");
  }

  static string Login() { return Path.Combine(casa, nome == "claude" ? ".credentials.json" : "auth.json"); }
  static bool Entrou() { return File.Exists(Login()); }

  static void Diz(string texto) {
    lock (nome) { Console.Out.Write(texto + "\n"); Console.Out.Flush(); }
  }

  // Quem tiver o endereço da página na linha de comando está abrindo a página. O navegador.exe é o nosso.
  static void VigiaPagina() {
    ManualResetEvent olhou = new ManualResetEvent(false);
    Thread vigia = new Thread(() => {
      string pasta = Path.Combine(Path.GetDirectoryName(programa), "registro");
      ManagementObjectSearcher busca = new ManagementObjectSearcher(
        "SELECT Name, ProcessId FROM Win32_Process WHERE CommandLine LIKE '%state=mentira%' AND Name <> 'navegador.exe'");
      while (true) {
        foreach (ManagementBaseObject achado in busca.Get()) {
          File.WriteAllText(Path.Combine(pasta, "pagina-" + achado["ProcessId"] + ".txt"), achado["Name"].ToString());
        }
        olhou.Set();
        Thread.Sleep(100);
      }
    });
    vigia.IsBackground = true;
    vigia.Start();
    if (!olhou.WaitOne(20000)) throw new Exception("não consegui vigiar quem abre a página");
  }

  static void QuandoAutorizar(Action pronto) {
    Thread espera = new Thread(() => {
      while (!File.Exists(Path.Combine(Path.GetDirectoryName(programa), "autorizou-" + nome + ".txt"))) Thread.Sleep(200);
      pronto();
    });
    espera.IsBackground = true;
    espera.Start();
  }

  static void Claude(string linha) {
    if (sessao != "" && Regex.IsMatch(linha, "\"type\":\\s*\"user\"")) {
      Func<string> marca = () => ",\"session_id\":\"" + sessao + "\",\"uuid\":\"" + Guid.NewGuid() + "\"";
      Diz(linha.Substring(0, linha.LastIndexOf('}')) + (linha.Contains("\"session_id\"") ? "" : ",\"session_id\":\"" + sessao + "\"") + ",\"isReplay\":true}");
      Diz("{\"type\":\"system\",\"subtype\":\"init\",\"cwd\":\"x\",\"tools\":[],\"mcp_servers\":[],\"model\":\"claude-opus-5-6\",\"permissionMode\":\"default\",\"slash_commands\":[],\"apiKeySource\":\"none\"" + marca() + "}");
      Diz("{\"type\":\"assistant\",\"parent_tool_use_id\":null,\"message\":{\"id\":\"msg_mentira\",\"type\":\"message\",\"role\":\"assistant\",\"model\":\"claude-opus-5-6\",\"content\":[{\"type\":\"text\",\"text\":\"" + Resposta(linha) + "\"}],\"stop_reason\":\"end_turn\",\"usage\":{\"input_tokens\":1,\"output_tokens\":1}}" + marca() + "}");
      Diz("{\"type\":\"result\",\"subtype\":\"success\",\"is_error\":false,\"duration_ms\":1,\"duration_api_ms\":1,\"num_turns\":1,\"result\":\"ok\",\"total_cost_usd\":0,\"usage\":{\"input_tokens\":1,\"output_tokens\":1}" + marca() + "}");
      Diz("{\"type\":\"system\",\"subtype\":\"session_state_changed\",\"state\":\"idle\"" + marca() + "}");
      return;
    }
    string id = Regex.Match(linha, "\"request_id\":\"([^\"]*)\"").Groups[1].Value;
    if (id == "") return;
    Action<string> responde = corpo => Diz(
      "{\"type\":\"control_response\",\"response\":{\"subtype\":\"success\",\"request_id\":\"" + id + "\",\"response\":" + corpo + "}}");
    if (linha.Contains("claude_authenticate")) {
      VigiaPagina();
      string pagina = "https://claude.com/cai/oauth/authorize?code=true&state=mentira&redirect_uri=";
      responde("{\"manualUrl\":\"" + pagina + "https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback\",\"automaticUrl\":\"" + pagina + "http%3A%2F%2Flocalhost%3A58935%2Fcallback\"}");
    } else if (linha.Contains("wait_for_completion")) {
      QuandoAutorizar(() => {
        File.WriteAllText(Path.Combine(casa, ".claude.json"), "{\"oauthAccount\":{\"accountUuid\":\"00000000-0000-4000-8000-000000000001\",\"emailAddress\":\"claude@mentira.exemplo\",\"organizationUuid\":\"00000000-0000-4000-8000-000000000002\",\"organizationName\":\"Mentira\"},\"hasCompletedOnboarding\":true}");
        File.WriteAllText(Login(), "{\"claudeAiOauth\":{\"accessToken\":\"x\",\"refreshToken\":\"x\",\"expiresAt\":4102444800000,\"scopes\":[\"user:inference\",\"user:profile\"],\"subscriptionType\":\"pro\"}}");
        responde("{\"account\":{}}");
      });
    } else if (linha.Contains("get_usage")) {
      responde("{\"subscription_type\":\"pro\",\"rate_limits\":null}");
    } else {
      responde("{\"commands\":[],\"models\":[]" + (Entrou() ? ",\"account\":{\"email\":\"claude@mentira.exemplo\",\"subscriptionType\":\"pro\"}" : "") + "}");
    }
  }

  static string Base64(string texto) {
    return Convert.ToBase64String(Encoding.UTF8.GetBytes(texto)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
  }

  static void Codex(string linha) {
    string id = Regex.Match(linha, "\"id\":(\"[^\"]*\"|\\d+)").Groups[1].Value;
    if (id == "") return;
    Action<string> responde = corpo => Diz("{\"id\":" + id + "," + corpo + "}");
    if (linha.Contains("\"initialize\"")) {
      responde("\"result\":{\"userAgent\":\"mentira\"}");
    } else if (linha.Contains("account/login/start")) {
      VigiaPagina();
      responde("\"result\":{\"type\":\"chatgpt\",\"loginId\":\"mentira\",\"authUrl\":\"https://auth.openai.com/oauth/authorize?state=mentira&redirect_uri=http%3A%2F%2Flocalhost%3A1455%2Fauth%2Fcallback\"}");
      QuandoAutorizar(() => {
        string selo = Base64("{\"alg\":\"none\"}") + "." + Base64("{\"email\":\"codex@mentira.exemplo\",\"exp\":4102444800,\"https://api.openai.com/auth\":{\"chatgpt_account_id\":\"mentira\",\"chatgpt_plan_type\":\"plus\"}}") + ".x";
        File.WriteAllText(Login(), "{\"auth_mode\":\"chatgpt\",\"OPENAI_API_KEY\":null,\"tokens\":{\"id_token\":\"" + selo + "\",\"access_token\":\"" + selo + "\",\"refresh_token\":\"x\",\"account_id\":\"mentira\"},\"last_refresh\":\"2026-12-24T00:00:00Z\"}");
        Diz("{\"method\":\"account/login/completed\",\"params\":{\"loginId\":\"mentira\",\"success\":true,\"error\":null}}");
      });
    } else if (linha.Contains("account/read")) {
      responde("\"result\":{\"account\":" + (Entrou() ? "{\"type\":\"chatgpt\",\"email\":\"codex@mentira.exemplo\",\"planType\":\"plus\"}" : "null") + ",\"requiresOpenaiAuth\":true}");
    } else if (linha.Contains("\"thread/start\"") || linha.Contains("\"thread/resume\"")) {
      responde("\"result\":{\"thread\":{\"id\":\"conversa-mentira\",\"ephemeral\":true},\"instructionSources\":[],\"model\":\"mentira\"}");
    } else if (linha.Contains("\"model/list\"")) {
      responde("\"result\":{\"data\":[{\"model\":\"mentira\",\"displayName\":\"Modelo de mentira\",\"isDefault\":true,\"supportedReasoningEfforts\":[]}],\"nextCursor\":null}");
    } else if (linha.Contains("\"config/read\"")) {
      responde("\"result\":{\"config\":{},\"origins\":{}}");
    } else if (linha.Contains("\"skills/extraRoots/set\"")) {
      responde("\"result\":{}");
    } else if (Regex.IsMatch(linha, "\"(skills/list|thread/turns/list|thread/backgroundTerminals/list)\"")) {
      responde("\"result\":{\"data\":[],\"nextCursor\":null}");
    } else if (linha.Contains("\"turn/start\"")) {
      string daPessoa = Regex.Match(linha, "\"clientUserMessageId\":(\"[^\"]*\")").Groups[1].Value;
      Action<string, string> avisa = (metodo, corpo) => Diz("{\"method\":\"" + metodo + "\",\"params\":{\"threadId\":\"conversa-mentira\"," + corpo + "}}");
      string vez = "\"turnId\":\"vez-mentira\",\"item\":";
      string pergunta = vez + "{\"type\":\"userMessage\",\"id\":\"pergunta\",\"clientId\":" + (daPessoa == "" ? "null" : daPessoa) + ",\"content\":[]}";
      responde("\"result\":{\"turn\":{\"id\":\"vez-mentira\",\"status\":\"inProgress\"}}");
      avisa("thread/status/changed", "\"status\":{\"type\":\"active\"}");
      avisa("turn/started", "\"turn\":{\"id\":\"vez-mentira\",\"status\":\"inProgress\"}");
      avisa("item/started", pergunta);
      avisa("item/completed", pergunta);
      avisa("item/started", vez + "{\"type\":\"agentMessage\",\"id\":\"resposta\",\"text\":\"\"}");
      avisa("item/completed", vez + "{\"type\":\"agentMessage\",\"id\":\"resposta\",\"text\":\"" + Resposta(linha) + "\"}");
      avisa("thread/status/changed", "\"status\":{\"type\":\"idle\"}");
      avisa("turn/completed", "\"turn\":{\"id\":\"vez-mentira\",\"status\":\"completed\"}");
    } else {
      responde("\"error\":{\"code\":-32601,\"message\":\"mentira\"}");
    }
  }

  static void OpenCode(string linha) {
    string id = Regex.Match(linha, "\"id\":(\"[^\"]*\"|\\d+)").Groups[1].Value;
    string metodo = Regex.Match(linha, "\"method\":\"([^\"]*)\"").Groups[1].Value;
    if (id == "" || metodo == "") return;
    Action<string> responde = corpo => Diz("{\"jsonrpc\":\"2.0\",\"id\":" + id + "," + corpo + "}");
    if (metodo == "initialize") {
      responde("\"result\":{\"protocolVersion\":1,\"agentCapabilities\":{\"loadSession\":true,\"promptCapabilities\":{\"image\":true}},\"agentInfo\":{\"name\":\"OpenCode\",\"version\":\"1.18.31\"}}");
    } else if (metodo == "session/new") {
      responde("\"result\":{\"sessionId\":\"ses_mentira\",\"models\":{\"currentModelId\":\"mentira/modelo\",\"availableModels\":[{\"modelId\":\"mentira/modelo\",\"name\":\"Modelo de mentira\"}]}}");
    } else if (metodo == "session/load" || metodo.StartsWith("session/set_")) {
      responde("\"result\":{}");
    } else if (metodo == "session/prompt") {
      Diz("{\"jsonrpc\":\"2.0\",\"method\":\"session/update\",\"params\":{\"sessionId\":\"ses_mentira\",\"update\":{\"sessionUpdate\":\"agent_message_chunk\",\"messageId\":\"msg_mentira\",\"content\":{\"type\":\"text\",\"text\":\"" + Resposta(linha) + "\"}}}}");
      responde("\"result\":{\"stopReason\":\"end_turn\",\"usage\":{\"inputTokens\":1,\"outputTokens\":1,\"totalTokens\":2},\"_meta\":{}}");
    } else {
      responde("\"error\":{\"code\":-32601,\"message\":\"mentira\"}");
    }
  }
}
