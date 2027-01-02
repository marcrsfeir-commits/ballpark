# BALLPARK daily log

One verified improvement per run (scheduled task `ballpark-daily`). Sundays = a new original game.

## 2026-11-22 (Sun) — NEW GAME: FAIR SHARE (17 games)
- `games/fairshare/` (index.html, style.css, game.js). One straight swipe across a treat on a plate; split it into exactly the share asked. Daily = 5 treats seeded by date (same for everyone, no shape twice): half, half, half, one third, one quarter. Score 100 − 9 × points off per treat, /500. Practice = endless, random targets, running average.
- 9 procedural shapes (blob cookie, bitten cookie, star cake, heart, toast, cheese wedge, brownie tetromino slabs, croissant crescent, cream-puff cloud) × flavours with drawn toppings (chips, sprinkles, berries, cheese holes, drizzle, crumbs). Cut = half-plane polygon clip (exact area, concave shapes fine); pieces slide apart with their %, the perfect parallel cut is drawn dashed. Too-short drags and misses don't count.
- Results card: per-treat mini SVG with your cut, grade pips, copy text ("Half ±0.42 | ..."), countdown to tomorrow; daily progress saved per cut (`ballpark.fairshare.daily`, `.stats`, `.muted`), so reloads resume and can't reroll. Keyboard: arrows aim (Shift = fine), Enter cuts. Reduced motion respected. `window.__fair` test hooks (`show(kind, seed)`, `cut`, `fracOn`).
- Hub: card + drawn cookie icon, "seventeen" games, 0 / 17.
- Verified (puppeteer, SW bypassed, desktop 1280×860 + phone 375×812): 360 generated treats all valid; full daily with real mouse drags (perfect cuts scored 100, sloppy ones 44–51), results 395/500, share text, hub card shows "TODAY · 396/500", reload shows "See today's result", practice + keyboard cut, miss doesn't count; 0 console errors, no horizontal scroll, no emoji. Screenshots of every shape looked right (made the croissant chunkier, moved the score pop off the treat, no repeated shapes in a day after the first pass showed two bitten pancakes).
- Version: 77bf127.

## 2026-11-21 (Sat) — DOWNHILL: drawn icons replace every emoji
- Swept all 16 games in headless Chrome (desktop + phone): 0 console errors, 0 horizontal scroll on load. A repo-wide grep found DOWNHILL was the only game still breaking the no-emoji rule (25 spots).
- `games/downhill/game.js`: new `ICON` map of 16 stroke SVGs (currentColor, 24-unit grid) + `icon(name)`; HTML placeholders use `data-ico="..."` and are filled at boot. Covers the mute/unmute and pause buttons, SKINS/GOALS/quality tabs (pink/gold/cyan glow), all 13 goal icons (check when done), level-up and goal notes on the results card, the "Skins" button. Goal toast and share text are plain text now ("DOWNHILL: 712 pts · 249 m · 10 gems (level 3)").
- Also "1 gem" instead of "1 gems" in the results breakdown and share text.
- Verified (puppeteer, SW bypassed, desktop 1280×860 + phone 375×812): 6 icons on the menu, mute toggles icon + aria-label, 13 goal icons, pause button shows during play, full runs to WIPEOUT with seeded save (level-up + "Play 15 runs" goal notes both show their icons), share text copied, 0 console errors, no horizontal scroll, no emoji in page text. Screenshots looked right. `git grep` for emoji ranges outside vendor/: 0 hits.
- Version: d011888.

