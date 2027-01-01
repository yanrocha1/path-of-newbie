<p align="center">
  <img src="docs/path-of-newbie/visual/readme/banner.webp" alt="Path of Newbie: your Path of Exile 2 build, one clear step at a time" width="100%">
</p>

<p align="center">
  <a href="https://github.com/yanrocha1/path-of-newbie-instalador/releases/latest"><img src="https://img.shields.io/github/v/release/yanrocha1/path-of-newbie-instalador?label=version&color=ffa764&labelColor=1b1613" alt="Latest version"></a>
  <a href="https://github.com/yanrocha1/path-of-newbie/actions/workflows/conferir.yml"><img src="https://img.shields.io/github/actions/workflow/status/yanrocha1/path-of-newbie/conferir.yml?branch=main&label=tests&labelColor=1b1613" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-ffa764?labelColor=1b1613" alt="Windows 10 and 11">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ffa764?labelColor=1b1613" alt="MIT license"></a>
</p>

<h3 align="center">
  <a href="https://github.com/yanrocha1/path-of-newbie-instalador/releases/latest/download/PathOfNewbie-Setup.exe">Download for Windows</a>
  &nbsp;·&nbsp;
  <a href="#what-it-does">What it does</a>
  &nbsp;·&nbsp;
  <a href="#run-it-from-the-code">Run the code</a>
  &nbsp;·&nbsp;
  <a href="#help-out">Help out</a>
</h3>

Path of Newbie is a free Windows app for people who enjoy Path of Exile 2 and get lost in it. Bring the build you follow: drop the files of the guide, or paste a link or a code. The app tells you which passive point to take next, what to do in the campaign, and whether the item you just picked up is any good for you.

It works without any AI. If you want one, pick a bot and give it a name. It waits in the bar on the left, and one click opens the conversation beside your build.

![The Playing tab: the next passive point, the tree with both weapon sets, and the gear of a made-up character with its numbers](docs/path-of-newbie/visual/readme/playing.webp)

<sub>Every build, item and price in these pictures is made up.</sub>

## What it does

| Part                | What you get                                                                                                                                                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Playing**         | Your next passive point, the gear you wear with its numbers, and how much is left to finish the build. Press a weapon set and the map goes to its points. In the endgame, how your last map went.                                                                                                                                |
| **Leveling**        | The campaign step by step, made by the app from the build you brought: the next step, the gems of each act and when to change gear. It asks once if you took every bonus so far. No spoilers until you ask for them.                                                                                                             |
| **Build**           | What you wear and the goal, laid out like the inventory in the game, for both weapon sets. Your numbers, from the Path of Building engine, show as soon as you open the app. Your attributes are an estimate until you type the ones the game shows.                                                                             |
| **Tree**            | The path of the build, with each weapon set in its own color and shape, and a list of every named point still to come. One click puts it in the tree planner inside the game, and the app keeps it up to date.                                                                                                                   |
| **Item copy**       | Press Ctrl+C on an item in the game. A card tells you if it beats what you wear, even if it is another type of weapon, and what people ask for it.                                                                                                                                                                               |
| **Atlas**           | The main tree is a map you drag and zoom. It shows the next point, which option to pick and all that comes after. Breach, Delirium, Ritual and the others have routes too. **Masters** shows the four options worth taking from each master, and which one comes next.                                                           |
| **What to improve** | Press **What do I improve?** for up to five steps, in order: what is broken, what is free, then what to buy. If it does not know all the pieces you wear, it asks you to copy those first. No AI needed. With one, you can also get a shopping list with how much to pay at most. The links open the trade site in your browser. |
| **Item filter**     | A filter on top of the newest NeverSink that also shows what your build is looking for. The app warns you if the game has another one loaded.                                                                                                                                                                                    |
| **Over the game**   | A small card, a panel you open with F6, and a window for your second screen.                                                                                                                                                                                                                                                     |

The app follows the game by reading the log file the game writes on your PC. The points you take in the passive tree and in the Atlas mark themselves. So do the campaign's point rewards, if your game is in English. You can turn this off. All your characters in the same league share one Atlas.

