# The generated paintings

How each painting of this folder was made. All of them come from OpenAI's built-in image tool (`image_gen`). GPT-6.3-Astra ran it for all but the loot and the parts of the walking archer, whose records do not say which model did. The tool does not tell the name of its own model. None of the game's art, screenshots or logos went in.

The files here are smaller or more compressed WebP copies of the originals. The ones ending in `-small` are for phones, from the same painting. The figures and the flame were trimmed to their edges, and the black of `road-far` and `camp-far` was lifted to the background of the page (#0b0a0a).

# The first screen, the Tree and the Atlas

The style references were the project's own class and forge paintings and its README banner.

## horizon

```text
Original widescreen 16:9 high-resolution landscape painting for a noncommercial Path of Exile 2 fan companion site. Full bleed edge to edge, no typography. Enormous scale. Dead center at 36% down the picture a molten ivory-orange break in the sky behind a distant serrated mountain pass, flanked by craggy black peaks, harsh warm atmospheric perspective in sunlit smoky layers, a thin meandering firelit campaign road descending through mist to the gap. Above the pass, dominating the sky like an eclipsed sun, the game's passive tree imagined as a huge delicate gold astronomical chart, circular clusters of small connected luminous points on fine branching orbit lines, arcing across the sky through the clouds and framing the gap. Bright hot amber and yellow light behind the very center where an exile will be added later. Dramatic framing with ragged black banners on broken poles jutting up from very dark rocks at both extreme sides, blown to the left. Deep near-black charcoal and cold midnight slate shadows in foreground, expressive vermilion ember strokes. Bottom third dark low-contrast deep ravine for type to be added later, no ledge across the middle. Bold angular palette knife oil painting, sharp planar facets of color, visible broken bristle texture, painterly striking silhouettes, sophisticated limited palette and deep blacks. No people or creatures, no named locations, buildings, no words, letters, labels, UI, borders, signature or logo. Entirely new composition, no replication of game artwork.
```

## exile

```text
Tall portrait, transparent background cutout for a noncommercial Path of Exile 2 fan companion website. An original painting of a lone dark hooded Ranger exile seen directly from BEHIND, standing proudly on a sharp jagged black rock summit. Full figure standing centered, feet set wide apart, head at top center. The exile wears battered charcoal layered leather armor with one small emerald skill gem, quiver with a few arrows over right shoulder, long tattered flame-red cloak blowing dramatically far to the LEFT, right hand resting down by thigh gripping a beautifully shaped tall dark recurved bow with taut string held on RIGHT side. Dark gloves, other arm hidden. Face entirely unseen. A strong graphic iconic silhouette against transparency. The entire cloak and bow in frame. Small crag of rock under boots widening to the bottom edge and going to pure black. Backlit from behind by brilliant golden sunlight, razor bright orange rim on the hood, cloak and bow, cool slate reflections, almost black shadow. Bold angular palette knife oil painting, planar facets of color, expressive broken bristle texture, painterly striking silhouette. No photo or 3D. No scenery, no sky, no glow outside silhouette, no floating sparks, no text, letters, border, signature or logos. Original drawing, no replication of existing artwork. Real transparent alpha around figure and crag.
```

## constellation

```text
Original widescreen panoramic landscape-format painting for a Path of Exile 2 fan companion page, no text. Inside an inky blue-black sky, a gigantic passive skill tree like a celestial clockwork, directly front-on. Right two thirds packed with dozens of orbiting clusters of little round illuminated amber and muted teal jewel-like nodes in filigree bronze settings, connected by very thin elegantly branching lines, grouped in tight circles and arcs. Vary scale, a few large socketed medallions. Center of this huge mechanism is at 69% across and 48% down and holds a large glowing molten amber faceted skill gem. Chart goes off the edges. On left third much quieter and dimmer, dissolving into ink-black smoke. Angular amber brush strokes of scattered cinders. Painterly high contrast faceted fantasy oil painting, with very dark rich petroleum-blue shadows, charcoal, copper, lit from within, chiseled palette knife strokes, bristle marks. A deep void, no ground. Edge to edge full bleed. No characters, typography, letters, zodiac signs, logos, labels, HUD or frame, no borders. An original visual metaphor, no reproduction of existing artwork.
```

## cartography

```text
Original panoramic 16:9 wide dramatic painting of the endgame Atlas imagined as a vast miniature world unfurling from an ancient dark map in a black void. Noncommercial fan illustration inspired by the waystones and map system of Path of Exile 2. Oblique aerial view. On the LEFT at 28% across a tall hovering amber glowing rune-carved stone tablet shaped like a rough irregular shard, above a rugged mountainous dark world map with dozens of tiny rocky ridges, flecks of teal sea, thin cartographic circular guide lines, dotted branching trails glowing rusty orange connecting radiant pinpoint beacons across canyons and mountain peaks into the distance. Swirls of mist and broken floating rock fragments. Map fades to deep blue-black ink-dark negative space on right third. Almost black edges all around. Vast scale, full bleed cinematic splash. Beautiful stylized angular palette knife oil painting, sharp planes of color, broken bristle texture, cold charcoal and muted teal shadows, orange ember sunlight and warm glowing ivory highlights. No people, creatures, specific areas, buildings, writing, words, letters, labels, interface, borders, logo or signature. Original illustration, do not reproduce existing artwork.
```

# The road and the camp

The references were `exile` (for the person) and `horizon` (for the world) of the first screen. In the prompts, `reference/` and `rejected/` are folders of the work, not of this repository: `rejected/road-exile-1.png` is the first try of the same painting.

## road-exile

Native size 1254 × 1254 px. Inputs were `reference/exile.webp` and `rejected/road-exile-1.png`. Transparent generation. FFmpeg cleared alpha values at or below 10/255 to remove faint background noise. Other alpha values were preserved and verified against the WebP.

```text
Repaint the supplied exile character in a completely new pose. Square 1:1 maximum resolution isolated full-body painting on real transparent alpha. Match this exact lean adult, pointed deep hood with utterly black empty interior (zero facial detail, no eyes), flame red and deep crimson shredded trailing mantle over shoulders, small round emerald cabochon on diagonal shoulder strap, charcoal overlapping jagged leather scale plates on shoulders, hips and shins, brown belt, dark fitted gloves and strapped boots. Dark cylindrical quiver with a few feathered arrows on back. One tall angular dark recurved bow like reference, simple paired swept limbs and ONE straight taut string joining the nocks at both ends, both tips fully visible. Small black iron hexagonal lantern with round carrying ring and warm amber flame inside. Match original angular palette knife oil brushwork, broken bristle texture, dramatic chiaroscuro, sharp expressive cuts of warm light. Side profile walking RIGHT mid stride, planted front heel and trailing toe at exactly the same baseline, both feet point right. Cloak flying far LEFT. Bow strapped diagonally to back beside quiver, clearly silhouetted over red cloak. Rolled parchment tied to belt. Extend leading gloved fist to image RIGHT at chest height gripping the top of the ring of the hanging amber lantern. Rear arm swings back naturally. Cold slate night shadows, dim orange back rim, lantern casts amber on chest, glove and leading leg. Keep clear transparent padding all around every extremity, no ground or cast shadow, no scenery, no sparks, smoke, glow or stray paint outside silhouette. No sword or backpack. No lettering, digits, logos, watermark, signature, borders, purple, green light, neon, photographic or 3D rendering. Second image is the pose to refine. Zoom out to allow a generous margin on all sides and perfect the bow. Make bow arc visibly away from its string, with a clearly visible uninterrupted tight light tan bowstring in a perfectly straight diagonal line across red fabric from top nock to bottom nock. Keep the original lantern and natural gloved hands.
```

## camp-exile

Native size 1254 × 1254 px. Inputs were `reference/exile.webp`. Transparent generation. FFmpeg cleared alpha values at or below 10/255 to remove faint background noise. Other alpha values were preserved and verified against the WebP.

```text
Repaint the supplied exile character in a completely new pose. Square 1:1 maximum resolution isolated full-body painting on real transparent alpha. Match this exact lean adult, pointed deep hood with utterly black empty interior (zero facial detail, no eyes), flame red and deep crimson shredded trailing mantle over shoulders, small round emerald cabochon on diagonal shoulder strap, charcoal overlapping jagged leather scale plates on shoulders, hips and shins, brown belt, dark fitted gloves and strapped boots. Dark cylindrical quiver with a few feathered arrows on back. One tall angular dark recurved bow like reference, simple paired swept limbs and ONE straight taut string joining the nocks at both ends, both tips fully visible. Small black iron hexagonal lantern with round carrying ring and warm amber flame inside. Match original angular palette knife oil brushwork, broken bristle texture, dramatic chiaroscuro, sharp expressive cuts of warm light. Seated sideways on a short cut log facing LEFT leaning forward studying an unfolded parchment map held by both gloved hands at opposite edges above knees. Just simple ink route lines without text. Both boots on same baseline pointing left. Cloak drapes down over log pooling on right. Bow propped upright against right end of log, clearly silhouetted to RIGHT of cloak. Lantern stands beside feet. Strong orange firelight from offscreen LEFT grazes hood edge, map, knees, boots, cool night slate shadows on back. Fire entirely out of frame. Keep clear transparent padding all around every extremity, no ground or cast shadow, no scenery, no sparks, smoke, glow or stray paint outside silhouette. No sword or backpack. No lettering, digits, logos, watermark, signature, borders, purple, green light, neon, photographic or 3D rendering.
```

## road-far

Native size 1817 × 866 px. Inputs were `reference/horizon.webp`. FFmpeg cropped from (40, 121) to 1736 × 744 for a 21:9 frame and level road at 64%.

```text
Paint an original later scene after the supplied horizon painting, preserving its distinctive angular palette-knife oil technique, broken bristle marks, jagged layered serrated mountain silhouettes receding through haze. NIGHT, cool blue black slate, charcoal, only a thin sliver of dying ember orange behind the distant peaks, no sun. Few tiny stars, very faint ghost of the reference's branching celestial diagram of delicate linked gold circles and pinpoints fading away high in the night sky. No people, weapons or creatures. Maximum resolution ultrawide 21:9 panorama. Strict side elevation like a theatre backdrop. At 64 percent down the canvas, a thin perfectly horizontal stone road spans edge to edge on top of a jagged cliff. Precisely FIVE identical evenly spaced squat stone pedestal braziers silhouetted on this level road at x=10%,30%,50%,70%,90%, each bowl 5% of frame width. Five empty cold dark stone bowls, all UNLIT. No flames, no smoke, no sparks. One or two small distant tattered black banners on broken poles. Top 35% is calm dark negative space for future typography, keep celestial traces barely perceptible. Below road angular rock faces rapidly vanish into plain near-black #0b0a0a at bottom. No lettering, digits, logos, watermark, signature, borders, purple, green light, neon, photographic or 3D rendering.
```

## camp-far

Native size 1672 × 941 px. Inputs were `reference/horizon.webp`. No processing before WebP encoding.

```text
Paint an original later scene after the supplied horizon painting, preserving its distinctive angular palette-knife oil technique, broken bristle marks, jagged layered serrated mountain silhouettes receding through haze. NIGHT, cool blue black slate, charcoal, only a thin sliver of dying ember orange behind the distant peaks, no sun. Few tiny stars, very faint ghost of the reference's branching celestial diagram of delicate linked gold circles and pinpoints fading away high in the night sky. No people, weapons or creatures. Maximum resolution landscape 16:9. Asymmetrical composition, entire LEFT 48 percent pure empty near black #0b0a0a blending smoothly into the scene on the RIGHT. Top and bottom edges fade to same near black. Confine all imagery to RIGHT 45 percent, including the faint ring constellation high at right. A rocky cliff ledge, small lively orange campfire within a ring of stones with flame centre at x=68%, y=78% from top. Simple patched canvas tent behind at far right. Leave a broad EMPTY patch of flat firelit ground in front of tent from x=73% to 97% at y=85-95% to seat a traveler later. No props or logs there. No lettering, digits, logos, watermark, signature, borders, purple, green light, neon, photographic or 3D rendering.
```

## flame

Native size 1254 × 1254 px. No input images. Transparent generation. FFmpeg cleared alpha values at or below 10/255 to remove faint background noise. Other alpha values were preserved and verified against the WebP.

```text
Square maximum resolution transparent cutout. Single compact upright small brazier flame with wide flat base, connected sweeping tongues of burnt orange rising into a tapering tip, hot ivory yellow heart. Dramatic dark fantasy palette knife oil painting, bold angular thick strokes and dry bristle marks. Only the actual fire shape with crisp clean painted edge, transparent padding on all sides. No container, bowl, fuel, logs, stones, smoke, sparks, particles, external glow, shadows or backdrop. No lettering, digits, logos, watermark, signature, borders, purple, green light, neon, photographic or 3D rendering. Pull back so the fire occupies only the central 75% of the canvas with broad blank margins. Make the small fire squat and broad with sharp angular licks and a bright luminous centre.
```

## walk: the parts of the walking archer

`walk/archer.webp` is one sheet with every part of the archer who walks the road. Where each part sits in it is in `walk-parts.js`. The record of these paintings does not say which model ran the tool.

The painter first made `poses`, four moments of one walk, from `road-exile`. The other pieces follow its third figure. For the sheet, each piece was brought to the size and place it has in that figure, faint alpha was cleared, and the leather of the body, arms, legs and quiver was brought to the dark browns of `poses`. The lowest left flap of the skirt was cut away. The reds of the cape were brought to the ones of `poses` too, and its top flap is used once more as `drape`, the fold of the cloak over the shoulder. The golden rims of the legs and boots were added by calculation, from the edges of the painting. The two views from behind are on screen for a blink, so they are kept smaller.

### poses

The guide. It is not on the page. 2172 × 724 px. Inputs: `road-exile`.

```text
Paint an isolated animation cutout of this original road-exile archer. Strictly match first reference, its bold angular palette knife impasto, broad facets of near-black charcoal leather, cool slate shadows, narrow broken ember rim behind on left and honey amber lantern light from front right. Very dark local colors, torn edges with tiny flecks of warm paint ON the object. Exact right-facing profile. Complete hidden areas. True transparent background, clean generous padding, maximize object, no other pieces, floor, shadow, aura, particles, lettering, signature, purple, neon, photo or 3D. ULTRAWIDE panoramic walk cycle guide. Exactly FOUR separate full-body drawings in one horizontal row, no overlap. Same reference hooded faceless man in each, carrying the glowing lantern forward and bow on back, short trailing red cape hanging down behind, long powerful legs, determined walk toward RIGHT with slight forward lean. Head to toes visible. Four DIFFERENT consecutive keyframes, each boot position crucial. 1 CONTACT long stride leading heel touches with toe UP and trailing heel lifted. 2 DOWN weight on bent front knee, trailing foot just detached behind. 3 PASSING planted leg vertical straight below hip, lifted bent knee swings forward past it, feet close together. 4 UP high on ball of support foot with raised heel, other knee high and forward reaching ahead. Keep same size, same costume and consistent baseline. No labels, no panels, no ground.
```

### body-whole

Part `body`: hood, mantle, trunk and skirt. 1024 × 1536 px. Inputs: `poses`, `road-exile` and an earlier try of this piece.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Correct the third input painting to match the third walking pose in image one. ELIMINATE all hanging red cape behind the torso. Red fabric ends sharply at the shoulder, just behind the green clasp. Clear empty transparent space behind waist. Lean the whole chest and hood further FORWARD RIGHT: hood peak should be above the rightmost edge of skirt. Raise the hem of the skirt on right as it rides over a raised thigh, length of skirt from belt to lowest tip only TWO THIRDS of height from hood peak to belt. Preserve broad overlapping dark brown pointed scales in continuous full skirt, belt and hanging scroll and short red shoulder mantle, empty black face. Only one continuous armless legless body from hood peak to skirt hem. NO long cape, sleeves, arms, legs, gear, bow or quiver.
```

### leg-near

Part `legNear`. 724 × 2172 px. Inputs: `poses`, `road-exile` and an earlier try of this piece.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Repaint image THREE in place, exactly the same very tall thin 1:3 canvas 724x2172, exact knee and hip and boot placement. Keep thigh and flared kneecap silhouette of image THREE, replace bright orange with dark espresso brown scuffed leather and thin muted amber edge of image FOUR, add thickness to lower calf and ankle, substantial thick heavy boot from image FOUR with slightly upturned toe and straight horizontal sole. One whole vertical leg pointing RIGHT.
```

### leg-far

Part `legFar`. 724 × 2172 px. Inputs: `poses`, `road-exile` and `leg-near`.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Edit the third input leg only. Place it in DEEP DARK SHADOW. Exposure two stops darker, nearly black chocolate brown with a very narrow distinct ember rim on the RIGHT calf plates, ankle and toe. No blue. Two crossed belts with a dim buckle around the lower shin. Preserve identical silhouette of third input leg, joint locations and 724x2172 canvas. Single leg only.
```

### arm-free

Part `armNear`. 1024 × 1536 px. Inputs: `poses`, `road-exile`, an earlier try of this piece and `body-whole`.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Only one complete arm, shoulder to fingertips, hanging straight VERTICAL, relaxed empty gloved fingers naturally curled. Use image three as guide but increase arm thickness by 25 percent, especially forearm, wrist and hand. Sturdy dark umber brown leather scales, worn triangular layered plates and dark wrist strap, dim glints, no bright orange. Match the strong free arm of third pose exactly. No torso, cape, flesh or other objects.
```

### arm-lantern

Part `armFar`. 2172 × 724 px. Inputs: `poses`, `road-exile`, an earlier try of this piece and `body-whole`.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Only one complete arm from shoulder at left to closed gloved fist at right reaching straight HORIZONTAL. Same pose as third input but a more powerful arm: increase thickness of forearm, wrist, glove and biceps by 30 percent. Dark espresso brown leather scales, overlapping angular bracer plates, amber glints from below, curled gloved fingers around invisible handle. Match lantern arm from first input. No lantern, no ring or other object.
```

### lantern

Part `lantern`. 887 × 1774 px. Inputs: `poses` and `road-exile`.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Isolate the exact lit lantern from pose three, upright, a single complete iron lantern. WHOLE round dark metal handle ring fully visible at top with empty transparent center, little swivel, low pyramidal cap, straight dark rectangular frame with three bright amber window panes, strong yellow-white angular painted flame inside glass, stepped pointed metal base. Entire height including ring roughly twice width. Confine all light inside lantern silhouette, no external radiance. No hand or other objects.
```

### cape-main

Part `cape`. 1024 × 1536 px. Inputs: `road-exile`.

```text
Paint an isolated animation cutout of this original road-exile archer. Strictly match first reference, its bold angular palette knife impasto, broad facets of near-black charcoal leather, cool slate shadows, narrow broken ember rim behind on left and honey amber lantern light from front right. Very dark local colors, torn edges with tiny flecks of warm paint ON the object. Exact right-facing profile. Complete hidden areas. True transparent background, clean generous padding, maximize object, no other pieces, floor, shadow, aura, particles, lettering, signature, purple, neon, photo or 3D. ONLY his entire tattered crimson cape. A narrow gathered attachment at upper RIGHT, spreading down and left in long heavy folds pulled mostly DOWN by gravity, subtle breeze to left, tall silhouette height 1.5 times width, broad torn sweeping tails ending toward bottom left. Deep oxblood shadow valleys, scuffed vermilion ridges. Unobstructed fabric, no hood, clasp, body, weapons or straps.
```

### cape-under

Part `capeUnder`, the darker cloth below. 1024 × 1536 px. Inputs: `road-exile` and `cape-main`.

```text
Paint an isolated animation cutout of this original road-exile archer. Strictly match first reference, its bold angular palette knife impasto, broad facets of near-black charcoal leather, cool slate shadows, narrow broken ember rim behind on left and honey amber lantern light from front right. Very dark local colors, torn edges with tiny flecks of warm paint ON the object. Exact right-facing profile. Complete hidden areas. True transparent background, clean generous padding, maximize object, no other pieces, floor, shadow, aura, particles, lettering, signature, purple, neon, photo or 3D. ONLY his entire tattered crimson cape. A narrow gathered attachment at upper RIGHT, spreading down and left in long heavy folds pulled mostly DOWN by gravity, subtle breeze to left, tall silhouette height 1.5 times width, broad torn sweeping tails ending toward bottom left. Deep oxblood shadow valleys, scuffed vermilion ridges. Unobstructed fabric, no hood, clasp, body, weapons or straps. Paint ONLY a darker second layer underneath the second reference. Nearly black burgundy, subdued red rims, three long narrow ragged tails cascading more vertically than in the sample. No bright orange planes.
```

### bow

Part `bow`. 1024 × 1536 px. Inputs: `road-exile`.

```text
Paint an isolated animation cutout of this original road-exile archer. Strictly match first reference, its bold angular palette knife impasto, broad facets of near-black charcoal leather, cool slate shadows, narrow broken ember rim behind on left and honey amber lantern light from front right. Very dark local colors, torn edges with tiny flecks of warm paint ON the object. Exact right-facing profile. Complete hidden areas. True transparent background, clean generous padding, maximize object, no other pieces, floor, shadow, aura, particles, lettering, signature, purple, neon, photo or 3D. Only the original tall slim dark recurved wooden bow with worn brass-edged tips and narrow leather grip, isolated in side view. Preserve diagonal orientation lower LEFT tip to upper RIGHT tip. Single thin but visible continuous straight taut pale bowstring connecting both nocks, hollow transparent negative space inside. No quiver, no arrow, straps, cloth or human. Both curved ends fully in frame with padding.
```

### quiver

Part `quiver`. 1024 × 1536 px. Inputs: `road-exile`.

```text
Paint an isolated animation cutout of this original road-exile archer. Strictly match first reference, its bold angular palette knife impasto, broad facets of near-black charcoal leather, cool slate shadows, narrow broken ember rim behind on left and honey amber lantern light from front right. Very dark local colors, torn edges with tiny flecks of warm paint ON the object. Exact right-facing profile. Complete hidden areas. True transparent background, clean generous padding, maximize object, no other pieces, floor, shadow, aura, particles, lettering, signature, purple, neon, photo or 3D. ONLY the original archer's complete narrow tubular charcoal leather quiver with brass lip, worn bands and 5 wooden arrows with ocher feather fletching sticking out at top. Upright tilted very slightly toward upper left. Closed base. No bow, string, human or other gear.
```

### turn-34-back

Part `turnSide`: the first and last moment of a turn. 1024 × 1536 px. Inputs: `poses`, `road-exile` and `lantern`.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Paint ONE complete full length standing archer from head to soles in a turnaround model sheet, with the same long legs, boots, slim build and pointed scarlet hood as FIRST image. Resting feet a little apart, both grounded. Tattered deep crimson cape hanging straight down to knees in folds, visible dark brown layered scale greaves and boots. Slender strung recurve bow diagonally across his back above cape, quiver and ochre arrow feathers over his right shoulder. His LEFT hand holds lit lantern at waist height on the LEFT side of the picture, right hand relaxed down. No extra figures. REAR THREE QUARTER VIEW, facing AWAY and turning toward screen LEFT. Back of hood visible, left edge of hood barely in profile, boots pointing diagonally away left. Match lantern in input three.
```

### turn-back

Part `turnBack`: the middle of a turn. 1024 × 1536 px. Inputs: `poses`, `road-exile` and `turn-34-back`.

```text
The FIRST reference poses.png is the exact target, especially the THIRD figure from left. The second image is only for fine paint texture. Match the third archer's silhouette, proportions, colors and broad angular palette knife facets exactly. Worn almost-black dark brown leather in deep shadow, small restrained warm broken edge accents. True transparent RGBA background, entire subject inside frame, no ground, cast shadow, aura, particles, text, watermark, purple, neon, photo or 3D. Paint ONE complete full length standing archer from head to soles in a turnaround model sheet, with the same long legs, boots, slim build and pointed scarlet hood as FIRST image. Resting feet a little apart, both grounded. Tattered deep crimson cape hanging straight down to knees in folds, visible dark brown layered scale greaves and boots. Slender strung recurve bow diagonally across his back above cape, quiver and ochre arrow feathers over his right shoulder. His LEFT hand holds lit lantern at waist height on the LEFT side of the picture, right hand relaxed down. No extra figures. Rotate the man in image THREE to STRICT FULL BACK VIEW, facing directly away, centered spine vertical, shoulders square, both heels seen from behind. No face opening or chest visible. Same camera, proportions, hood peak at y55 and soles y1490 on 1024x1536 canvas. Keep lantern visible on screen left and arrow fletching on screen right, exact same gear and cape length as third input.
```

# The loot around the item card

## loot-orb-gold

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. A tarnished antique gold spherical currency orb, a solemn human mask engraved in shallow relief over the curvature, gripped at the sides by sculpted gold talons. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```

## loot-orb-iron

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. An almost spherical lump of hammered black iron split by a few jagged deep cracks revealing a burning ember orange core. No sparks. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```

## loot-gem

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. A luminous-looking but unlit deep sapphire blue chunky cut skill gemstone with irregular large facets in a tiny weathered bronze claw mount at its base. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```

## loot-waystone

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. A thick worn chipped octagonal basalt tablet tilted in perspective. Single abstract compass rose incised into stone with a circular groove and four diamond-shaped points. No writing. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```

## loot-ring

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. An old heavy tarnished gold signet ring, broad carved shoulders and one large dark blood red faceted garnet set on top. Clear visible open finger hole. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```

## loot-wand

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. One crooked dark twisted wooden wand diagonally from bottom left to upper right with a pointed bleached bone shard bound to the tip with rawhide. No effects. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```

## loot-flask

- Tool and model — OpenAI `image_gen.imagegen`. The built-in tool did not expose a model identifier.
- Native dimensions — 1254x1254
- Input paintings — `src/renderer/src/poe2/assets/classes/mercenary.webp`
- Processing — Generated alpha retained without keying. No crop or resizing. WebP encoded with cwebp at quality 88, lossless alpha.

```text
Original dark fantasy painting. Match the supplied paintings' broad angular brush marks, hard-edged value planes, chipped edges and graphic rim lighting only. Invent all forms afresh. Grim, quiet, lonely. Deep near-black #060508, restrained blue-grey shadow planes and burnt ember #ff7a2a to #ffac71. Matte, no gloss, no photography, no anime, neon or lens flare. Absolutely no lettering, glyphs, numbers, words, logo, border, watermark or signature. Largest native resolution, highest quality. Square 1:1. Single isolated fantasy treasure object alone centred floating in three-quarter view from slightly below. A squat round life flask of thick smoky glass filled halfway with crimson red liquid, a leather-wrapped iron neck and cork stopper. Clear meniscus. Fill 78% of canvas with clear margins around entire item. Strong thin ember rim from below right, subdued cool upper left edge, deep dark shadows, confident chunky planar strokes. No people, ground, frame, fire or drop shadow. True transparent alpha background. Clean silhouette without halo, no backdrop, no atmospheric effects outside silhouette.
```