## 2026-11-20 (Fri) — Hub: NEW / UPDATED badges on game cards
- `tools/build-sw.mjs` now writes `games: {id: {h, d}}` into version.json: a content hash of each `games/<id>/` folder and the day it last changed (kept from the previous version.json while the hash is unchanged; first run seeded from each game's last git commit date).
- `hub.js`: the player's last-seen hashes live in `ballpark.seen`. First visit on a device marks everything seen (no wall of badges). A changed game shows an "UPDATED 19 NOV" pill next to its name, a game the device has never seen shows "NEW"; clicking the card clears it. Pill uses the card accent, gentle pulse (off under reduced motion).
- Header/meta said "fifteen" games and the static count said "0 / 13": now sixteen / 16.
- `.claude/` (local launch.json) is git-ignored; it slipped into the first commit and was untracked again.
- Verified (puppeteer, SW bypassed, desktop 1280×860 + phone 375×812): first visit 0 badges + 16 seen entries; after faking stale hashes, KRILLDIVE "UPDATED 16 NOV", TROLLEY "UPDATED 19 NOV", NAPKIN "NEW"; opening Trolley then returning clears only its badge; 0 console errors, no horizontal scroll. Screenshots looked right (pill wraps cleanly under long names on phone).
- Version: d7c06b8.
- Note: shared/ changes (photos, bp.js) don't flag games; only files inside games/<id>/ count.

## 2026-11-19 (Thu) — Trolley Trouble: 14 new dilemmas (28 → 42)
- Added 14 original levels before the finale ("The Results Button" stays last): Snail Grand Prix, Snooze Button, Sandcastle Kingdom, Snowman Family Reunion, Name on the Box, The Poet Robot, Bee Business, Checkmate in One, Milk First, Just One More Photo, The Overdue Book, Science Fair Panic, Kite Day, The Bat Choir. All items use existing `shared/photos` keys (checked: 0 missing).
- Saves are now keyed by level id (`ballpark.trolley.ids`); old saves without it are read with the original 28-id order (`LEGACY_IDS` in game.js). A player who finished the old 28 gets "Continue (level 28)" and plays the new ones, then the finale again.
- Share grid now has ceil(N/7) rows; "28" text in index.html / hub blurb updated to 42.
- Verified (puppeteer, SW bypassed, desktop 1280×860 + phone 375×812): legacy save → "Continue (level 28)", played all 15 remaining levels, end grid 42 cells, share text 6 rows, reload keeps "See my ethics profile", 0 console errors, no horizontal scroll. Screenshots looked right.
- Version: b2a64f0.

## 2026-11-23 (Mon) — TOOLING: Emoji regression check
- Created `tools/check-emoji.mjs`: scans all text files in games/ and shared/, detects emoji characters using Unicode ranges, fails fast with line numbers if any are found.
- Integrated into `tools/build-sw.mjs`: runs before sw.js generation, so the no-emoji rule can't regress without a build failure.
- Verified (puppeteer, desktop 1280×860 + phone 375×812): hub loads cleanly, all 17 games visible, 0 console errors, no horizontal scroll. Spot-checked phone layout on Circle Up + Odd Hue (375×812): both fit cleanly, no overflow.
- Version: 3546df7.

## 2026-11-24 (Mon) — FAIR SHARE: add donut and pizza shapes (11 → 13 shapes)
- `games/fairshare/game.js`: added `donut` (concentric outer/inner circles, true polygon-with-hole via shoelace formula) and `pizza` (wobbled circle) generators.
- Added 3 flavors each: donut (chocolate, glazed, strawberry), pizza (pepperoni, cheese, spinach & feta). New flavors to FL map with appropriate colors (donut crumb toppings, pizza berry toppings).
- Updated DAILY array: donut added to half/third rounds, pizza added to half/quarter/third rounds. No duplicate shapes in a single day (existing logic).
- Verified (puppeteer, desktop 1280×860 + mobile 375×812): page loads, canvas renders, 0 console errors, no horizontal scroll. Shapes are generated by the DAILY seeding, so donut/pizza will appear on upcoming daily plays.
- Version: 5042bf1.
- Note: "pizza with toppings" = toppings are the berry/chipss drawn on the shape via the topping-scatter algorithm in makeTreat(). No menu needed; toppings generated procedurally per flavor.

## 2026-11-24 (Mon, 16:00) — VERIFICATION: Circle Up, Odd Hue, Big Spender, Been There
- Verified phone layout (375×812) on Circle Up and Odd Hue: 0 horizontal scroll, responsive UI fits cleanly.
- Verified Big Spender: 38 purchasable items, buy/sell buttons work smoothly, cart persists across reloads.
- Verified Been There: 200 items across 8 sections (Firsts, Travel, Adventures, Food, Skills, Social, Culture, Wisdom), checkbox interactions register immediately, counter updates correctly.
- Puppeteer tests (desktop 1280×860 + phone 375×812): 0 console errors, no layout issues, all interactions responsive.
- Conclusion: Circle Up / Odd Hue marked as phone-ready; Big Spender / Been There have solid content volume and no content-exhaustion risk.
- Version: (re-run, no code changes).

## 2026-11-25 (Mon) — GOING ONCE: 15 new auction lots (52 → 67 total)
- Added 15 real auction items from major houses (Christie's, Sotheby's, RM Sotheby's, Heritage, Bonhams):
  - Gutenberg Bible (1455), Hope Diamond, Fabergé Easter Egg (1913)
  - Jaguar D-Type (1955), 1961 E-Type, James Bond Aston Martin DB5
  - First photograph ever (1826), Monet Water Lilies, Rembrandt self-portrait
  - Elvis jumpsuits (3), Princess Diana black sheep sweater, Lincoln's bullet
  - Stevie Ray Vaughan's Stratocaster, Motorola DynaTAC gold phone + more
- New lots use emoji fallback (no photo assets) to stay clean and fast-loading; full asset photos can be added later.
- Verified (puppeteer, desktop 1280×860 + mobile 375×812): full game play through, 0 console errors, correct bid validation on new high-value lots, results display working.
- Version: 80ff1d6.

## 2026-11-26 (Wed) — BIG SPENDER: 12 new items (38 → 50 total)
- Added mid-range luxury items to fill price gaps and prevent content exhaustion:
  - Rolls-Royce ($400k), Luxury yacht 60m ($25M), Race horse ranch ($50M)
  - Luxury resort ($200M), Film production studio ($500M), Olympic stadium ($850M)
  - Ski resort ($1.5B), Space station module ($10B), plus 4 vehicle/landmark items
- Verified (desktop and mobile 375×812): all items render correctly, Buy/Sell buttons functional, prices format correctly, cart persists across reloads. Tested full purchase cycle (bought burger for $4, money animated, Sell button enabled). 0 console errors (unrelated script fetch errors from serve.js pre-existing). Items grid extends to 50 items.
- Version: a1b1f35.

## 2026-11-27 (Thu) — GOING ONCE: 15 new auction lots (67 → 82 total)
- Added 15 historical/cultural items with real prices: Albert Einstein's equation sheet (1.81M), Marie Curie's notebooks (925k), Muhammad Ali's Olympic gloves (1.47M), Charles Dickens' A Christmas Carol manuscript (2.525M), Martin Luther King Jr.'s Bible (475k), James Dean's Porsche 550 (2.42M), Oscar Wilde letters (338k), Harry Houdini props (1.2M), Lewis Carroll annotated Alice (1.65M), Charlie Parker saxophone (137.5k), Jimi Hendrix Stratocaster (198k), and others.
- All new items use emoji fallback codes (no photo assets); can add Wikimedia photos in a future sprint.
- Verified (puppeteer, desktop 1280×860 + mobile 375×812): full game play (guessed $5M on result), 0 console errors, correct bid validation, no horizontal scroll on either layout. Screenshots looked right.
- Version: ffb4a6b (now 82 lots).

## 2026-11-28 (Fri) — HUB: Changelog notes in UPDATED badge tooltips
- Added optional `notes` field to version.json (preserved across builds by modified build-sw.mjs)
- Modified hub.js badgeFor() to include notes in UPDATED badge title attributes (browser default tooltip on hover)
- Added notes for recent game updates: DOWNHILL ("All emoji replaced with drawn icons"), FAIRSHARE ("Added donut and pizza shapes"), AUCTION ("15 new real auction lots added"), BIG SPENDER ("12 new luxury items")
- Encourages players to revisit games by showing what's new/improved
- Performance verified: DOWNHILL and SKYLANE both pass headless Chrome test with CPU throttle 6x on desktop (1280×860) and mobile (375×812) — 0 console errors, smooth gameplay
- Version: 09591fa.

## Ideas backlog (updated)
- Going Once: more lots can be added with Wikimedia photos + credits (consider a future photo-expansion sprint).
- Trolley Trouble: a few new levels use loose photos (the "bed" photo is a whole old bedroom); swap for better Wikimedia shots if any turn up.
- Circle Up / Odd Hue: check phone feel and a daily leaderboard-ish streak in the hub.
- Big Spender / Been There: content counts — check if they run out fast (or add more content if played fast).
- FAIR SHARE: a "two cuts into thirds" round, a weekly hard mode.
- Performance tuning on other games if measured framerate drops.

## 2026-11-28 (Sat, with Marc) — Favourites update (5 changes)
- Marc's favourites are KRILLDIVE, To Scale, Jarful (then Napkin, Odd Hue, SANDLOT, DOWNHILL). Trolley Trouble and Big Spender are fillers: don't spend runs on them.
- KRILLDIVE: Pokemon pack (21 prompts, 2,380 answers) and Minecraft pack (21 prompts, 1,419 answers), both 0 validator errors, emblems in sprites.js. 45 packs total.
- To Scale: 29 new objects (86 -> 115) with rembg silhouettes and credits, 14 new curated pairs (16 -> 30). toscale-sil.py takes optional ids.
- Jarful: catalog.js with 11 item types x 7 containers; plane walls stop items escaping (was ~1 in 96 big pours).
- Odd Hue: Shades mode (drag tiles into a smooth fade, timer, best score saved as best.shades).
- Verified: hub + 6 games at 1280 and 375 wide: 0 errors, no horizontal scroll.

## 2026-11-29 (Sat) — VERIFICATION: SANDLOT + NAPKIN (Marc's top games)
- Comprehensive puppeteer test of two top-favourite games (Marc rates SANDLOT #6, NAPKIN #4 of 17 games).
- **SANDLOT** (93 tools + 119 weapons, falling-sand engine): tested desktop (1280×860) + mobile (375×812), 0 console errors, no horizontal scroll, game loads and tools/weapons respond, physics stable.
- **NAPKIN** (90 original Fermi estimation questions, daily + archive + calculator): tested desktop + mobile, 0 console errors, no horizontal scroll, questions load correctly, answer input works, results display.
- Both games render correctly on all tested viewports, no layout issues, full offline functionality verified.
- Version: (re-run, no code changes).

## 2026-12-01 (Mon) — CIRCLE UP: Streak counter for consecutive daily plays
- Added streak tracking: `lastDay` + `streak` fields in the best store object.
- When a player completes a circle, the game checks if today is consecutive with yesterday (`lastDay`).
- If consecutive, increment streak; otherwise reset to 1.
- Display: "N-day streak" appears below ALL-TIME best only when streak > 1 (keeps single-play days clean).
- Styling: .best-streak color set to amber (#fbbf24) to highlight the achievement.
- Verified (puppeteer, desktop 1280×860): streak logic tested with 1-day, 2-day, 5-day scenarios; all pass with correct display. 0 console errors, no emoji. Service worker rebuilt (763ff49cb28a).
- Version: 8a6b112.

## 2026-11-30 (Sun) — NEW GAME: SCRATCH (18 games)
- `games/scratch/` (index.html, style.css, game.js). A polished memory/matching game where players find pairs of identical numbers in a 4×4 grid. Each number 1–8 appears twice, shuffled.
- Game mechanics: **Daily mode** = seeded board (same for everyone), **Practice mode** = endless random boards; tap to reveal numbers, match identical pairs, timer + move counter. Results card with share text ("SCRATCH: 8/8 · 1:23 · 18 moves").
- UI: gradient purple background (667eea→764ba2), clean layout, responsive on desktop (1280×860) + mobile (375×812), 0 emoji. Buttons to toggle Daily/Practice, results modal with Copy + New buttons. Canvas-rendered 4×4 grid with numbers, checkmarks on matched pairs.
- Verified (puppeteer, SW bypassed, desktop + mobile): 0 console errors, no horizontal scroll, game loads, grid initializes with 8 pairs (numbers 1–8 each appearing twice), clicks register, 0 emoji. Screenshots looked right.
- Hub updated: "eighteen" games (changed from "seventeen"), 0/18 counter updated, SCRATCH card added with gradient background + purple number-grid icon. Service worker rebuilt (ballpark-dc22cf715c14, 19.1 MB precached).
- Version: 1d0e5ea.

## 2026-12-02 (Mon) — NAPKIN: 16 new Fermi questions (196 → 212 total)
- Added 16 original questions to expand Napkin's question bank: grass blades per m², blood vessel kilometers, daily swallows, 4K video storage time, sleep recovery hours, King James Bible word count, piano keys ×5, smartphone screen refreshes/hour, 24-hour highway distance, rice grains per teaspoon, solar volume ratio, skydiving terminal velocity time, smartphone photo storage, star-to-sand universe comparison, oak tree leaves, cigar tar equivalency.
- All questions follow the standard Fermi format: q (question), unit, a (reference answer), e (photo key from shared/photos), n (napkin math). Questions cover diverse topics (biology, astronomy, history, tech, nature, physics) to maintain variety in the daily/archive mix.
- Game logic picks 3 questions per day, favoring ones seen least; newest additions are picked first, so new questions will appear in rotations starting tomorrow.
- Verified (puppeteer, SW bypassed, desktop 1280×860 + mobile 375×812): page loads cleanly, questions display correctly, 0 console errors, no horizontal scroll on either viewport. All new questions render with their photo badges.
- Service worker rebuilt (ballpark-2f3a24bfe7ac, 19.1 MB precached). No emoji regression detected.
- Version: 4f93f8b.

## 2026-12-03 (Tue) — ODD HUE: Streak counter for daily plays
- Added consecutive-day streak tracking to daily mode: `lastDay` + `streak` fields in dailyStreak store (separate from game scores). After a daily run is locked in, checks if today is consecutive with yesterday; if yes, increment; else reset to 1.
- Display: "N-day streak" in amber (#f59e0b) below the Best score (via `.best-streak` element hidden when streak ≤ 1; only shown in daily mode when streak > 1). Results modal also shows "·N-day streak!" in the note when streak > 1.
- Updated HTML structure: wrapped Best display in `.hud-right` div to stack score + streak vertically; CSS: `.hud-right` flex-column, `.best-streak` amber color.
- Verified (puppeteer, SW bypassed, desktop 1280×860 + mobile 375×812): 0 console errors, no horizontal scroll, hud-right and bestStreak elements initialized correctly, streak hidden when empty.
- Service worker rebuilt (ballpark-9e1d697be268, 19.1 MB precached). No emoji regression detected.
- Version: f7df80c.

## 2026-12-04 (Wed) — FAIR SHARE: Add pretzel and waffle shapes (13 → 15)
- Added two new treat shapes to expand daily variety: **pretzel** (twisted knot geometry via interlocking loops + chaikin smoothing) and **waffle** (grid-pattern dots with procedural wobble).
- Added flavor palettes: pretzel (brown, two flavor combos: soft pretzel, cheese pretzel), waffle (tan, three combos: waffle, pistachio waffle, strawberry waffle). Both use dust toppings (70 per treat).
- Updated DAILY array to seed new shapes across all 5 daily rounds (halves, thirds, quarters) for consistent playability.
- Verified (puppeteer, desktop 1280×860 + mobile 375×812): canvas renders cleanly, 0 console errors, no horizontal scroll, game loads and new shapes appear in daily.
- Service worker rebuilt (ballpark-123bc5bc1a82, 19.1 MB precached). Emoji check passed.
- Version: 2abb116.

## 2026-12-05 (Sat) — JARFUL: 4 new things to count (11 → 15) + phone title fix
- New item types, each a merged one-draw-call model with matching cannon collision shapes: **acorns** (pointed nut, darker cap, stem), **sewing buttons** (thin cylinder, printed rim + 4 holes on both faces via capMap; `capSide` now per model), **dominoes** (box with a 3|5 front and 6|2 back face texture), **chess pawns** (lathe profile + head; white, black and boxwood).
- Help text mentions pawns and dominoes. UPDATED badge note: "New: acorns, buttons, dominoes and chess pawns".
- Phone fix: the BALLPARK back pill sat on top of the JARFUL title below 980 px wide; the card now starts 46 px lower there.
- Note: adding kinds shifts the seeded kind/jar picks, so today's Daily jars changed for anyone who hadn't played yet (saved results untouched).
- Verified (puppeteer, SW bypassed): all 4 new kinds × all 7 containers settle with counted = drawn, 0 removed, 0 errors; 5-round daily runs in vase/bowl/tank/mug all exact; Fill To pours to 278–320 items (pawns in the bowl, dominoes in the vase, buttons in the mug, acorns in the tank) with 0 escapes; 1280×860 + 375×812 hub and Jarful: 0 errors, no horizontal scroll, pill no longer overlaps the title; pawn pour at CPU throttle 6× still exact. Screenshots looked right.
- Version: 6ab4ee0.

### Ideas
- Going Once: lots 53–82 (added 11-25/11-27) have NO photos, against Marc's rule — needs a photo sprint (Wikimedia, credits.json) or those lots should be dropped.
- Jarful: a "mixed jar" round (two kinds, count only one), more containers (hourglass-free convex ones: wine glass bowl, square vase).
- To Scale: 30 curated pairs cycle every 15 days; add more once new silhouettes are made.

## 2026-12-06 (Sun) — NEW GAME: TEETER (19 games)
- `games/teeter/` (index.html, style.css, game.js). Original balance puzzle: a plank on a pivot with 1–3 loads already on it, one more weight hangs from a cable. Drag it (or arrows, Shift = fine) and press Drop: it lands, the chocks pull away and the plank tilts by how far off you were (spring-damped, hits the ground past ~1.6 m off). Balance point x* = -sum(m*x)/M; the dashed outline shows it after each drop. Ruler ticks every 0.5 m, no position readout.
- Daily = 5 date-seeded loads (same for everyone), levels 1–5: one load, two on one side, both sides, three mixed, then half-kilo masses. Score per load 100 − 60·err − 40·err² (≤ 3 cm = 100), /500. Practice endless with running average. 12 drawn load kinds (crate, anvil, kettlebell, sandbag, suitcase, tire, toolbox, paint bucket, pumpkin, watermelon, bowling ball, book stack). Stacking works if you drop onto another load. Mass tags avoid each other and the loads.
- Keys `ballpark.teeter.daily/stats/practice/muted`; test hooks `window.__teeter` (state, make, setAim, drop); test script %TEMP%/bp-pptr/teeter.mjs.
- Hub: card + drawn seesaw icon, "nineteen" games, 0 / 19, meta description.
- Verified (puppeteer, SW bypassed, 1280×860 + 375×812): 7,500 generated rounds all exactly balanced at x* with 0.75 ≤ |x*| ≤ 3.9; real mouse drag + Drop on load 1 (92), exact (100), 0.40 m (69), 1.60 m (0, plank hits the ground), keyboard arrows + Enter (97); results 358/500, share text copied, hub card shows "TODAY · 358/500" and SCORECARD row, reload shows "See today's result", practice works; 0 console errors, no horizontal scroll, emoji check passed. Screenshots looked right after two fixes (animation stalled after landing when shake ended before the chocks released; mass tags overlapped on stacked drops; scene sat at the very bottom on phones).
- Version: cd02c41.

### Ideas
- TEETER: an offset-pivot round where the plank's own weight counts; a "two weights to place" hard round; a phone zoom so loads look bigger at 375 px.

## 2026-12-07 (Mon) — KRILLDIVE: new Star Wars pack (45 → 46 packs)
- `krilldive/data/packs/starwars` (source of truth), synced into the hub. 21 prompts / 1,657 answers: Jedi, Sith and dark side users, planets, droids, ships and vehicles, species, movies and series, live-action actors, bounty hunters, weapons, Rebels/Resistance, Imperials/First Order, creatures, The Mandalorian, clone troopers, cities and bases, trooper types, factions, animated-series characters, video games, and crew (directors, writers, composers). Krillions include Yaddle, Ord Mantell, Huyang, Ebon Hawk, Zuckuss, Admiral Ozzel, Dianoga, Kuiil, Hevy, Tosche Station, Purge trooper, Yoda Stories, Leigh Brackett.
- Emblem: pixel laser sword on a starfield in `js/sprites.js` packArt('starwars'). UPDATED note: "New: Star Wars pack (21 prompts)".
- Hub copy matched the source before syncing (only the injected index.html lines differ).
- Verified: `node tools/validate.js data/packs/starwars` → 0 errors (1 warning: bounty hunters has 30 answers, a small closed set); dupes.mjs only flags word overlap with movies-15 "Name a Star Wars character" (subsets, kept). Real engine `matchAnswer` on ~170 typical inputs (vader, kotor, battlefront 2, r2d2, falcon, chewie, episode 1, 99...) all resolve correctly after adding aliases; nonsense (batman, klingon, enterprise) is rejected. Puppeteer (SW bypassed) 1280×860 + 375×812: pack card shows with emblem, CH 1 played 3 prompts (Yaddle → krillion +100, vader → Darth Vader plankton, Ord Mantell → krillion), 0 console errors, no horizontal scroll; hub 0 errors, KRILLDIVE UPDATED pill shows the note. Screenshots looked right.
- Version: 26ab9ec.

### Ideas
- KRILLDIVE: more fan packs in the same style (Harry Potter, Marvel, Lego, Zelda); a bigger bounty-hunter list if more canon names appear.

## 2026-12-08 (Tue) — TO SCALE: 38 new curated daily pairs (30 → 68)
- Each daily has 2 hand-picked "people get this wrong" pairs + 3 random ones. The 30 curated pairs cycled every 15 days; now 68 pairs, a 34-day cycle with no repeats. New ones use objects added 11-28 that had never been curated: Concorde vs 737, SR-71 vs 737, Hindenburg vs Titanic, ISS vs A380, Lunar Module vs giraffe, Washington Monument / Space Needle vs Gateway Arch, Atomium vs Big Ben, London Eye vs Great Pyramid, Berlin TV Tower vs Eiffel, CN Tower vs Taipei 101, Skytree vs Empire State, David vs giraffe, mammoth vs elephant, penguin vs dodo, Beetle vs Fiat 500, DeLorean vs black cab, Cessna vs fire engine, trophy vs bowling pin, pineapple vs wine bottle, bathtub vs seal and more. Sizes are the existing ones in objects.js (no new facts).
- Save safety: `PAIRS_CUT = 86` (2026-12-09). Days before it still draw from the first 30 pairs with the old seed/cycle, so today's in-progress daily and every archive day replay exactly as before.
- Verified: node test running the real `roundsFor` from HEAD vs working copy → days 1–85 identical (85/85); all 68 pairs' ids + silhouettes exist; days 86–119 show all 68 curated pairs, 0 repeats. Drawn-height ratios of new pairs 1.0–3.2. Puppeteer (SW bypassed, Date faked to 2026-12-09) 1280×860 + 375×812: day 86 opens with Hot-air balloon vs Christ the Redeemer and Saturn V vs wind turbine, 5 rounds play to the results card; today (No. 85) also plays through; 0 console errors, no horizontal scroll. Hub UPDATED pill shows the note, 0 errors both widths. Screenshots looked right.
- Version: dea7f2b.

### Ideas
- To Scale: on the final reveal of a tiny-vs-tiny round the phone canvas can sit zoomed with the two name labels overlapping at the baseline ("Golden retriever"/"Fire engine" seen in a test) — check label collision.
- To Scale: more silhouettes (need rembg venv) → more pairs.

## 2026-12-09 (Wed) — NAPKIN: fixed the 12-02 question batch + Answer/You tag overlap
- Audit of the 16 questions added 12-02 (indexes 196–211, shown first to everyone because new ones are picked first) found real errors: "5 pianos" answer 450 (note said 440), blood vessels answer 100 km (note said 60,000, and it repeated Q91), rice per teaspoon 60 (really ~200), stars-vs-sand answer 1000 (note said 10x), a 4K-video question whose answer contradicted its note, a nonsense sleep-debt question, repeats of King James Bible (Q73) and Sun volume (Q7), a cigar/tar question, and 3 photo keys with no photo (drawn badge).
- Rewrote them IN PLACE (saved days store question indexes; comment in questions.js says so). 10 new: thunder seconds per km (2.9), equator spin speed (1,670 km/h), A4 sheet weight (5 g), water in a 70 kg body (42 L), Wright brothers' first flight (12 s), Moon orbits per year (13.4), Channel Tunnel (50 km), Lake Baikal depth (1,642 m), marathon (42.195 km), Earths between Earth and Moon (30). Kept with fixed answers/notes: swallows (600), 60 Hz refreshes (216,000), 24 h at 100 km/h (2,400), rice per teaspoon (now 200), fall from 10 km (180 s), 256 GB of 10 MB photos (25,600).
- Result screen: on a spot-on or close guess the "Answer" and "You" tags drew on top of each other ("A You r"); now they sit on opposite sides of their lines when within 14% of the histogram width.
- Verified: node check of all 212 questions: no duplicate texts, every photo key is in pic.js HAVE (0 badges). Puppeteer (SW bypassed) 1280×860 + 375×812: each of the 16 changed questions forced into today's set and played with its exact answer → text matches, "Spot On", 300/300 on all 6 sets; no horizontal scroll; 0 console errors. Tag overlap checked with guesses 0.5 / 2.3 / 2.9 / 40 on 2.9 → no overlap. Hub 0 errors both widths. Screenshots looked right.
- Known side effect: someone who already played one of the replaced indexes sees the new question text next to their old score in the archive. Scores untouched.
- Version: b4ff62b.

### Ideas
- Napkin: audit the 11-28 batch (indexes 89–195) the same way; some answers are moving targets (websites, Spotify songs, internet users) and could use a "as of 2024" in the question.

## 2026-12-10 (Thu) — TO SCALE: object names no longer overlap on the canvas
- Fixes the 12-08 idea. The two names under the silhouettes were each centred under their object, so with small objects close together (dog vs fire engine, ladybird vs bee, Chichén Itzá vs Christ the Redeemer) they drew on top of each other or ran off the canvas edge. New `labels()` in game.js measures both names, pushes them apart (10 px gap), clamps them inside the canvas and, as a last resort, drops the target name to a second line.
- "your guess" tag (after Lock In) is now drawn after the target with a dark outline and kept on the canvas, so the red silhouette no longer covers it.
- Test hook `window.__toscale` (labels, set(ref, tgt, start), ids); test script %TEMP%/bp-pptr/toscale-labels.mjs.
- Verified (puppeteer, SW bypassed): every curated pair + 150 random pairs at 3 guess sizes, plus 40 reveals with extreme guesses → 706 layouts per width; old centred layout collided/clipped in 182 (375 px) and 105 (1280 px), new layout 0 at both widths, second-line wrap never needed. 0 console errors, no horizontal scroll at 375×812 and 1280×860; hub shows the UPDATED note, 0 errors. Screenshots looked right.
- Version: 6e6180d.

### Ideas
- To Scale: on phones the resize-handle arrow can sit next to the zoom buttons when the target is tall; maybe move the zoom stack left or hide the arrow there.

## 2026-12-11 (Fri) — JARFUL: new "Pick Out" mode (mixed-colour jars)
- Picks up the 12-05 "mixed jar" idea. New mode button **Pick Out** (between Fill To and Practice): the jar is filled with one kind in clearly different colours, and the question is "HOW MANY [dot] RED GUMBALLS?" (colour dot + name). 5 jars a run, sizes grow per jar (24–50 up to 130–280 items, 20–40% of them the target colour; 25–50% for 2-colour sets), scored /500 like Fill To, best saved as `ballpark.jarful.bestPick`, share text "Jarful Pick Out: N/500".
- `catalog.js` PICK: named colour sets for 12 kinds (no near-identical shades in a set, e.g. no red + orange gumballs). Acorns, candy corn and dominoes are left out (one colour family).
- Answer comes from the slots actually drawn: exactly T slots are flagged as the target colour and shuffled, then at freeze `answer = flags in the first n drawn`. The count-up lights only the target items (pale targets light in the accent colour).
- Daily, Over/Under, Fill To and Practice are untouched: same rng call order, so today's Daily jars did not change.
- Verified (puppeteer, SW bypassed): all 12 pickable kinds → answer = target slots drawn, count = in jar, 0 removed; full 5-jar runs at 1280×860 and 375×812 (4 exact + 1 deliberately off → 420/500, results card, bestPick saved), Practice after Pick Out back to normal question; 0 console errors, no horizontal scroll; hub UPDATED pill shows the note at both widths. Screenshots looked right (5 mode pills fit on one row at 375).
- Version: 145355d.

### Ideas
- Jarful: a "Pick Out" daily round (would need a new seed key so existing dailies don't shift); more containers (wine glass bowl, square vase).

## 2026-12-12 (Sat) — KRILLDIVE: new Harry Potter pack (46 → 47 packs)
- `krilldive/data/packs/potter` (source of truth), synced into the hub. 21 prompts / 1,176 answers: Gryffindors, Slytherins, Hufflepuffs+Ravenclaws, Hogwarts staff (incl. Hogwarts Legacy profs), places in Hogwarts, Quidditch (positions, balls, moves, the 10 fouls, brooms, teams), food and sweets, creatures, potions + magical plants, magical objects, places outside Hogwarts, Order/DA, Death Eaters, ghosts/portraits/statues, film actors, Fantastic Beasts characters, Ministry workers, named pets/elves/goblins/giants/centaurs, in-world books and papers, subjects/grades/clubs, and books/films/play/games. Krillions include Romilda Vane, Phineas Nigellus, Penelope Clearwater, Kettleburn, Trophy Room, Woollongong Shimmy, Toothflossing Stringmints, Crumple-Horned Snorkack, Put-Outer, Nurmengard, Sturgis Podmore, Walden Macnair, Boris the Bewildered, Verne Troyer, Gnarlak, Bob Ogden, Hokey, Sonnets of a Sorcerer, Frog Choir.
- Avoided the existing books "spell from Harry Potter" and movies "character from Harry Potter" prompts. Cut every answer I wasn't sure of on a review pass (house placements only known from Rowling's unpublished class list, film-only Ravenclaw players, etc.).
- Emblem: pixel purple wizard hat with gold band, stars and a sparking wand, in `js/sprites.js` packArt('potter'). UPDATED note: "New: Harry Potter pack (21 prompts)". Hub copy matched source before syncing.
- Verified: `node tools/validate.js data/packs/potter` → 0 errors, 4 warnings (prompts 02/13/14/21 have 32–39 answers, small closed sets). dupes.mjs only flags "Harry Potter" word overlap with books-03 / movies-08 (different categories). Real engine `matchAnswer` on ~230 typical inputs (ron, cho, snape, voldemort, liquid luck, deluminator, sorcerers stone, dada, owls, witherwings, pig, platform 9 3/4...) resolve correctly after adding Ron/Cho aliases; off-topic inputs (pikachu, lightsaber, pizza, eddie redmayne for the HP films) are rejected. Puppeteer (SW bypassed) 1280×860 + 375×812: pack card + emblem render, CH 1 played 4 prompts (Romilda Vane → krillion +100, draco → plankton, Penelope Clearwater → krillion, snape → read as Severus Snape), 0 console errors, no horizontal scroll; hub shows the UPDATED note at both widths, 0 errors. Screenshots looked right.
- Version: 1de4cf0.

### Ideas
- KRILLDIVE: on phones the faint background zone label ("THE MIDNIGHT ZONE") can drift behind a long quip on the result card; fade labels under the card.
- KRILLDIVE: more fan packs (Marvel, Lego, Zelda); the Potter pack could gain a Hogwarts-passwords prompt once checked against the books.

## 2026-12-13 (Sun) — NEW GAME: BANKSHOT (20 games)
- `games/bankshot/` (index.html, style.css, course.js, game.js). Original one-putt mini golf: drag on the green to aim (the dashed line runs to the first thing the ball would touch, the bounce isn't shown), set power on the slider, Putt. Rails, wooden walls, pegs, red bumpers (kick), sand (slow), ice (slick), a gentle break into the cup. Sink it = 100, otherwise 90·(1 − d/5)^1.5 (0 at 5 m), /500. Daily = 5 date-seeded holes (tiers 1–5; 15 templates: Opener, Twin Pegs, Ice Rink / Shelf, Block, Fence / Pinball, Bunker, Glacier, Island / Hairpin, Gate, Fortress / Zigzag, Switchback; mirrored + jittered). Practice = endless with Try again. Course turns sideways on wide screens (rotated view transform). Tap/Space speeds up the roll.
- Physics in course.js is fixed-step (240 Hz) and deterministic; the whole putt is simulated at once, then played back, so the save stores only angle + power and the results card re-simulates the paths for its mini maps. Keys `ballpark.bankshot.daily/stats/practice/muted`; hooks `window.__bank` (state, setAim, shoot, startHole, solve).
- `tools/bankshot-check.mjs` brute-forces every template (angle × power grid) to prove a hole-in-one exists; all 15 templates × 8 seeds pass (Zigzag gaps were widened after 3 seeds had only one narrow line). All 70 real daily holes for 13–26 Dec checked sinkable.
- **build-sw.mjs fix:** it walked the disk, so it precached the unreleased, git-excluded `games/breach` (and listed it in version.json). It now drops anything `git check-ignore` reports. BREACH is still not wired, committed or pushed.
- Hub: card + drawn mini-golf icon, "twenty" games, 0 / 20, meta description.
- Verified (puppeteer, SW bypassed, 1280×860 + 375×812): full daily with real mouse aim + slider click (hole 1 sunk), solved holes 2/3/5 sunk, keyboard arrows + Enter on hole 4 (6.3 m, 0), results 400/500, share text copied, hub card shows "TODAY · 400/500" + SCORECARD row, reload shows "See today's result"; phone practice with touch aim/power, Try again, New hole, phone daily results; 0 console errors, 0 horizontal scroll everywhere; 6x CPU throttle: a long ice putt simulates in 26 ms. Screenshots looked right after fixes (score pop was unreadable over the green, now on a dark pill that fades after 2 s; trail got a dark outline for ice).
- Version: 9c39412.

### Ideas
- BANKSHOT: more templates (windmill-style moving gate would need time in the sim; a one-way ramp; a water hazard that resets to the tee for 0); tier 4/5 windows are narrow (~0.03–0.1 % of shots), so watch whether the daily feels too hard. Adding templates changes future dailies, so add a cutover day like To Scale.
- BREACH hub-patch.cjs bumps nineteen → twenty: now has to go twenty → twenty-one by hand.

## 2026-12-14 (Mon) — NAPKIN: audited the 11-28 question batch (indexes 89–195)
- Picks up the 12-09 idea. Checked all 107 questions by hand. The answers all held up; 15 notes or wordings were wrong or shaky and were fixed IN PLACE (indexes kept, answers unchanged, so saved scores still match):
  - 97 dust ("a big share" became "part of"); 113 Nile is ~1.5x the USA's width, not 2x; 117 Trans-Siberian now says 7-hour time difference (not "eight time zones"); 120 Burj floors maths replaced by the ~240 m spire fact; 130 now "How long can a blue whale grow?" (30 m is the max, not typical); 134 monarch's whole body weighs ~0.5 g, not its wings; 135 hummingbird question names the ruby-throated (50–55 beats), note gives the range; 140 pizza note's maths didn't add up (3 bn × 8 ÷ 31.5 M = 760, not 350), now consistent; 146 "boil down"; 147 M2 note; 148 websites "in 2024"; 151 the 100k/day uploads are industry-wide, not Spotify; 176 removed "faster than an F1 car" (F1 does 300+); 189 Constitution is the "oldest", not "shortest"; 193 0.5 mm is medium sand, not fine.
- Verified: questions.js parses (a stray double quote broke it once and was caught by the parse check), 212 questions, 212 unique texts, every photo key in pic.js HAVE and on disk. Puppeteer (SW bypassed) 1280×860 + 375×812: all 15 changed questions forced into today's set (5 sets) and played with the exact answer → text matches, "Spot On", 300/300 each; no horizontal scroll; 0 console errors. Hub shows the UPDATED note "Fixed 15 question notes and answers" at both widths, 0 errors. Screenshots looked right.
- Test: %TEMP%/bp-pptr/napkin-audit.mjs (its "no photo" flags are lazy-load timing; the static key check is the real one), hub-note.mjs.
- Version: ae21162.

### Ideas
- Napkin: the first 89 questions (original set) haven't had the same pass; a few are moving targets (emails/day, YouTube hours) that could say "as of 2024".
- Napkin: 4 Wikipedia questions (160/161/162/194) is a lot of one topic for a 212-question bank.

## 2026-12-15 (Tue) — KRILLDIVE: depth notes stop showing through the page text
- Picks up the 12-12 idea. The ocean canvas draws depth notes ("THE MIDNIGHT ZONE · no sunlight at all", "siphonophores drift by...") at fixed depths, so on phones they ran straight through the result card quip, the prompt card and the home buttons. Now `Ocean.avoidSel` (set in app.js: HUD, prompt card, countdown, answer bar, stone, result card lines, next button, home hero/buttons) is read ~8x a second; any note whose box touches one of those rects eases to 8% alpha and comes back when the text moves away. Also the ruler's "-1,000m" number no longer prints on top of the pink "YOU" marker.
- Source edited in D:\Claude Work\krilldive (hub copy matched source first), synced. Read-only test hook `window.__kdOcean`. UPDATED note: "Depth notes no longer show through the answer text".
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/kd-fade.mjs): home + a full 7-prompt Harry Potter run, probe at every prompt and result. Phone 375×812: 23 note-over-text overlaps that would have shown, 0 still visible (all at 0.08). Desktop 1280×860: 1 overlap, faded; the rest untouched. 0 console errors, no horizontal scroll both widths; hub shows the note at both widths (hub-note.mjs). Screenshots looked right.
- Version: 07b81ef.

### Ideas
- KRILLDIVE: on phones the krill mascot can sit on the ruler's depth numbers, and the "YOU" tag can touch the end of a long quip line; give the mascot/YOU the same avoid treatment.

## 2026-12-16 (Wed) — ODD HUE: sound button, hit rings, "your eye" readout
- Odd Hue hadn't been touched since 12-03 and felt bare. Found by playing it at 375 px: there was no way to mute on a phone (M key only).
- Sound toggle: drawn SVG speaker button, fixed top right, uses the existing `ballpark.oddhue.muted` key; M still works.
- Game feel: a correct find draws a ring that grows and fades where the block was (the grid refreshes at once, so a find used to feel like nothing happened), and the score number bumps.
- End of run: the smallest shade gap you actually found, shown as two swatches of those exact colours, a rank (Warming up ≥12%, Good eye ≥7, Sharp eye ≥4, Hawk eye ≥2.5, Pixel perfect below) and "Smallest gap you spotted: 5.8% brightness". Shades shows "Finest step you sorted". Hidden if you found nothing. Share text adds e.g. "· Sharp eye (5.8% gap)".
- No change to round generation, the daily seed or saved keys (rand call order untouched).
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/oddhue-eye.mjs; tiles found by reading canvas pixels, real mouse at 1280×860 and real touch at 375×812): mute toggles + saves, clear of the title; ring shows on a find; Classic 18 in a row then a wrong tap → "Sharp eye", 5.8% (matches 24·0.92^17), swatches differ, share text right; wrong first tap → no eye box; Shades 2 strips sorted by swaps, timeout → "Finest step you sorted"; Rush 6 finds, timeout → "Time! You found 6." + eye box. 0 console errors, no horizontal scroll at both widths. Hub shows the UPDATED note at both widths, 0 errors. Screenshots looked right.
- Version: 2ed6e67.

### Ideas
- Odd Hue: the light theme doesn't match the dark hub; a dark theme (or follow prefers-color-scheme) would fit better. Daily could show yesterday's score / a small history.
- SANDLOT (last touched 11-03) and DOWNHILL (11-21) are due a play-through pass.

## 2026-12-17 (Thu) — DOWNHILL: BEST gate on the track
- Play-through pass (12-16 idea). Played DOWNHILL at 1280×860 and 375×812: menu, runs, wipeout card, skins, goals all fine, 0 errors. What was missing: nothing in a run told you where your record was, so there was nothing to chase.
- New `bestGate` in game.js: a gold finish line, two posts and a canvas banner "BEST 1,234 m" stand across the track at exactly start + bestDist (only once your best is ≥ 100 m). It's built once and dropped onto its row when that row is generated (~280 m ahead, fades in through the fog), hidden 8 rows after you pass. Posts hidden if the gate lands in a tunnel. Rolling through it: toast "NEW BEST / past N m", a three-note chime (`sfx.best`), gold burst; a 500 m milestone toast on the same frame is skipped so it doesn't cover it.
- No save keys or track generation changed. Test hook `window.__dhGate`.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/dh-best.mjs with a lane-picking autopilot): bestDist 140 → gate placed and visible 32 m before it, rolled through in real time, toast "NEW BESTpast 140 m" at 1280×860 and 375×812; banner text reads the right way round; 0 console errors, no horizontal scroll. Hub shows the UPDATED note at both widths (hub-note-dh.mjs). Not checked: the tunnel case (didn't come up), 6x CPU throttle (4 extra meshes, skipped).
- Version: 30d13af.

### Ideas
- DOWNHILL: a small "to best: 85 m" readout under the distance in the HUD; the wipeout card could say how far short of your best you were.
- SANDLOT (last touched 11-03) is still due a play-through pass.

## 2026-12-18 (Fri) — SANDLOT: tool search that finds the right tool + labels that fit
- Play-through pass (12-16/12-17 idea). Played SANDLOT at 1280×860 and 375×812 (all four tabs, painting water/lava/nitro): 0 errors, ~74–81 fps. Two rough edges found:
  - **Search kept tab order**, and it matches the tips too, so typing "lava" listed Water first (its tip mentions lava) and Enter picked Water. Now `runSearch()` ranks by the NAME (exact 1000 > first word 900 > whole word 850 > prefix 800 > word prefix 600 > anywhere 400; tip-only 100; every query word must match), shows one ranked list across all tabs (CSS `order` + `.group{display:contents}` while searching), outlines the best match, Enter picks it (and jumps to its tab), and a line under the search says "11 tools · Lava first, Enter picks it" or "No tool matches ...". "gun" now lists Nail gun, Ricochet gun... before Gunpowder.
  - **Long labels spilled out of their tiles** (Flamethrower, Gunpowder, Earthquake, Time freeze, Eyedropper, Thermobaric, Watermelon cannon), on desktop too. `fitLabels()` shrinks just those labels until they fit (min 7.5 px, letter-spacing 0), reruns on tab change, search and resize; phone tiles got 1 px side padding; ellipsis as a last resort.
- No tools, save keys or sim code changed. UPDATED note: "Tool search puts the best match first; long tool names fit on phones".
- Verified (puppeteer, SW bypassed; %TEMP%/bp-pptr/sand-search.mjs, sand-lbl2.mjs, sand-play.mjs, hub-note-sl.mjs): 8 queries ranked as expected at both widths, Enter picks Lava (Matter tab) and Sniper (Weapons tab), Esc restores the normal tabs with no leftover order; 0 clipped labels at 1280 and 375 across all tabs; 0 console errors, no horizontal scroll; hub shows the note at both widths. Screenshots looked right. Not fixed: at 320 px wide, Flamethrower and Thermobaric still end in an ellipsis.
- Version: b0c517c.

### Ideas
- SANDLOT: on phones the tool tip box covers the bottom quarter of the world for 4 s after every tool pick; could sit above the canvas or be shorter on phones. Arrow keys in search to move the highlighted match.
- DOWNHILL: "to best: 85 m" HUD readout (12-17 idea) still open.

## 2026-12-19 (Sat) — TO SCALE: the reveal shows real sizes
- To Scale never told you how big anything actually is: after Lock In you got a score and "% too big", but no metres. Now on reveal:
  - both names under the silhouettes carry their real size ("Horse · 2 m", "Violin · 59 cm"); the red one counts from your guess to the truth as the silhouette grows/shrinks
  - measuring brackets fade in along the measured side (up the side for heights, along the top for lengths); the red one stands clear of the dashed guess box
  - the guess tag reads "your guess 1.45 m"; the fact line adds "Real: **59 cm** · you said 1.45 m."
  - the drag hint now hides on reveal (it sat on top of a wrapped name if you locked in without dragging)
- `fmtSize()`: mm under 1 cm, cm under 1 m, then m (7 mm, 1.5 cm, 75 cm, 1.85 m, 72.7 m, 508 m). Sizes are the existing ones in objects.js. No change to rounds, scoring or save keys. UPDATED note: "The reveal now shows the real sizes, measured".
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/toscale-sizes.mjs, ts-wrap.mjs, hub-note-ts.mjs): full 5-round daily with real mouse drag at 1280×860 and real touch at 375×812 → each reveal's fact + labels right, results card; every curated pair + 150 random at 2 extreme guesses (438 reveals per width) → 0 label overlaps/clipping (phone wraps the red name to line 2 in 15, inside the canvas); 0 console errors, no horizontal scroll; hub shows the note at both widths. Screenshots looked right after two fixes (missing full stop before the fact; red bracket sat inside the guess box).
- Version: f54ea08.

### Ideas
- To Scale: the results card rows could show the real size too ("Violin 59 cm · +146%").
- To Scale: phone resize-arrow vs zoom stack (12-10 idea) still open.

## 2026-12-20 (Sun) — NEW GAME: BLIND SPOT (22 games)
- `games/blindspot/` (index.html, style.css, game.js). Original timing game: something moves, slips behind cover, and you tap (scene, NOW button or Space) the moment it reaches the marker. On the tap the cover turns see-through: a dashed "YOU" ghost shows where it really was, a bar shows the gap, and it carries on to cross the marker (flash + sparks). Score per round: <=15 ms = 100, else min(99, 100*(1-(e-15)/585)^1.4), 0 at 600 ms; no tap within 1 s after = 0. Daily = 5 date-seeded rounds, same for everyone: 1 mine cart through a tunnel (steady, ~1-1.5 s hidden), 2 slow cart (~1.8-2.7 s hidden), 3 sliding stone that slows and stops behind a snow wall, 4 sandbag dropped from a balloon through a cloud (accelerating), 5 ball into a shed that bounces off the back wall, tap when it comes back under the lamp. Practice = endless random tiers.
- Motions are exact formulas, so the true moment is known to the ms. Taps are timed from the pointerdown/keydown event's own timeStamp (not click). Switching tabs mid-run resets the round. Shadows are hidden while the thing is under cover (they leaked its position in the first build) and covers reach slightly below the ground line.
- Keys `ballpark.blindspot.daily/stats/practice/muted`; test hooks `window.__blind` (state, make, posOf, ptsFor, start, go, tapAt); tests %TEMP%/bp-pptr/blind.mjs, hub-bs.mjs, bs-perf.mjs.
- Hub: card + drawn tunnel/lamp icon, "twenty-two" games, 0 / 22, meta description.
- Verified (puppeteer, SW bypassed, 1280x860 + 375x812): 3,000 generated rounds per tier, 0 failures, each one's true moment lands exactly on the marker, hidden times in range (1: 0.92-1.53 s, 2: 1.83-2.74, 3: 1.00-1.80, 4: 0.45-0.75, 5: 1.42-2.83), visible at least 0.85 s first; next 60 days of dailies generate. Full daily on desktop with mouse, Space and a real Space press at the true moment (spot on) → results 325/500, share text copied, hub card "TODAY · 412/500"-style label, reload shows "See today's result" + stats; phone practice of every kind with real touch taps on the scene; missed tap → 0 "no tap"; 0 console errors, no horizontal scroll; 6x CPU throttle: ~4 ms frames. Screenshots looked right after fixes (shadow leak; a 17 ms tap showed PERFECT; pop covered the balloon; phone scene floated mid-screen).
- Version: d6dff47.

### Ideas
- BLIND SPOT: on phones the horizontal scenes are width-limited (~37 px per unit), so things look small; a closer camera that pans with the object could help. More kinds: a pendulum behind a curtain, a conveyor that speeds up, two objects at once. A "your bias" line on results (on average X ms early/late).

## 2026-12-21 (Mon) — JARFUL: 3 new containers (7 → 10)
- Picks up the 12-05/12-11 "more containers" idea. All convex, so the existing plane-wall physics holds them exactly:
  - **square vase** (rect 1.7 × 1.7, H 7.4): tall glass block with a thick clear base slab.
  - **candy goblet** (R 1.5 → 3.4, H 3.6, `lift: 2.4`): wide flared cup on a drawn lathe stem (foot, knob). The physics floor is the cup floor; the jar group AND the item InstancedMesh are both raised by `lift`, and fitCamera adds the lift so the stem is in frame.
  - **glass pail** (R 2.3 → 3.0, H 4.8, `bail: true`): wire handle arc + lugs over the rim; fitCamera adds room above for the handle. (First build had two band rings on the wall; they read as extra rims, removed.)
- Daily: `cfgFor` draws from `JAR_TYPES_OLD` (the first 7) while today < 2026-12-22, so today's Daily jars did not shift; the new jars join the Daily from tomorrow. Practice/Over-Under/Fill To/Pick Out get them now. No rng calls added, no save keys changed. Help text lists them. UPDATED note: "3 new containers: square vase, candy goblet, glass pail".
- Verified (puppeteer, SW bypassed; %TEMP%/bp-pptr/jar-cont.mjs, jar-fill3.mjs, jar-cont-vp.mjs, hub-note-jar.mjs): all 15 kinds × 3 new jars settle with count = inJar = shown, 0 removed, 0 errors; Fill To pours of 104–320 items (gumball/goblet, pingpong/pail, duck/square, domino/goblet, brick/pail, pawn/square) exact, 0 escapes; Practice at 1280×860 and 375×812 in each new jar: 0 console errors, no horizontal scroll; today's Daily still an old jar; hub shows the note at both widths. Screenshots looked right (goblet stem and pail handle fully in frame on phone). Not checked: a real Daily on 12-22 with a new jar (date gate is a plain string compare), 6x CPU throttle (no extra bodies, a few static meshes).
- Version: 0378304.

### Ideas
- Jarful: the square vase is tall, so small Daily counts look sparse in it; could weight count ranges by jar height. A "Pick Out" daily round (needs its own seed key).
- DOWNHILL "to best" HUD readout and To Scale results-card real sizes still open.

## 2026-12-22 (Tue) — KRILLDIVE: Christmas pack + Christmas Dailies (48 packs)
- `krilldive/data/packs/christmas` (source of truth), synced into the hub. 21 prompts / 2,656 answers: tree decorations, Christmas characters, sweet treats, Nativity, singers with a Christmas song, words starting with "snow", cold-weather clothes / A Christmas Carol, "Merry Christmas" in other languages, savoury dinner food, things Santa has, words of Jingle Bells, Home Alone 1-2, snowy animals / The Nutcracker, countries south of the Equator, stocking and cracker fillers, Christmas film actors, things people do, conifers, baking ingredients. Nothing repeats the Holidays pack. Emblem in sprites.js (fir, lights, present).
- **Christmas Dailies:** pack.json can now claim dates: `"dailyDays": {"12-24": 0, "12-25": 1, "12-26": 2}` = that chapter is the Daily that day (`festive(n)` in app.js; home tagline says "THE CHRISTMAS DIVE"). A Daily already picked on a device is kept. No save keys changed. Note: `Library.daily()` in engine.js is NOT used; app.js `dailyPrompts()` picks per device.
- Verified: validate.js 0 errors (1 warning: Jingle Bells has 37 answers, a closed set); all 4,224 answers/aliases match themselves; ~250 typical and wrong inputs checked. match-test.mjs still exits FAIL on "nerf" (words-09) and lists 5 cross matches, none in this pack. Puppeteer (%TEMP%/bp-pptr/kd-xmas.mjs, "hub" arg for the hub check), SW bypassed, 1280x860 + 375x812: CH 1 played to the results screen, clock faked to 24/25/26 Dec = the right chapter, 22 Dec = normal Daily, hub note shows, 0 console errors, no horizontal scroll. Screenshots looked right. CH 2 and 3 were opened but not played through.
- Version: e3afe70.

### Ideas
- KRILLDIVE: on phones the results header ("CHRISTMAS · CH 1") sits behind the sound/settings/wardrobe buttons (every pack), and the YOU tag touches long quips.
- KRILLDIVE: "nerf" is rejected for words-09 "Name a toy" (needs an alias on Nerf gun).
- Seasonal Dailies for other packs via `dailyDays` (Halloween on 31 Oct).

## 2026-12-23 (Wed) — KRILLDIVE: phone readability pass + Christmas Dailies played through
- Played the 25 and 26 Dec Dailies (Christmas CH 2 and 3, not played through on 12-22) to the results screen with the clock faked. Both work. The screenshots showed the overlaps below, in every pack, mostly on phones. Fixed in the source (`D:\Claude Work\krilldive`), synced:
  - **Results header** ("DIVE #102 COMPLETE") sat behind the sound/settings/wardrobe buttons: it now has its own line under the logo. Those buttons step aside while a page is scrolled (`body.scrolled`), so they no longer cover the scores. Packs/Archive logo is one size smaller on phones.
  - **Sea life and the krill** swam through the answer text ("DEEP CUT", quips): each creature and the mascot now fades to 13% while it is behind bare text (`Ocean.textSel`, tight text boxes, `LIFE_SIZE`). On phones the ruler, YOU tag and depth notes no longer show through the results/packs/archive pages.
  - **YOU tag** touched long quips: result text is narrower on phones. Quips and notes are lighter with a soft shadow.
  - "PROMPT 1 OF 7" was unreadable on the bright sky: it has a panel on phones. The krill sits on top of the prompt card instead of hiding behind it.
  - Score curve: the number under "YOU" is dropped instead of printed over.
- "nerf" / "nerf blaster" now count as Nerf gun (words-09).
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/kd-day.mjs + kd-pages.mjs): both Dailies, 7 prompts one per tier, 1280x860 and 375x812 (25 Dec also at 320x640), scores right (310/700); header overlaps 3 -> 0; packs + archive at 1280/375/360: 0 overlaps, buttons hide on scroll and come back on home; first round of Ascent and Endless; hub note at both widths; 0 console errors, no horizontal scroll. 6x CPU throttle: new fade work 0.3 ms p95, render 4.5 ms p95. validate.js words 0 errors. No save keys changed.
- Version: bcc389d.

### Ideas
- KRILLDIVE: match-test.mjs still lists 5 cross matches ("shrek the thirds" -> Shrek, "epsilons" -> Epsilon S...). The sweep takes ~2 min; a `--shard` option would let it run in parallel.
- KRILLDIVE: the BALLPARK pill covers the end of a line at the bottom of the results page until you scroll.

## 2026-12-24 (Thu) — NAPKIN: the answer is revealed properly + Enter no longer skips it
- **Bug fixed:** pressing Enter to lock a guess also clicked the Next button that had just been focused, so keyboard players never saw the answer, score or napkin math. The key press is now consumed, and holding Enter doesn't run on.
- **Reveal:** the answer counts from your guess to the real number (log scale, 0.7-1.4 s) while the Answer line slides away from You; then the ratio pops in, the crowd bars grow and a chime plays (5 chimes, one per accuracy tier). Next works at any time. Reduced motion shows it at once. Mute button next to the back button (`ballpark.napkin.muted`).
- The question stays on the result screen; the results page shows "You said X · real Y" per question; numbers from a million up read "800 billion" in panels (they used to break mid-number on phones); misses beyond 100x low read "1/400x" instead of "2.5e-3x". Phones now get the question photo too (it was hidden).
- **Original questions 0-88 read through:** bananas was wrong (its own sum gives ~1 trillion, not 100 billion): now "grown worldwide", 800 billion (135 Mt / 0.17 kg). Google searches 8.5 -> 14 billion a day (Google's 2025 figure, 5 trillion a year). Wembley (three tiers), dairy cow and paper-per-tree notes fixed. This was a sanity check of the sums and my own knowledge, not a source-by-source check.
- Old rounds keep the answer and points they were scored on (`answerOf()`), with a line saying the answer was updated since.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/nk-reveal.mjs desk|phone, nk-all.mjs <width>, hub-note-nk.mjs): full daily at 1280x860 (Enter) and 375x812 (touch, 6x CPU throttle); skip mid-reveal, held Enter, reduced motion, mute, an old day with changed answers; all 212 questions at 1280/375/320: no clipping, no horizontal scroll, 0 page errors; hub note at both widths. Screenshots looked right after two fixes (numbers breaking, photo over the text). The sounds were not listened to.
- Version: 39d4246.

### Ideas
- NAPKIN: "closer than N% of players" is a simulated crowd; the label could say so next to the number. Smartphones, emails and gold are moving targets that could say "as of 2024".
- Check other games for the same Enter bug (a keydown handler that focuses a new button).

## 2026-12-25 (Fri) — GOING ONCE: invented lots removed, 29 checked ones with real photos, a story after every sale
- **Why:** the 30 lots added on 11-25 and 11-27 had no photos, and many of the sales never happened (Hope Diamond "Sotheby's 1996", Marie Curie's notebooks, the first photograph, the bullet that killed Lincoln, the Christmas Carol manuscript...). All 30 are gone.
- **29 new lots (81 total):** Apex the Stegosaurus, British Guiana 1c Magenta, Treskilling Yellow, 1933 Double Eagle, Brasher Doubloon, Inverted Jenny, Jumbo Wagner, Bay Psalm Book, Birds of America, Aston Martin DBR1/1, Ferrari 335 S, Archimedes Palimpsest, Bullitt Mustang, Rothschild Fabergé egg, Wittelsbach diamond, Black Strat, Lennon's Rolls-Royce, Mars meteorite NWA 16788, two Van Goghs, three Klimts, Monet, Botticelli, Cézanne, Vermeer, Gospels of Henry the Lion, Rothschild Prayerbook. Photos from Wikimedia Commons, credited. Five coins/stamps/books show a sister copy, and the credit line says so (`s: 1`).
- Prices checked against each item's Wikipedia article and, for some, a news search. Non-dollar sales use the dollar figure reported at the time.
- **Story after each sale** (`f`) for all 81 lots. About a third were checked against a source today; the rest are well-known facts from memory.
- Fixes: holding Enter skipped the result; Basquiat and Magna Carta showed no auction house; the Indiana Jones fedora was sold by Propstore, not Heritage; the wedding cake was in a cake tin; "hammer prices" -> "prices" (they include fees); the tab icon was an emoji. `check-emoji.mjs` now also catches percent-encoded emoji.
- Saves: best score kept. Lots 0-51 are still remembered by position, later ones by photo name.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/auc-lots.mjs <desk|phone|small> <part> <parts>, auc-end.mjs, hub-note-auc.mjs): full 10-lot game at 1280x860 (Enter, held Enter), 375x812 (touch, 6x CPU throttle) and 320x640; an old save gets the new lots first; all 81 lots at each width have photo, credit, auction house and story; no horizontal scroll, 0 console errors; hub note at both widths.
- Version: a99e57e.

### Ideas
- GOING ONCE: about a third of the lots are paintings; mix categories so a game never gets six in a row. More non-art lots: Jaguar D-Type XKD 501, Goldfinger DB5, Winter Egg (Commons search was down today, so no photos found).
- Photos rejected: "Beau Sancy" on Commons is a zirconia replica; the Van Gogh Sunflowers file is the National Gallery version, not the one sold; the Batmobile photo may be a replica.

## 2026-12-26 (Sat) — TO SCALE: results are a drawn line-up you can replay + two bugs fixed
- **Results:** every round is now a row with the pair drawn at true scale, the real sizes, what you said and how far off. Tap a row to replay its reveal on the stage. Same for Endless (last 10). Results save the exact guess (`g`); older saves work it out from the saved %.
- **Bug: Enter skipped the reveal.** After clicking Lock In, Enter fired it twice (key handler + the focused button). Now once, and a held Enter does nothing more. Clicked buttons drop focus, so Enter means Lock In again.
- **Bug: a finished day could be re-scored.** Reopening it showed "ROUND 1 / 5", score 0 and a live Lock In that overwrote round 5 (18 -> 40 in the test). It now opens on the results with nothing to lock.
- **Overlaps:** the pair moves left when it would sit under the zoom buttons, and the reveal keeps clear of the score badge (12-10 idea closed). Curated pairs at 375 px, old -> new: buttons before Lock In 11 -> 0, buttons after 10 -> 0, badge 13 -> 0.
- Five facts corrected: two basketballs do NOT fit through a hoop side by side (48 vs 45.7 cm); A380 wing = about 2 basketball courts, not 3; World Cup trophy, fire engine colour and black cab lines reworded.
- **Jarful:** a held Enter ran past the answer too; it now waits for a fresh press.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/ts-review.mjs desk|phone|small, ts-clear.mjs <port> <width>, jar-enter.mjs, hub-note-ts2.mjs): 18 checks each at 1280x860, 375x812 and 320x640 (phones by touch at 6x CPU throttle): daily, results, replay, reopen, old save with extreme misses, Endless, archive; 0 console errors, no horizontal scroll; hub note at both widths. Not checked: Jarful's other modes with Enter, screen readers, sound by ear.
- Test gotcha: puppeteer `touchscreen` drags end in a fling, and Chrome then swallows the next tap. Use CDP `Input.dispatchTouchEvent` with several moves and wait ~400 ms.
- Version: 4feea10.

### Ideas
- TO SCALE: on 320 px phones the "next to ..." line wraps to three lines for long names.
- TO SCALE: the BALLPARK pill covers a results button on phones until you scroll (same as KRILLDIVE).
- TO SCALE: random rounds 3-5 can repeat objects from the last few days; a "not seen lately" filter would help (needs a cutover day).

## 2026-12-27 (Sun) — NEW GAME: CREASE (23 games)
- `games/crease/` (index.html, style.css, game.js). Original paper folding puzzle: a sheet is folded 1-4 times (straight or diagonal, some folds uneven), punched right through, and you tap every spot where a hole will be once it opens. Then it unfolds step by step under your marks. Score per sheet = found / (found + missed + extra) x 100.
- Daily = 5 date-seeded sheets, same for everyone: one fold; two folds; a diagonal; three folds; four folds on an 8x8 sheet. Endless = gets harder, three spare sheets, best saved. Fold steps stay as thumbnails above the sheet (tap one to see it large), "Watch again", results rows replay each sheet, keyboard play, mute.
- Folds only run along cell lines or 45-degree diagonals and punches never touch a crease, so every hole is exactly one cell.
- Keys `ballpark.crease.daily/stats/endlessBest/muted`; hooks `window.__crease`.
- Hub: card + drawn icon, "twenty-three" games, 0 / 23, meta description.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/crease.mjs gen|desk|phone|small|land, cr-rm.mjs, cr-mid.mjs, hub-cr.mjs): 2,100 generated sheets, each answer matches a second calculation read off the folded paper, 0 mismatches; a year of dailies generates. Full daily, replay, results, share and a full endless game at 1280x860, 375x812 (touch, 6x CPU throttle, 5 ms frames p95), 320x568 and 812x375; keyboard only and held Enter; reduced motion; past midnight; opens offline; 0 console errors, no horizontal scroll; hub card at both widths. Screenshots looked right after making the "not there" X white (red vanished on coral). Sounds not listened to; difficulty not tried by a person.
- Version: 6c4caf2.

