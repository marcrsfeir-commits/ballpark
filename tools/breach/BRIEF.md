# BREACH map-writing brief

BREACH is a 2D penetration sandbox for the BALLPARK browser game hub: the player picks a target ("map"),
picks a projectile (pub dart ... 9 mm ... tank sabot ... bunker buster ... Rods from God) and fires.
A real-physics engine (Alekseevskii-Tate penetration, plugging, ricochet, shaped-charge jets, blast
breaching, fragments) works out what happens layer by layer. The question every map asks:
**does it get into the goal zone?** (the cabin, the vault, the crew compartment, the clay behind the vest ...)

We need 100 maps. 12 exist in `D:/Claude Work/ballpark/games/breach/maps.js` - READ IT FIRST, it is the
style guide (and shows every helper in use). You write your own add-on file of new maps.

## Files

- Engine (read-only for you): `D:/Claude Work/ballpark/games/breach/physics.js`, `ammo.js`, `maps.js`.
  **Do not edit these or any other agent's file.** If the physics gives a result you are sure is wrong
  for a real-world case, work around it in your map if reasonable and LIST it in your final report.
- Your file: `D:/Claude Work/ballpark/games/breach/maps-X.js` (X given in your task). Exact pattern:

```js
/* BREACH maps - <your categories> */
(function (root) {
  'use strict';
  const B = (typeof module !== 'undefined' && module.exports) ? require('./maps.js') : root.BreachMaps;
  const { R, P, C, RR, box, tube, stackX, stackY, rebar, slats, ground, goal, Rot, shell, rrect, inset } = B.H;
  B.add([
    { id: 'phone-book', cat: 'Everyday', name: 'Phone book', scene: 'indoor', ... },
    // ...
  ]);
})(typeof self !== 'undefined' ? self : this);
```

- Tables of every material id and ammo id (with approximate RHA steel penetration):
  `tools/breach/tables.txt`

## Tools (run them, look at the output, iterate)

From any folder (Bash):
- `node "tools/breach/check-maps.cjs" maps-X`
  validates your maps (fields, ids, view, goal), compiles them, fires the default round and every test round,
  and prints per-round results: `IN` = got into the goal zone, otherwise the verdict (stopped, held,
  ricochet, shattered, broke_up, caught, missed, went_through...). 0 errors required; fix warnings.
- `node "tools/breach/preview.cjs" maps-X "tools/breach/X.png"`
  renders thumbnails of your maps with the default round's track (red), goal zone (dashed yellow),
  aim point (red dot) and a scale bar. **Open the PNG with the Read tool and actually look at it.**
  You can also pass a comma list of map ids instead of `maps-X` to render just some.
  Check: the object is recognisable, it fills the frame, parts line up, thin layers sit where you meant.

## Coordinates and parts

- Metres. x to the right, **y up**, ground normally at y = 0 (the `ground()` helper makes a background
  slab below y = 0). The shot travels along `angle` (degrees, 0 = to the right, -90 = straight down,
  -35 = down-right). Default is a shot from the left travelling right.