The app speaks English and Portuguese. Names of items, gems and points stay in the language of your game, so you find them there. What they do comes in the language of the app, or in English if you prefer. Search finds a point in either language.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/path-of-newbie/visual/readme/leveling.webp" alt="The Leveling tab, with the road of the campaign, the next gem to swap and the gems of the act"><br>
      <b>Leveling</b><br>The next step and the gems of the act, straight from your build. Places stay hidden until you ask.
    </td>
    <td width="50%" valign="top">
      <img src="docs/path-of-newbie/visual/readme/build.webp" alt="The Build tab, with the gear you wear laid out like the inventory in the game, and what the build asks for in the chosen slot"><br>
      <b>Build</b><br>The places of the game's inventory, with a mark on what is left to change.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/path-of-newbie/visual/readme/tree.webp" alt="The Tree tab, with the points of each weapon set in its own color and shape"><br>
      <b>Tree</b><br>An indigo diamond marks weapon set 1, an old gold hexagon marks weapon set 2. The points to come are listed beside the map.
    </td>
    <td width="50%" valign="top">
      <img src="docs/path-of-newbie/visual/readme/atlas.webp" alt="The Atlas tab, with the main tree as a map and the next point marked"><br>
      <b>Atlas</b><br>A map you drag and zoom, with the next point and the option to pick.
    </td>
  </tr>
</table>

### Bringing your build

![The Build tab with four phases of a made-up guide in level order, the one that is missing, and the guide open beside](docs/path-of-newbie/visual/readme/bring.webp)

No AI needed. Open the guide on Maxroll, press **Build File Export** in each phase, and drop the `.build` files in the app, all at once. It puts them in level order and makes one build of them. If it is not sure where a phase begins, it asks you. If the files come from two guides, it asks which one to use. It shows when some levels have no phase, and if you also drop the guide's page saved with Ctrl+S, it says which phases of the guide are missing.

A Path of Building file, code or link works too. The builds you already had stay in your list.

The **Leveling** tab comes out of that build by itself. The more phases you bring, the more it has to tell. If you use an AI, you can ask it to complete the rest.

### The card over the game

<img src="docs/path-of-newbie/visual/readme/item-card.webp" alt="The item card: asking price for similar wands, and what changes in the damage of Essence Drain, mana and life" width="420">

Copy an item with Ctrl+C and the card shows up over the game: what people ask for similar ones they sell on the spot, whether it is worth using, and what goes up or down. When a line of the item could make it worth more and there is nothing like it to compare, the card says "from" a price, or that it cannot tell, and names the line. The damage comes with the name of the skill. It works on Waystones, Tablets, relics and currency too.

If you want to see the ads yourself, choose **Medium** (a column beside your inventory) or **Full** (a large window) in Settings, or press F9 for the last item you copied. It shows the same value as the card, and the ten cheapest ads of the search that value came from, each with only what is better or worse than yours. Tick or untick a line, or change a number, and press Search: the list is then of your search, and the value stays. Asking prices are not sales, so the app never calls the cheapest one the value of your item.

<img src="docs/path-of-newbie/visual/readme/whole-search.webp" alt="The whole search: the lines of a ring on the left, and ten rings for sale on the right with what is better than yours" width="840">

Inside the app, the same card has **Adjust the search**: tick the lines of the item that matter, set the least and the most of each one, and search again. The value it found first is one press away.

### The optional AI

- Use the account you already have with **ChatGPT**, **Claude** or **Gemini**, a **free** option through OpenCode, or your own **API key** (DeepSeek, OpenRouter, Google AI Studio). Gemini and API keys are new and still being tested.
- It knows your build and does the math with the same engine, so it can compare two items or try another path and show the numbers before and after.
- It finds any item on the trade site when you ask: gear, tablets, waystones, gems, jewels.
- You choose how much of your computer it can reach. By default it asks before doing anything that matters.

## Install

