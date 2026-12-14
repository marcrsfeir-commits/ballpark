# BREACH 3D scenes ("dioramas"): builder brief

Marc wants every BREACH target to sit in a **full, detailed 3D mini-map** of where it really is, like the finished
gold reserve vault: the building, grounds, rooms, furniture, vehicles, terrain, lights. Original look only.
Reference builder: `games/breach/diorama.js` (`DIORAMAS['gold-vault']`, near the end). Read all of it first.
Kit implementation: `games/breach/view3d.js`, function `dressKit(t)`.

## Where your code goes
- Your category file only: `games/breach/dio/<cat>.js`. It exports `SCENES = { '<map id>': k => { ... } }`.
  The cars builder may also add `games/breach/dio/cars-lib.js`.
- **Do not edit any other file** (view3d.js, diorama.js, main.js, maps*.js, physics.js, sw.js...). Other builders and
  Claude edit those at the same time. If you need a kit change, work around it inside your file and say so in your report.
- Import helpers from `'../diorama.js'`: `T` (cached canvas textures), `look(name, o)` (material looks), `bx`, `cyl`,
  `moved`, `mergeGeos`, `batcher`, `barGeo`, `worldUV`, `tree`, `jiggle`, `applyLook`. Randomness: `self.BreachPhys.rng('dio-<id>')`
  (deterministic). Never use Math.random.
- You can add your own textures in your file (canvas, max 1024 px, cache them in a module-level object; set
  `tex.userData.keep = true` so target changes do not dispose them) and your own look objects
  (`{ map, rep:[u,v], color, rough, metal, emissive?, emissiveIntensity? }`, the same shape `look()` returns).

## Coordinates and the slice
- Physics is a 2D section: x along the shot (rounds come from the left, -x), y up. The 3D view extrudes it in z.
- The **slice** is the part of the world the physics simulates: z in [-k.depth/2, +k.depth/2]. Slice parts are drawn
  by the game. You do **not** rebuild them, you build the world around them.
- Camera starts at +z looking toward -z. **Cutaway is on by default**: everything at z > cutZ (usually 0) is clipped,
  so the 3/4 view looks into the cut. Build the scene so it reads well with the cutaway on AND off.
- Map data: `node "%TEMP%\bp-pptr\wparts.cjs" <id>` lists every slice part (label, material, bbox) and the depth.
  Read the map's definition in `maps.js` / `maps-a.js` / `maps-b.js` / `maps-c.js` too.
- `k.floorY` = studio floor height (map view[1]). If your ground is elsewhere or coloured, call `k.ground(y, '#hex')`
  so rubble and dust land on it.
- Keep the line of fire clear: nothing of yours inside the slab (|z| < depth/2) except pieces that continue slice
  parts, and nothing crossing the shot path in front of the target.
- Content parts (people, cargo, the "goal") are drawn by the game. Leave them alone.
- Scales vary hugely: `lm-wall` view is 16 cm, `satellite-panel` 26 cm, `smartphone` 23 cm; `aircraft-shelter` 30 m,
  `carrier-deck` 26 m, `bunker-deep` 22 m, `moon-base` 18 m. Model the real surroundings at real size.

## Kit (k)
- `k.part(label)` → slice part meshes with that label (array; usually take `[0]`).
- `k.hide(M, noCap)`: hide a slice part's own mesh (its decor children stay). `noCap`: the cutaway does not draw it
  flat either (use when you rebuild it in 3D, as the vault does for racks and bars).
- `k.styleOf(M, L)`: give a slice part your look (world-space UVs), so it matches the pieces that continue it.
- `k.ext(M, geo, L | [L...], { cap, capLook, prio })`: static geometry that **continues** slice part M beyond the slab
  (the rest of a wall, a floor, a roof). It shares M's damage, so holes, heat and char show on it. `cap`: a polygon
  (x,y) drawn as its section face when the cut crosses it.
- `k.on(M, geo, L, { rig: true })`: geometry that **is part of** M (a child of its mesh). It moves, burns and vanishes
  with it (use for contents / loose things built in 3D).
- `k.deco(geo, L, { uvBox, axis, map, double })`, `k.add(geo, L)`: scenery with no damage.
- `k.around(geo, L)`: a whole object that wraps the slice (car body, tank, aircraft, tree trunk, rock). It is drawn
  twice, clipped to |z| > depth/2, so the slice's own section shows in the gap. Use it for complex models that you
  build whole instead of piece by piece.
- `k.sign(key, text, bg, fg, x, y, z, w, h, facing 'x-'|'x+'|'z-', { emissive, w, h, font })`: a painted sign.
- `k.cap(poly, L, z0, z1, prio)`: a section face for a piece that crosses the cut.
- `k.light(color, intensity, dist, x, y, z)`: a point light (max 3 per scene).
- `k.batcher()`: merge many geometries per look key: `B.add(key, geo)`, then `B.flush((key, geo) => k.deco(geo, LOOKS[key]))`.
- `k.view({ pos:[x,y,z], tgt:[x,y,z] })`: the default 3/4 camera for this target. Frame the scene AND the slice.
- `k.coarse`: true on phones. Skip fine detail there (fewer trees, bolts, props).
- `k.depth`, `k.floorY`, `k.S` (scene size), `k.def` (the map), `k.world`.

## Rules (Marc's, hard)
- NO EMOJI anywhere, not even in comments (`node "D:\Claude Work\ballpark\tools\check-emoji.mjs"` must pass).
- Original content only: no real brands, logos, trademarks, real military unit markings, real company names. Generic
  names on signs ("RESERVE DEPOSITORY", "PHARMACY", "AIRFIELD 3").
- Performance budget per scene after the build: about 120 extra draw calls and 150k triangles at most. Batch repeated
  geometry by look; reuse looks; no tiny shadow casters; max 3 point lights.
- Never kill node processes and never restart servers. The game server is already on http://localhost:8813.

## Testing (do it for every scene)
Run from `%TEMP%\bp-pptr` (puppeteer-core lives there):
- `MAP=<id> CAMS='[["default",null],["close",{"pos":[x,y,z],"tgt":[x,y,z]}]]' node vault-shot.mjs <tag>`
  writes `%TEMP%\bp-pptr\diorama\<id>-<tag>-<cam>.png`, prints the camera and any console errors.
- `FIRE=<ammo id> MAP=<id> node vault-shot.mjs <tag>` fires one shot and screenshots after (`-fired.png`). Use a
  strong round for the target (e.g. `kornet`, `k120`, `mk82`, `cruise`, `r50`) and check holes and debris look right
  on your scenery.
- `W=375 H=812` for the phone size.
- Look at every PNG with the Read tool and fix what looks wrong: floating objects, gaps at joins, z-fighting, objects
  through the slice, bad scale, empty-looking areas, the default camera not showing the target.
- Zero console errors or warnings from your file.

## Report back
Scenes finished (ids), anything skipped or weak, kit changes you wished for, and 2-3 screenshot paths of your best views.