- `aim: [x, y, angleDeg]` = the point on the target the line of fire passes through (usually the outer
  surface). The projectile comes in from outside the view along that line, flying a real ballistic arc
  from `range` metres away (the game's range slider defaults to the map's `range`, else the ammo's).
- Parts are drawn in order and **later parts override earlier ones** for physics too. So a hollow box is
  a solid rectangle then an air rectangle inside it (`box()` does that). Anything not covered by a part is
  the map `medium` (default 'air'; use `medium: 'water'` for underwater scenes, 'vacuum' for space).
- Helpers (all in maps.js `H`):
  - `R(m, x, y, w, h, label, opts)` rectangle, bottom-left corner at x,y.
  - `Rot(m, cx, cy, w, h, deg, label)` rotated rectangle around its centre (sloped armour!).
  - `P(m, [[x,y],...], label)` any polygon (convex or not), `C(m, cx, cy, r, label)` circle.
  - `RR(m, x, y, w, h, radius, label)` rounded rectangle.
  - `box(m, x, y, w, h, wallT, label, innerMat='air', innerLabel)` -> 2 parts (hollow box).
  - `tube(m, cx, cy, r, wallT, label, innerMat)` -> 2 parts (pipe / round tank / barrel).
  - `shell(m, convexPts, t, label, inner)` hollow convex polygon.
  - `...stackX(x, y, h, [[mat, thickness, label], ['gap', 0.02], ...])` side-by-side layers going right
    (spread it with `...`); `stackY(x, yTop, w, layers)` layers going DOWN (roofs, decks, hit from above).
  - `...rebar(x, y, w, h, spacingX, spacingY, diameter, mat='mild')` round bars in reinforced concrete.
  - `...slats(x, y0, y1, depth, barThickness, gap)` slat armour cage (catches wide warheads).
  - `ground(x0, x1, depth, mat, label)` background ground slab (flagged `bg`, doesn't count as target).
  - `goal(x, y, w, h, label, minE)` goal zone rectangle; a track entering it with > minE joules
    (default 5 J) counts as a breach. Put it right behind the protection, covering what is protected.
  - opts on any part: `{ ghost: true }` = drawn faded (decor); `{ bg: true }` = backdrop, not a target.
- Use real materials with real thicknesses: 0.8 mm car skin is `0.0008`. Thin layers are fine (the
  renderer draws everything at least 2 px). The physics resolves sub-millimetre layers correctly.
- Keep each map under ~100 parts; avoid hundreds of tiny circles. Shots must stay fast (< 250 ms).

## Map fields (all required unless noted)

```
id      lowercase-with-dashes, unique across ALL files (check maps.js and the other agents' names are
        likely different - prefix nothing, just be specific: 'gun-safe-cheap', 'tl30-safe')
cat     one of: 'Everyday', 'Walls & buildings', 'Cars & trucks', 'Armour & shields', 'Military vehicles',
        'Vaults & safes', 'Fortifications', 'Nature & water', 'Air & space', 'Weird & wonderful'
name    short title, <= 26 chars ('Gun safe', 'Up-armoured Humvee door')
scene   backdrop: range street house indoor vault desert field pool sea space sky castle snow lab forest
blurb   <= 140 chars, one or two punchy sentences: what is it, what is the question
fact    one true, interesting sentence (the kind of thing you'd tell a friend) shown after the shot
view    [x0, y0, x1, y1] visible window in metres. Aspect (x1-x0)/(y1-y0) between 1.3 and 2.0.
        Frame the object so it fills ~70% of the width with the approach side visible.
aim     [x, y, angleDeg]
ammo    default ammo id - the most interesting "does it get through?" round for this target
range   (optional) default range in metres for this map (a sniper at 300 m, a carjacker at 5 m)
tests   3 to 8 ammo ids that tell the story (some get in, some don't). The validator fires them all.
goal    goal(...)
parts   [...]
medium  (optional) 'water' | 'vacuum'
```

## Quality bar

- **Real construction.** Look like the real thing in cross-section, with the real layer stack and real
  thicknesses (approximate is fine, plausible is required). A gun safe is 12-gauge (2.7 mm) steel +
  drywall fire board + 12-gauge inner; a TL-30 safe is ~25 mm of composite (hard plate + concrete-ish
  fill); a Humvee door is ~5 mm aluminium + glass; MBT side skirts are thin steel with spaced armour
  behind. Use your own knowledge; no web access needed. Do not invent fake materials.
- **The results must make sense and be interesting.** The test list should split: some rounds get in,
  some don't. A light-armour map where nothing stops a .22 or everything stops a tank shell is a bug in
  your map. If the default round always gets in AND every test round gets in, rethink.
- Shots from the side through the "interesting" part. Some maps from above (manhole cover, tank roof,
  bunker roof, carrier deck: angle -60 to -90), some at an angle (sloped glacis, bird strike on a
  windshield, skipping a stone off water).
- Plain ASCII text only in every string (no emoji, no curly quotes, no special symbols, no degree sign).
- Variety of scenes and camera scales: a smartphone (10 cm view) through a dam crest (30 m view).
- Don't duplicate the existing 12 maps or another agent's categories.

## Process

1. Read maps.js and tables.txt. Skim physics.js `M(...)` material table and the top of ammo.js.
2. Write maps a few at a time. After each batch run check-maps and preview; LOOK at the PNG.
3. Tune construction (real thicknesses), aim, view, default ammo and tests until every map is right.
4. Final: check-maps 0 errors 0 warnings for your file, a final preview PNG you have looked at.
5. Report back: list of map ids + names, anything odd in the physics you noticed (with numbers),
   and the path of your final preview PNG. Keep the report short.
