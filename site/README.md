# The landing page

Plain HTML, CSS and JavaScript. There is no build step: any static host can serve this folder, at the root of a domain or under a path such as `/path-of-newbie/`.

The page is at <https://pathofnewbie.pages.dev>, on Cloudflare Pages. Only the maintainer publishes it, and only what is already on `main`. Cloudflare serves `pt.html` as `/pt`.

## Open it on your PC

From the root of the repository:

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory site
```

Then open <http://localhost:8080>. Opening `index.html` straight from the folder also works, without the parts that need the script.

## Add a feature

Add one entry to [`data/features.js`](data/features.js), in the place where it should appear:

```js
{
  id: 'my-feature', // the address of the feature: #my-feature
  title: { en: 'My feature', pt: 'Minha novidade' },
  text: { en: 'What the person gets.', pt: 'O que a pessoa ganha.' },
  // Optional from here on.
  icon: 'tree', // a name from data/icons.js
  headline: { en: 'Big words, *some in ember.*', pt: 'Palavras grandes, *algumas em brasa.*' },
  layout: 'half', // see below
  image: {
    src: 'my-feature.webp', // in images/app/en and images/app/pt, with the same name and size in both
    width: 1240, // the real size of the file, so nothing jumps while it loads
    height: 889,
    phone: { src: 'my-feature-phone.webp', width: 900, height: 800 }, // a closer crop
    glow: [[50, 40]], // where a ring lights up twice, in percentages of the picture
    alt: { en: 'What the picture shows', pt: 'O que a foto mostra' }
  }
}
```

Without `layout`, an entry with a picture is a `half` (two neighbours share a row, a lone one stands beside its words) and an entry without a picture joins the row of small features. `center`, `tree`, `map` and `loot` are the big scenes of the page. Use each one once. `loot` is the Ctrl+C part: besides the words, it takes the three sizes, the facts and the link.

Then run this, which needs only Node:

```sh
node site/tools/sync-pages.mjs
```

It copies the English into `index.html` and writes the whole Portuguese page, `pt.html`, for people and search engines that do not run JavaScript. In a browser with JavaScript the new entry shows even before that. Add `--check` to only see whether both are up to date.

## Add a request to the AI

The requests of the AI part are in [`data/requests.js`](data/requests.js): what the person asks, what the AI answers, what changed in numbers (optional, `numbers`) and the screen of the app with the result. Add one only if the AI of the app has a tool for it (`src/main/poe2/*/tool-list.ts`), and run the same tool after. `style.css` counts up to five; for a sixth, add one line to each of its `.asks input:nth-of-type` lists.

The choices of the page (the sizes of Ctrl+C and the requests) are plain radio buttons, so they work without JavaScript.

## Change something else

| What                                 | Where                                                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The words in English                 | `index.html`, then run the tool above                                                                                                                                                                         |
| The words in Portuguese              | `data/portuguese.js`, then run the tool above. Never edit `pt.html` by hand                                                                                                                                   |
| The X link                           | `xUrl` in `data/config.js`, then run the tool above. Empty hides the link                                                                                                                                     |
| The final address of the page        | The six addresses under `SITE ADDRESS` in `index.html`, then run the tool above, and the `base` of `404.html`. If they are wrong, shared links show no picture and a wrong address shows a page without style |
| The page of a wrong address          | `404.html`, in both languages. Cloudflare Pages shows it by itself                                                                                                                                            |
| The colors, the corner and the fonts | `style.css`. They follow the app (`src/renderer/src/poe2/styles/poe2-theme.css`)                                                                                                                              |
| The version                          | Nothing to change. The page asks GitHub for the newest release, and shows no version if GitHub does not answer                                                                                                |

`index.html` sends people whose browser is in Portuguese to `pt.html`, unless they chose English before. `index.html?lang=en` always stays in English.

## The story and the motion

The archer of the first screen is the same person all the way down: the sun sets behind them, they walk the road at night while the fires light up, and they rest at the camp beside the install steps.

`style.css` moves what follows the scroll, and `motion.js` adds the sparks, the lights and the small scenes that play once: the keys and the card of Ctrl+C, the conversation with the AI, the road of Leveling and the rings. The places in `glow` and of `.cover` in `style.css` are percentages of each picture, so **a new crop of a picture, or a new painting, needs new numbers**. The places of the three sizes of Ctrl+C over the game are in `style.css` (`.over`), and so is how near the camera gets (`.game`).

The archer of the road is one painted body that bends, with legs, arms, lantern, bow and cape on it. All of it is one sheet (`images/art/walk/archer.webp`), drawn with WebGL 2 and loaded only when the road is one screen away.

| File            | What it does                                                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `walk.js`       | Follows the scroll, moves the painting and lights the fires                                                                        |
| `walk-pace.js`  | When the archer starts, finishes the step, stands still, and turns to walk back when the page goes up                              |
| `walk-gait.js`  | Where the feet, knees and hip are after a given distance. A foot that carries weight never moves. Calibrated on four painted poses |
| `walk-rig.js`   | Bends each part over those joints, pushes the skirt with the thighs, and swings the arms and the lantern                           |
| `walk-cape.js`  | The cloth of the cape, looser the faster the archer goes                                                                           |
| `walk-stage.js` | Draws it all, with the light of the lantern and the fires                                                                          |
| `walk-parts.js` | Where each part is in the sheet. Generated together with the sheet: **a new sheet needs a new one**                                |

In a turn the archer is shown from behind for a moment, with two paintings of their own. Without WebGL 2 the still picture stays: `road-exile`.

What repeats (sparks, fires, lights, loot) stops off the screen. With JavaScript off, "reduce motion" on or the pause button pressed, nothing moves and everything shows. Browsers without scroll-linked animation in CSS skip only that part.

## Pictures, icons and fonts

The pictures of the app are crops of its own screens in version 0.16, drawn from the code with made-up builds, in English and in Portuguese. They show the art of the game for gems, flasks and pieces, as the app does with internet, never larger than the file it came from on a common screen. [NOTICE](../NOTICE) says what the art in them is.

| Here                        | From                                                                                                                                                                                          | What NOTICE says                                                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/en`, `app/pt`          | The fixtures of the app (`src/renderer/src/poe2/**/*.fixture.tsx`)                                                                                                                            | Section 6: made-up builds and people. The game's art in them is Grinding Gear Games', here without a license, for non-commercial use by fans |
| `app/*/game.webp`           | The drawing of the game the app shows in its settings (`GameScene`), with the `loot-*` paintings of this page in the stash and the bag, darker and without the slots, the bars and the globes | Ours, MIT, but for the ring that is being copied, which is the game's                                                                        |
| `bot.webp`                  | `src/renderer/src/poe2/assets/bots/candle.webp`, smaller                                                                                                                                      | Ours, MIT                                                                                                                                    |
| `share.jpg`, `share-pt.jpg` | The two paintings of the first screen and our fonts                                                                                                                                           | See below                                                                                                                                    |
| `mascot*.webp`, `icon-*`    | The mascot of the app and its icon, smaller. `mascot-look.webp` has the six frames of the gesture at the top of the page                                                                      | Ours, MIT                                                                                                                                    |

### Generated paintings

Everything in `images/art` was made for this page with OpenAI's built-in image tool (`image_gen`). GPT-6.3-Astra ran it for all but the `loot-*` and `walk/*` paintings, whose records do not say which model did. The tool does not tell the name of its own model. Its only image references were this project's own paintings and other paintings of this page. None of the game's art, screenshots or logos went in. The prompt of each one is in [`images/art/PROMPTS.md`](images/art/PROMPTS.md).

The archer is made up. As with the class paintings in NOTICE, the drawing is the project's, and the world and the characters of Path of Exile belong to Grinding Gear Games.

| Here                               | Shows                                                                |
| ---------------------------------- | -------------------------------------------------------------------- |
| `horizon*`, `exile*`               | The first screen: the pass with the tree in the sky, and the archer  |
| `constellation*`                   | The painting behind the Tree                                         |
| `cartography*`                     | The painting behind the Atlas                                        |
| `loot-*`                           | The loot around the Ctrl+C part, and inside its stash and bag        |
| `road-far*`, `road-exile`, `flame` | The road, the archer in one still pose, and the fire of each brazier |
| `walk/archer.webp`                 | The same archer in parts, and from behind, for the walk              |
| `camp-far*`, `camp-exile`          | The camp of the install part, and the archer reading the map         |

The `.avif` files are the same paintings, smaller. Browsers that do not read them get the `.webp` beside them.

### Icons and fonts

| Icon                                                        | From                                                                                           | License                                                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| One for each feature (`data/icons.js`) and the download     | The app's own set, `src/renderer/src/poe2/shell/icon-shapes.ts`                                | Ours, MIT                                                                                                                  |
| The arrow after GitHub, the arrow down and the pause button | Drawn for this page                                                                            | Ours, MIT                                                                                                                  |
| GitHub                                                      | [Octicons](https://github.com/primer/octicons) 19.15.1, `mark-github-24`, by GitHub, unchanged | MIT, in `images/octicons-LICENSE.txt`. The mark is a trademark of GitHub: keep it white, whole and only on links to GitHub |
| X                                                           | [Simple Icons](https://github.com/simple-icons/simple-icons) 15.0.0, `x`                       | CC0. The mark is a trademark of X. It shows only with the link                                                             |

A new picture must not show the name of a boss, a character of the story or a place, nor data of a real player.

The fonts are the app's, cut down to the letters of both languages. Their license (OFL) is beside them. It reserves the name Lora for the untouched font, so our cut is called PoN Serif.