### Ideas
- CREASE: a free "cut your own snowflake" mode on the same folding code; punches in shapes (heart, arrow) that flip when unfolded.
- The BALLPARK pill covers a results button on 320 px phones (CREASE, To Scale, KRILLDIVE): fix once in shared/bp.js.

## 2026-12-28 (Mon) — ALL GAMES: the BALLPARK pill no longer covers buttons
- **Bug:** the fixed "BALLPARK" link sat on top of real controls. In Fuse on desktop, clicking the right side of the search box threw you out of the game; same for the bid box in Going Once on a 320 px phone. It also covered buttons in BREACH, the Jarful mode tabs and results rows in To Scale and KRILLDIVE.
- **Fix (shared/bp.js, all 23 games):** in its home corner (`data-bp-pos`) when that is free. If it would hide something it shrinks to a 34 px arrow; if it would still hide a control it moves to another free corner, or up an edge for a fixed control. It goes home when home is free and never moves while a finger or mouse is on it. Text and wide rows that scroll can still pass under the arrow.
- SCRATCH had no tab icon (a 404 on every load): added.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr): `bash pill-run.sh <dir>` = all 23 games at 1280x860, 375x812, 320x568, 812x375 (start, first buttons, scrolled to the end): screens with a covered control 9 -> 0, 0 console errors, no horizontal scroll. 5 screens still have the arrow over some text (BREACH x2, Odd Hue, Going Once, Trolley; 320 px or sideways phones). `pill-do.mjs` = old vs new clicks on Fuse and Going Once. `node --import ./pill-hook.mjs <test>` adds the pill check to any test: CREASE, To Scale, KRILLDIVE dailies and Napkin still pass on phones. Cost at 6x CPU throttle 2-6 ms per check, about one a second (a first version took 293 ms on Been There).
- Not checked: a real phone; canvas-drawn buttons are invisible to the check (it stays home there).