1. [Download the installer](https://github.com/yanrocha1/path-of-newbie-instalador/releases/latest/download/PathOfNewbie-Setup.exe) (about 220 MB, no account needed) and open it.
2. If Windows shows a blue screen, press **More info**, then **Run anyway**. The app is new and has no paid signature yet.
3. Say if you want an AI, make your bot if you do, and bring your build: the files of the guide, a link or a code.

It needs 64-bit Windows 10 or 11. This is a test version, so expect bugs. The bug button inside the app sends us a report, and you read all of it before it goes.

## What it never does

- It never buys, whispers, moves or clicks in the game for you.
- It never asks for a password. You sign in on the AI company's own page.
- It does not know who you are. It only counts how many people use it, and you can turn that off.

**What it counts:** to know how many people use it, the app says it is open when it starts and every 15 minutes. Only three things leave your PC: a number the app drew at random, the app version and the fact that it is open. The number is not tied to you or your computer. It never sends your name, account, character, build, items, conversations, league, language or folders. The service does not keep your internet address, and it erases the number within 35 days; only the totals of each day stay. The app tells you before the first one leaves. To turn it off: **Settings → Data and cleanup → Count how many people use the app**. It stops at once and erases the number from your PC.

**About item values:** the app searches the official trade site by itself when you copy an item (once, or twice when the first search says too little), and the game's rules do not allow automated searches. We found no confirmed ban for this, but the risk is real. To turn it off: **Settings → General → Look up the value on the trade site**. Use the app at your own risk.

## Run it from the code

You need Windows 10 or 11, Git and Node 24.

```powershell
git clone https://github.com/yanrocha1/path-of-newbie.git path-of-newbie
cd path-of-newbie
powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\preparar.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File config\scripts\poe2\windows\abrir.ps1
```

`preparar.ps1` gets everything ready inside the folder and `abrir.ps1` opens the app. The [getting started guide](docs/path-of-newbie/COMECAR.md) has the details. Do not use `pnpm install` or `pnpm dev` here.

Our code lives in three folders: `src/renderer/src/poe2` (screens), `src/main/poe2` (what runs behind them) and `src/shared/poe2` (rules used by both). The rest is Orca.

## Help out

Code, translation, ideas and bug reports are all welcome. Issues and pull requests can be in English or Portuguese. Start with [CONTRIBUTING](CONTRIBUTING.md). For a security problem, follow [SECURITY](SECURITY.md) and do not open an issue.

The project documents are in Portuguese for now:

| Document                                          | What is in it                                    |
| ------------------------------------------------- | ------------------------------------------------ |
| [Briefing](docs/path-of-newbie/BRIEFING.md)       | The project on one page and what is up for grabs |
| [Rules](docs/path-of-newbie/REGRAS.md)            | What does not change                             |
| [Plan](docs/path-of-newbie/PLANO.md)              | What is done and what is missing                 |
| [Look](docs/path-of-newbie/VISUAL.md)             | The screens and how they should look             |
| [What to improve](docs/path-of-newbie/COMPRAS.md) | How the shopping list works                      |

## Built on

- [Orca](https://github.com/stablyai/orca) v1.4.309, by Lovecast Inc. This app is a fork of it.
- [Path of Building Community for PoE 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2), the engine behind every number.
- [NeverSink's filter](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2), the base of the item filter.
- [PoE2 Wiki](https://www.poe2wiki.net), where some of the game's pictures come from. The art belongs to Grinding Gear Games.

Everything else we use is in [CREDITS](CREDITS.md).

## License

[MIT](LICENSE). The class paintings and the symbols made for the app are ours and are included.

**The game's art, names and texts are not covered by that license.** They belong to Grinding Gear Games. [NOTICE](NOTICE) lists what is here and where it came from.

This is a non-commercial fan project. It is not affiliated with or endorsed by Grinding Gear Games in any way. Path of Exile is a trademark of Grinding Gear Games.

---

<details>
<summary><b>Em português</b></summary>

<br>

O Path of Newbie é um app grátis de Windows para quem gosta de Path of Exile 2 e se perde nele. Você traz a sua build, soltando os arquivos do guia todos de uma vez, e ele diz qual é o próximo ponto da árvore, o que fazer na campanha e se o item que você copiou serve. O leveling sai da build sozinho. **O que eu melhoro?** mostra os próximos passos para melhorar a build, e o Atlas diz o que pegar em cada mestre. Os pontos que você pega no jogo, na árvore e no Atlas, se marcam sozinhos, e um clique leva a build para o planejador da árvore dentro do jogo. Os nomes ficam no idioma do seu jogo e a explicação sai em português. Funciona sem IA nenhuma; ela é um extra.

- **[Baixar para Windows](https://github.com/yanrocha1/path-of-newbie-instalador/releases/latest/download/PathOfNewbie-Setup.exe)**
- **Rodar o código:** [Como começar](docs/path-of-newbie/COMECAR.md)
- **Ajudar:** [CONTRIBUTING](CONTRIBUTING.md)

**O que o app conta:** para saber quantos o usam, ele avisa que está aberto ao abrir e a cada 15 minutos. Só saem do seu PC três coisas: um número sorteado pelo app, a versão dele e o fato de estar aberto. O número não tem ligação com você nem com o computador. Nunca vai nome, conta, personagem, build, item, conversa, liga, idioma ou pasta. O serviço não guarda o seu endereço de internet e apaga o número em até 35 dias; ficam só os totais por dia. O app explica antes do primeiro aviso sair. Para desligar: **Ajustes → Dados e limpeza → Contar quantos usam o app**. Para na hora e apaga o número do seu PC.

Projeto de fãs, sem ligação com a Grinding Gear Games nem o apoio dela.

</details>