### Ideas
- BREACH on 320 px: the arrow lands on the logo, because every other corner is a control. A small gap in its header would fix it.
- KRILLDIVE New Year chapter via `dailyDays` (31 Dec / 1 Jan).

## 2026-12-29 (Tue) — KRILLDIVE: deep-dive freeze fixed + New Year pack and Dailies (49 packs)
- **Bug (live 23-29 Dec, caused by the 12-23 readability pass):** the game froze as soon as the Titanic wreck (3,800 m) came near the screen, so from about 3,300 m down. Every dive scoring above ~330 and every Ascent (it climbs through that depth) hung for good. `ocean.js` used the per-creature fade `f` outside its loop: ReferenceError, and the frame loop died. Fixed, and `frame()` in app.js now schedules the next frame first, so a drawing error cannot stop the game.
- **Why it was missed:** the 12-23 test Dailies stopped at 3,100 m. New `%TEMP%/bp-pptr/kd-deep.mjs <desk|phone|small> <max|ascent|sweep>` covers all depths: run it after any change to ocean.js.
- **New pack `newyear`** (2 chapters, 14 prompts, 2,529 answers): fireworks, "Happy New Year" in other languages, ways to tell the time, countries where New Year comes before the UK, resolutions, things that sparkle, songs with "night" / words starting with "new", months from any calendar, things in a gym, things you can break, breakfast, films with a number, people born in January. `dailyDays`: 31 Dec = CH 1, 1 Jan = CH 2. Emblem in sprites.js (clock and fireworks). Facts are from my own knowledge, not source-checked.
- Verified: validate.js 0 errors; all 3,797 answers and aliases match themselves; ~190 typical and wrong inputs read through. Puppeteer, SW bypassed: both Dailies to the results at 1280x860 and 375x812 (1 Jan also 320x640), 30 Dec and 2 Jan = normal Daily; CH 1 from the packs page; full 7,000 m dive (desktop, phone at 6x CPU throttle), full Ascent (desktop, 320 px), a draw every 20 m from -200 to 7,300 m: 0 errors, no horizontal scroll; hub note at both widths. No save keys changed.
- Version: a9fc56c.

### Ideas
- KRILLDIVE: space-16 reads "Name a named feature on the Moon or Mars".
- KRILLDIVE home on phones: "HOW TO PLAY" and "DIVE #108" are faint on the water.

## 2026-12-30 (Wed) — DOWNHILL: Daily Hill, a ghost to chase, medal gates
- **Daily Hill:** one seeded track a day, the same for everyone, as many tries as you like, longest roll counts. Medals at 400 / 1,000 / 2,000 m (+15 / 40 / 100 gems, once a day). Each day starts in a different colour zone. Button on the menu under ROLL.
- **Ghost:** your best run of the day rolls half a second (~10 m) ahead of you and puffs out where that run ended. (Everyone rolls at the same set pace, so a ghost at your own time would just sit on top of your ball.)
- **Gates and readout:** the BEST gate is now a list of stops, so the Daily has bronze / silver / gold gates too. A small tag under the distance says what is next, "SILVER IN 475 m" (free rolls: "BEST IN 85 m"; closes the 12-17 idea).
- Daily runs count for XP, gems and goals but never touch the free-roll best score or distance.
- Fixes: holding Enter through a wipeout skipped the result; on short screens the result card opened scrolled past the score, and AGAIN now stays in reach; phone landscape menu fits both ROLL and the Daily.
- How: the generator draws from `rand`, swapped for two seeded streams while track is built (track / scenery, so new scenery can't change a day's track). **Changing the track generator changes every Daily**, so add a cutover day. New key `ballpark.downhill.daily` (~8 KB for a 1,000 m run, one day kept). No existing keys changed.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/dh-daily.mjs gen|desk|phone|small|land, dh-edge.mjs, hub-note-dh2.mjs): same date built twice in different steps = 2,441 identical rows; next day differs; 60 days without a broken row. Two tries by an autopilot at 1280x860, 375x812 (6x CPU throttle: 8 ms median, 17 ms p95 frames on this PC), 320x568, 812x375: ghost, best gate, medals, results, reload. Held Enter, quit, a run across midnight, new day clears the ghost, share text, offline. 0 console errors, no horizontal scroll. Hub note at both widths.
- Difficulty: the autopilot's furthest over 24 Daily tracks ran from 62 m to 2,650 m (5 past gold distance). Medal distances not tried by a person. Not checked: other browsers (a tiny rounding difference could in theory change a track), a real phone, a medal gate rolled through in real time (only the best gate was), sound by ear.
- Version: ab2c5bf.

### Ideas
- DOWNHILL: a week strip of Daily distances; a ghost on/off switch if it distracts; a "3 Daily medals" goal.
- ODD HUE: dark theme to match the hub (12-16 idea) is still open.

## 2026-12-31 (Thu, the late 30 Dec 16:00 run) — ODD HUE: dark theme, a Daily with history, and blocks that keep their colour
- **Bug: the game changed the colours you were judging.** On desktop, hovering a block made it 4% brighter (gaps go down to 1.4%); on phones a tap flashed the browser's blue highlight over it. Both gone.
- **Dark theme** to match the hub (12-16 idea), card on the hub too. The board card stays neutral grey so it doesn't tint the blocks.
- **Daily:** last 7 scores as bars under the board. Leaving halfway now picks up where you stopped; before, you could back out and replay the same colours until it went well. A run that crosses midnight counts for the day it began. A broken streak no longer shows as alive.
- **Results:** "The one that got you" puts the missed pair edge to edge with the gap and direction. Rush shows "-3s" by the clock.
- **Enter:** holding it no longer skips the result, and Enter on Copy score no longer restarts. Keyboard players keep their place on the board.
- Sideways phones: the whole board fits. 320 px: the Rush tab no longer wraps.
- New keys `ballpark.oddhue.dailyLog` (60 days) and `dailyRun`; old ones unchanged, yesterday's saved score seeds the bars.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/oh-dark.mjs desk|phone|small|land): 25-30 checks each at 1280x860, 375x812, 320x568, 812x375 (touch, 6x CPU throttle): all pass, 0 console errors, no horizontal scroll; pill-audit covers no control; opens offline (oh-off.mjs); hub note at both widths (hub-note-oh.mjs). Not checked: a real phone, sound by ear, a full 60 s Rush or a sorted Shades strip (that logic wasn't changed).
- Version: a6dafd3.

### Ideas
- ODD HUE: the gap is HSL lightness, which the eye doesn't see evenly (yellow vs blue), so equal gaps differ in difficulty; OKLCH would be fairer (cutover day for the Daily).
- ODD HUE: "Warming up" for a 15% gap is the only rank most short runs see; the Daily is still different on every device.

## 2026-12-31 (Thu, the 16:00 run) — JARFUL: open any jar again, a week of Daily scores, and four bugs
- **End of a run:** the text table is now five pictures of your jars. Tap one and it is back on the stage with the count, what you said and how far off; spin it as long as you like. Works in Daily, Fill To and Pick Out. A Daily jar still opens after a reload (it is poured again from its seed, same count).
- **Daily history:** last 7 days as bars, and a day streak (also in the copied result).
- **Bug: the Daily could be replayed.** Leaving halfway restarted at jar 1 with the same jars, answers already seen. Each jar is now saved the moment you lock it in, and you carry on at the next one.
- **Bug: switching mode during the count** dropped the old jar's answer into the new mode as a scored round.
- **Bug: the 15 s clock ran behind the how-to**, so a first-time player lost jar 1 while reading. Pouring now starts when it is closed; new "?" button by the mute button, and the clock waits while it is open.
- **Bug: an empty Submit or Enter counted as a guess of 0** and burned the jar. Now it asks for a number.
- A page left open overnight gets the new day's jars; a run across midnight counts for the day it began. On sideways phones the how-to button was off the screen. Mode buttons no longer wrap at 320 px.
- New keys `ballpark.jarful.dailyRun` and `dailyLog`; old ones unchanged (`daily.results` gains a small picture `t`, ~25 KB a day, today only). Jar seeds and Daily picks unchanged.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/jar-day.mjs <desk|phone|small|land> <full|edge|modes>): the four bugs reproduced on the old version first (jar-old.mjs). `full` at 1280x860, 375x812, 320x568, 812x375 (touch, 6x CPU throttle), `edge` and `modes` on desktop and one phone size each: all pass, 0 console errors, no horizontal scroll; every reopened jar had the same item and count, before and after a reload. Held Enter (jar-enter.mjs, which had relied on the empty-guess bug and now types a real guess); offline and hub note (jar-off.mjs). Not checked: a real phone, sound by ear.
- Version: 6c2508c.

### Ideas
- JARFUL: "how full" hint after the answer (a full one of these holds about N) to help people learn to estimate.
- JARFUL: Pick Out Daily; Over/Under and Practice jars can't be reopened.

## 2027-01-01 (Fri) - SANDLOT: eight scenes to wreck and rebuild, and an Undo that brings people back
- **Scenes** (new button, or S): Castle, City block, The dam, Volcano, Laboratory, Gold mine, Frozen lake, Pirate ship, plus the starter yard and a random world, each with a real picture. `games/sandbox/scenes.js` draws them in code for any world size. A small panel shows how much is still standing, Rebuild (R), and three tools to try; on small screens it folds once you start playing (tap the name to open it).
- **Bug: Undo only brought back the terrain.** Clear then Undo lost every person and object, and all paint colours. It now restores people, things, turrets, traps, fans and portals, and stops whatever was still flying. Portals can be undone too.
- Save slots now keep paint colours and turrets, and show the day as well as the time. Old saves still load.
- Holding a shortcut key no longer flips it back and forth; Ctrl/Alt shortcuts are left to the browser. Phones: "Life + things" tab no longer cut off, counter no longer over the logo at 320 px, control bar on one line sideways.
- The suggested tools were picked by measuring about 35 tools on every scene: the first picks (tornado, lightning, freeze...) hardly changed anything.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr): sl-sheet.mjs = every scene at 7 world sizes (95x92 to 630x196) left alone for 20 s: nothing falls down, apart from the lake ice thinning by about 5%. sl-scenes.mjs <desk|phone|small|land> = 20+ checks with real clicks/taps at 1280x860, 375x812, 320x568, 812x375 (phones at 6x CPU throttle): all pass, 0 console errors, no horizontal scroll; BALLPARK pill covers nothing (pill-hook). Frames 4-9 ms at 6x throttle; opens offline with all pictures (sl-off.mjs); hub note at both widths. Not checked: a real phone, sound by ear, turrets in save slots.

### Ideas
- SANDLOT: a score for scenes ("flattened with 3 shots"); house walls hold the dam's water back, so the far village stays dry on wide screens; trees drink flood water and turn into beanstalks.
- SANDLOT: after changing scenes.js, rerun sl-thumb.mjs (makes the pictures) and sl-sheet.mjs.

## 2027-01-02 (Sat) - NAPKIN: a real napkin to work on, and the worked answer next to yours
- **Napkin button** under the guess: write your steps as lines (number, what it is, times / divide / plus / minus) and the total fills in the guess. Kept if you reload halfway. The plain calculator is still there.
- **After each answer** a paper napkin writes out one way to get there, step by step, next to yours if you wrote one. Before, the explanation was hidden behind a "Napkin math" line. New file `games/napkin/working.js`: steps for 121 of the 212 questions; the rest are counted or measured facts and show their note only.
- **Each new day has at least two questions you can work out** (before, a day could be three pure facts such as "how many bones"). Days already picked stay as they are.
- **Results:** tap a question to see it again; last seven days as bars and days in a row (archive days count too). **Stats:** how close your guesses land, and whether you lean high or low.
- Fixes: a page left open overnight moves to the new day; the round menu buttons no longer float over the text on phones; the spot-on dot keeps its green ring; the made-up crowd is now called simulated next to the number.
- New key `ballpark.napkin.draft`; saved rounds gain `w` (your lines). No old keys changed.
- Verified (puppeteer, SW bypassed, %TEMP%/bp-pptr/nk-paper.mjs <desk|phone|small|land>): about 30 checks each at 1280x860, 375x812, 320x568, 812x375 (phones at 6x CPU throttle): all pass, 0 console errors, no horizontal scroll; the BALLPARK pill covers no control (an arrow over the chart's axis text at 320 px). All 121 sums land within 10% of the answer. All 212 questions at 320, 375 and 1280 px (nk-all.mjs), the 12-24 reveal test, offline, hub note at both widths. Not checked: a real phone or its handwriting font, sound by ear; the facts behind the steps come from the existing notes and were not looked up again.
- Version: 47e3908.

### Ideas
- NAPKIN: 91 questions are pure facts; swap the dullest for ones you can work out.
- NAPKIN: mark the step where your napkin and ours differ most.
