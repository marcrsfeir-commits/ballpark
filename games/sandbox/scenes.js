// SANDLOT scenes: ready-made worlds to play with. Each build(k) draws into an empty world of any size
// (from about 80 x 110 cells on a small phone to 600 x 200 on a desktop), through the small kit made in game.js:
//   k.W, k.H, k.M (materials)        k.P(x, y, mat, tint)        k.R(x0, y0, x1, y1, mat, tint), corners included
//   k.D(x, y, r, mat, tint) disc     k.built(true/false)         cells drawn while true count as "standing"
//   k.man(x, feetY, rgb) person      k.body(kind, x, y)          k.beast(kind, x, y)
// Tints are indexes into the Paint colours: 1 red, 2 orange, 3 yellow, 4 green, 5 teal, 6 blue, 7 violet, 9 white, 10 black, 11 brown.
// Anything meant to stay put is a solid: loose dirt, sand or coal would slide into the rooms.
'use strict';
(() => {
  const cl = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
  const RED = 1, GREEN = 4, BLUE = 6, WHITE = 9, BLACK = 10, BROWN = 11;

  function ground(k, y, top) { // rock with a coloured top layer
    k.R(0, y, k.W - 1, k.H - 1, k.M.STONE);
    k.R(0, y, k.W - 1, y + 1, k.M.STONE, top);
  }
  function tree(k, x, y, s = 1) {
    const h = Math.round(7 * s), r = Math.round(4 * s);
    k.R(x, y - h, x, y - 1, k.M.WOOD);
    k.D(x, y - h - r + 1, r, k.M.PLANT);
    k.R(x, y - h - 1, x, y - h, k.M.WOOD);
  }
  function pine(k, x, y, s = 1) {
    const h = Math.round(13 * s);
    k.R(x, y - 3, x, y - 1, k.M.WOOD);
    for (let n = 0; n < h; n++) { const w = Math.floor((n % 5) * .8 + n * .22); k.R(x - w, y - 3 - h + n, x + w, y - 3 - h + n, k.M.PLANT, n % 5 === 0 || n < 2 ? WHITE : 0); }
  }
  function house(k, x, y, w, roof, snow) { // one room, one person, pitched roof
    const { M } = k, h = 11;
    k.built(true);
    k.R(x, y - h, x + w - 1, y - h, M.WOOD);
    k.R(x, y - h, x, y - 1, M.WOOD); k.R(x + w - 1, y - h, x + w - 1, y - 1, M.WOOD);
    k.R(x, y - 8, x, y - 5, M.GLASS); k.R(x + w - 1, y - 8, x + w - 1, y - 5, M.GLASS);
    for (let n = 0; n <= w / 2; n++) k.R(x - 1 + n, y - h - 1 - n, x + w - n, y - h - 1 - n, M.WOOD, roof);
    k.built(false);
    if (snow) for (let n = 0; n <= w / 2; n++) { k.P(x - 2 + n, y - h - 1 - n, M.ICE, WHITE); k.P(x + w + 1 - n, y - h - 1 - n, M.ICE, WHITE); }
    k.man(x + (w >> 1), y - 1);
  }

  const SCENES = [
    {
      id: 'castle', name: 'Castle', tries: ['meteors', 'w_demo', 'w_orbital'],
      blurb: 'Thick walls, a moat, and a cellar full of gunpowder.',
      build(k) {
        const { W, H, M, P, R } = k, G = H - cl(H * .17, 20, 34);
        ground(k, G, GREEN);
        const cw = cl(W * .5, 62, 190), x0 = cl(W * .6 - cw / 2, 18, W - cw - 3), x1 = x0 + cw - 1;
        const tw = cl(cw * .14, 13, 20), wh = cl(H * .2, 17, 34), th = wh + cl(H * .13, 12, 22);
        // moat and bridge on the left
        const mw = Math.min(x0 - 5, cl(W * .1, 12, 40)), mx = x0 - mw;
        R(mx, G, x0 - 1, G + 11, M.WATER);
        k.built(true);
        R(mx - 2, G, x0, G + 1, M.WOOD);
        // curtain wall: solid, with a walkway on top and arches at the bottom
        R(x0 + tw, G - wh, x1 - tw, G - 1, M.CONCSET);
        R(x0 + tw, G - wh, x1 - tw, G - wh + 1, M.STONE);
        const kw = cl(cw * .3, 22, 46), kx = ((x0 + x1) >> 1) - (kw >> 1), k2 = kx + kw - 1, arches = [];
        for (let x = x0 + tw + 5; x + 9 < x1 - tw - 2; x += 19) { if (x + 9 > kx - 1 && x < k2 + 2) continue; arches.push(x + 4); k.hole(x, G - 10, x + 8, G - 1); k.hole(x + 1, G - 12, x + 7, G - 11); R(x + 3, G - wh + 5, x + 5, G - wh + 6, M.STONE, BLACK); }
        // towers: two rooms each, pointed roof
        for (const tx of [x0, x1 - tw + 1]) {
          const t2 = tx + tw - 1, top = G - th;
          R(tx, top, t2, G - 1, M.STONE);
          const rooms = Math.floor((th - 3) / 13);
          for (let n = 0; n < rooms; n++) { const fy = G - 2 - n * 13; k.hole(tx + 2, fy - 9, t2 - 2, fy); R(tx, fy - 6, tx + 1, fy - 4, M.GLASS); R(t2 - 1, fy - 6, t2, fy - 4, M.GLASS); }
          for (let n = 0; n < tw / 2 + 2; n++) R(tx - 2 + n, top - 1 - n, t2 + 2 - n, top - 1 - n, M.BRICK, BLUE);
          const px = (tx + t2) >> 1, pt = top - Math.ceil(tw / 2) - 2;
          R(px, pt - 7, px, pt, M.WOOD); R(px + 1, pt - 7, px + 5, pt - 5, M.WOOD, RED);
          for (let n = 0; n < rooms; n++) k.man(px, G - 2 - n * 13);
        }
        // gate in the left tower wall, keep in the middle
        R(x0, G - 11, x0 + 1, G - 1, M.WOOD);
        const fl = cl((H * .5 - 10) / 13, 3, 6), ktop = G - fl * 13;
        R(kx, ktop, k2, G - 1, M.STONE);
        for (let n = 0; n < fl; n++) {
          const fy = G - 1 - n * 13;
          k.hole(kx + 3, fy - 10, k2 - 3, fy);
          if (n) R(kx + 3, fy + 1, k2 - 3, fy + 2, M.WOOD);
          R(kx, fy - 7, kx + 2, fy - 4, M.GLASS); R(k2 - 2, fy - 7, k2, fy - 4, M.GLASS);
        }
        for (let x = kx - 1; x <= k2 + 1; x++) { R(x, ktop, x, ktop + 1, M.STONE); if (((x - kx) >> 1) % 2 === 0 || x < kx + 1 || x > k2 - 1) R(x, ktop - 3, x, ktop - 1, M.STONE); }
        k.built(false);
        for (let n = 1; n < fl; n++) k.man(kx + 6 + (n * 7) % (kw - 12), G - 1 - n * 13);
        k.man((kx + k2) >> 1, ktop - 1);
        for (const a of arches) k.man(a, G - 1);
        // ground floor: treasure. Cellar under it: powder and barrels
        for (let n = 0; n < 5; n++) R(kx + 5 + n, G - 1 - n, k2 - 5 - n, G - 1 - n, M.GOLD);
        k.hole(kx + 2, G + 3, k2 - 2, G + 16); R(kx + 3, G + 14, k2 - 3, G + 16, M.POWDER);
        k.body('barrel', kx + 7, G + 9); k.body('barrel', k2 - 6, G + 9);
        // guards on the walls, people outside
        k.man(x0 + tw + 4, G - wh - 1); k.man(x1 - tw - 4, G - wh - 1);
        k.man(mx - 6, G - 1); if (mx > 50) { k.man(mx - 30, G - 1); tree(k, (mx * .3) | 0, G, 1.3); tree(k, (mx * .62) | 0, G); }
        for (let x = x1 + 12; x < W - 8; x += 22) tree(k, x, G, 1 + (x % 3) * .2);
      },
    },
    {
      id: 'city', name: 'City block', tries: ['w_orbital', 'acidrain', 'w_asteroid'],
      blurb: 'Offices, traffic and a fuel pipe under the road.',
      build(k) {
        const { W, H, M, P, R } = k, G = H - cl(H * .13, 17, 28);
        R(0, G, W - 1, H - 1, M.CONCSET); R(0, G, W - 1, G + 1, M.CONCSET, BLACK);
        for (let x = 3; x < W - 4; x += 12) R(x, G, x + 5, G, M.CONCSET, WHITE);
        // fuel pipe
        R(0, G + 6, W - 1, G + 12, M.METAL); R(1, G + 7, W - 2, G + 11, M.OIL);
        const tower = (x, w, fl, wall, tint) => {
          const x2 = x + w - 1, top = G - fl * 13 - 1;
          k.built(true);
          for (let n = 0; n <= fl; n++) R(x, G - 1 - n * 13, x2, G - n * 13, n === fl ? wall : M.CONCSET, n === fl ? tint : 0);
          for (let n = 0; n < fl; n++) {
            const fy = G - 2 - n * 13;
            for (const wx of [x, x2 - 1]) { R(wx, fy - 10, wx + 1, fy, wall, tint); R(wx, fy - 8, wx + 1, fy - 3, M.GLASS); }
            if (w > 34) R((x + x2) >> 1, fy - 10, ((x + x2) >> 1) + 1, fy, M.WOOD);
          }
          k.built(false);
          for (let n = 0; n < fl; n++) {
            const fy = G - 2 - n * 13;
            k.man(x + 5 + (n * 5) % Math.max(1, (w >> 1) - 9), fy); if (w > 24) k.man(x2 - 6, fy);
          }
          return top;
        };
        const sky = Math.floor((H - (H - G) - 26) / 13);
        const n = Math.max(1, Math.min(4, Math.floor((W - 24) / 82))), gap = W / n;
        const walls = [[M.BRICK, 0], [M.CONCSET, BLUE], [M.BRICK, 2], [M.CONCSET, 5]];
        if (n === 1) { // narrow phone world: one tall tower, one small shop
          const w = cl(W * .36, 28, 50), t = tower(W - w - 3, w, Math.min(sky, 9), M.BRICK, 0);
          tank(W - w + 3, t); tower(3, 22, 2, M.CONCSET, BLUE);
          if (W - w - 31 > 16) k.body('car', (25 + W - w - 3) / 2, G - 5);
          return;
        }
        for (let b = 0; b < n; b++) {
          const w = cl(gap * (b % 2 ? .44 : .5), 30, 64), fl = Math.max(2, Math.round(sky * [.7, 1, .55, .85][b])), x = Math.round(gap * b + (gap - w) / 2);
          const t = tower(x, w, fl, walls[b][0], walls[b][1]);
          if (b % 2) { k.built(true); R(x + 4, t - 14, x + 4, t, M.METAL); R(x + 2, t - 9, x + 6, t - 9, M.METAL); k.built(false); } else tank(x + 5, t);
          k.body('car', x + w + (gap - w) / 2, G - 5);
        }
        function tank(x, y) { // roof water tank on legs
          k.built(true);
          for (const lx of [x + 1, x + 12]) R(lx, y - 5, lx, y - 1, M.WOOD);
          R(x, y - 14, x + 13, y - 5, M.WOOD); R(x + 1, y - 13, x + 12, y - 6, M.WATER);
          k.built(false);
        }
      },
    },
    {
      id: 'dam', name: 'The dam', tries: ['w_megabomb', 'w_demo', 'w_orbital'],
      blurb: 'A full lake on one side, a village on the other.',
      build(k) {
        const { W, H, M, P, R } = k, G = H - cl(H * .12, 12, 24);
        ground(k, G, GREEN);
        const dx = cl(W * .36, 30, 190), dh = Math.min(G - 14, cl(H * .5, 48, 100)), top = G - dh;
        R(0, top + 4, dx - 1, G + 5, M.WATER); R(0, G + 4, dx - 1, G + 6, M.STONE, BROWN);
        k.built(true);
        for (let y = top; y < G + 4; y++) R(dx, y, dx + 5 + Math.round(Math.pow((y - top) / dh, 2) * cl(W * .05, 5, 11)), y, M.CONCSET);
        R(dx - 1, top, dx + 14, top + 2, M.CONCSET);
        R(dx - 1, top - 4, dx, top - 1, M.CONCSET); R(dx + 13, top - 4, dx + 14, top - 1, M.CONCSET);
        k.built(false);
        k.man(dx + 5, top - 1); k.man(dx + 9, top - 1);
        for (let n = 0; n < cl(dx / 12, 3, 9); n++) k.beast('fish', 4 + (n * 17) % (dx - 8), top + 12 + (n * 11) % (dh - 16));
        // village downstream
        const vx = dx + 7 + cl(W * .05, 5, 11) + 6, room = W - vx - 3, hw = 15, n = Math.max(1, Math.floor(room / 34));
        for (let b = 0; b < n; b++) {
          const x = Math.round(vx + b * room / n + 2);
          house(k, x, G, hw, b % 2 ? BLUE : RED);
          if (x + hw + 12 < W) { tree(k, x + hw + 7, G, 1.1); k.man(x + hw + 3, G - 1); }
        }
      },
    },
    {
      id: 'volcano', name: 'Volcano', tries: ['w_megabomb', 'w_ion', 'meteors'],
      blurb: 'The crater is full to the brim. The village is not worried.',
      build(k) {
        const { W, H, M, P, R } = k, G = H - cl(H * .12, 12, 24);
        ground(k, G, GREEN);
        const cx = Math.round(W * .5), hw = cl(W * .24, 26, 120), mh = Math.min(G - 8, cl(H * .58, 54, 118)), rw = cl(hw * .28, 9, 26), deep = cl(mh * .42, 16, 44);
        const rim = G - mh;
        k.built(true);
        for (let dx = -hw; dx <= hw; dx++) {
          const a = Math.abs(dx), f = a <= rw ? 1 : 1 - (a - rw) / (hw - rw), h = Math.max(4, Math.round(mh * Math.pow(f, 1.5)) + Math.round(Math.sin(dx * 1.7) * 1.2));
          for (let y = G - h; y < G; y++) P(cx + dx, y, M.STONE, y < rim + mh * .3 ? BLACK : BROWN);
        }
        // crater lined with concrete, which lava cannot melt
        for (let y = rim - 2; y <= rim + deep; y++) { const w = Math.round((rw - 1) * Math.sqrt(1 - Math.pow(Math.max(0, y - rim) / (deep + 1), 2))); R(cx - w, y, cx + w, y, M.CONCSET, BLACK); }
        k.built(false);
        for (let y = rim - 2; y <= rim + deep - 4; y++) { const w = Math.round((rw - 1) * Math.sqrt(1 - Math.pow(Math.max(0, y - rim) / (deep + 1), 2))) - 3; if (w > 0) { if (y < rim + 2) k.hole(cx - w, y, cx + w, y); else R(cx - w, y, cx + w, y, M.LAVA); } }
        // villages on both sides
        for (const side of [-1, 1]) {
          const edge = side < 0 ? cx - hw - 2 : cx + hw + 2, room = side < 0 ? edge : W - edge, hw2 = 13, n = Math.floor(room / 30) || (room > 17 ? 1 : 0);
          for (let b = 0; b < n; b++) {
            const mid = edge + side * (b + .5) * room / n, x = Math.round(mid - hw2 / 2);
            house(k, x, G, hw2, b % 2 ? BLUE : RED);
            if (room / n > 29) { tree(k, Math.round(mid + side * 12), G); k.man(Math.round(mid - side * 10), G - 1); }
          }
        }
      },
    },
    {
      id: 'lab', name: 'Laboratory', tries: ['w_asteroid', 'acidrain', 'w_firenado'],
      blurb: 'Acid, nitro and oil, all kept in glass.',
      build(k) {
        const { W, H, M, P, R } = k, G = H - cl(H * .08, 8, 16);
        ground(k, G, 0);
        const fh = 24, fl = cl((G - 32) / fh - .5, 2, 6), x0 = cl(W * .05, 2, 24), x1 = W - 1 - x0, top = G - fl * fh;
        k.built(true);
        for (let n = 0; n <= fl; n++) R(x0, G - n * fh - 2, x1, G - n * fh - 1, M.METAL);
        for (const x of [x0, x1 - 1]) { R(x, top, x + 1, G - 1, M.METAL); for (let n = 0; n < fl; n++) R(x, G - n * fh - 15, x + 1, G - n * fh - 7, M.GLASS); }
        k.built(false);
        const fill = [[M.ACID], [M.NITRO], [M.WATER, 1], [M.OIL], [M.MERCURY], [M.HONEY], [M.NITRO], [M.SLIME], [M.ACID], [M.NAPALM]];
        let c = 0;
        for (let n = 0; n < fl; n++) {
          const fy = G - n * fh - 3, slots = Math.max(1, Math.floor((x1 - x0 - 14) / 36)), step = (x1 - x0 - 4) / slots;
          c += 3;
          for (let s = 0; s < slots; s++) {
            const tw = [15, 21, 13, 18][(n + s * 3) % 4], th = [11, 9, 15, 12][(n * 2 + s) % 4];
            const tx = Math.round(x0 + 2 + step * (s + .5) - tw / 2), [m, fish] = fill[c++ % fill.length];
            k.built(true);
            R(tx, fy - th, tx, fy, M.GLASS); R(tx + tw - 1, fy - th, tx + tw - 1, fy, M.GLASS); R(tx, fy - 1, tx + tw - 1, fy, M.GLASS);
            k.built(false);
            R(tx + 1, fy - th + 2, tx + tw - 2, fy - 2, m);
            if (fish) { k.beast('fish', tx + 5, fy - 5); k.beast('fish', tx + 9, fy - 7); }
            const gapX = Math.round(tx - (step - tw) / 2);
            if (gapX > x0 + 3) k.man(gapX, fy, [245, 246, 250]);
          }
          if ((n + 1) % 2 === 0) { const gx = x1 - 6; k.R(gx, fy - 3, gx + 3, fy, M.C4); } else k.man(x1 - 5, fy, [245, 246, 250]);
        }
        R(x0 + 6, top - 12, x0 + 6, top - 3, M.METAL); k.D(x0 + 6, top - 12, 2, M.COPPER);
      },
    },
    {
      id: 'mine', name: 'Gold mine', tries: ['w_tntblock', 'meteors', 'infect'],
      blurb: 'Coal, gold, crystal, and rather a lot of powder.',
      build(k) {
        const { W, H, M, P, R } = k, G = cl(H * .3, 34, 64);
        R(0, G, W - 1, H - 1, M.STONE, BROWN); R(0, G, W - 1, G + 1, M.STONE, GREEN);
        for (let y = G + 2; y < H; y++) for (let x = (y * 7) % 5; x < W; x += 5 + (y * x) % 7) P(x, y, M.STONE); // grey flecks
        const lv = cl((H - G - 8) / 24, 2, 6), lh = (H - G - 6) / lv, sx = Math.round(W * .5), sw = 9;
        // ore: solid veins anywhere, coal only as pockets inside the rock
        const ores = [M.GOLD, M.COPPER, M.CRYSTAL, M.GOLD, M.COAL];
        for (let n = 0; n < W * (H - G) / 420; n++) { const x = (n * 37 + 11) % W, y = G + 6 + (n * 53) % (H - G - 9); k.D(x, y, 1 + n % 3, ores[n % 5]); }
        const floors = [];
        for (let n = 0; n < lv; n++) {
          const fy = Math.round(G + (n + 1) * lh) - 1, l = n % 2 ? 4 : cl(W * .06, 4, 30), r = n % 2 ? W - cl(W * .09, 5, 40) : W - 5;
          floors.push([fy, l, r]);
          R(l - 1, fy - 13, r + 1, fy - 11, M.STONE, BROWN); // roof with no loose coal in it
          k.hole(l, fy - 10, r, fy);
          k.built(true);
          for (let x = l + 2; x < r; x += 22) if (Math.abs(x - sx) > sw) { R(x, fy - 10, x, fy, M.WOOD); R(Math.max(l, x - 3), fy - 10, Math.min(r, x + 3), fy - 10, M.WOOD); }
          k.built(false);
        }
        const last = floors[lv - 1][0];
        // shaft with ledges at every level, head frame above it
        k.hole(sx - 4, G, sx + 4, last);
        k.built(true);
        floors.forEach(([fy], n) => { if (n < lv - 1) R(sx - 4, fy + 1, sx + 1, fy + 2, M.WOOD); });
        R(sx - 9, G - 1, sx - 5, G - 1, M.WOOD); R(sx + 5, G - 1, sx + 9, G - 1, M.WOOD);
        for (let n = 0; n < 22; n++) { const s = Math.round(9 - n * .3); R(sx - s, G - 2 - n, sx - s + 1, G - 2 - n, M.WOOD); R(sx + s - 1, G - 2 - n, sx + s, G - 2 - n, M.WOOD); }
        R(sx - 5, G - 24, sx + 5, G - 23, M.WOOD);
        k.D(sx, G - 27, 3, M.METAL);
        k.built(false);
        // what is stored where: each side of the shaft is its own gallery, closed off by a pit prop
        floors.forEach(([fy, l, r], n) => {
          const a = l + 13, b = r - 9;
          if (n % 3 === 0) { k.body('barrel', a, fy - 5); for (let h = 0; h < 4; h++) R(b - 5 + h, fy - h, b + 5 - h, fy - h, M.POWDER); }
          else if (n % 3 === 1) { for (let h = 0; h < 5; h++) R(a - 6 + h, fy - h, a + 6 - h, fy - h, M.COAL); k.body('barrel', b, fy - 5); }
          else { k.body('box', a, fy - 5); for (let h = 0; h < 4; h++) R(b - 5 + h, fy - h, b + 5 - h, fy - h, M.GOLD); }
          k.man(l + 5 + (n % 2) * 2, fy); k.man(r - 15, fy); if (W > 200) { k.man(Math.round(W * .3), fy); k.man(Math.round(W * .7), fy); }
        });
        house(k, 3, G, 14, RED);
        if (W > 160) { tree(k, 30, G); tree(k, W - 14, G, 1.3); tree(k, W - 40, G); k.man(W - 26, G - 1); } else tree(k, W - 9, G);
      },
    },
    {
      id: 'ice', name: 'Frozen lake', tries: ['w_carpet', 'lava', 'w_napalmstrike'],
      blurb: 'Skaters on thin ice, and something swimming under it.',
      build(k) {
        const { W, H, M, P, R } = k, G = H - cl(H * .36, 34, 66);
        ground(k, G, WHITE);
        const lw = cl(W * .5, 46, 260), x0 = Math.round(W * .5 - lw / 2), x1 = x0 + lw - 1, d = H - G - 8;
        for (let x = x0; x <= x1; x++) { const f = Math.sin(Math.PI * (x - x0 + 1) / (lw + 1)), dp = Math.round(d * Math.pow(f, .45)); R(x, G, x, G + dp, M.WATER); }
        k.built(true); R(x0, G, x1, G + 2, M.ICE); k.built(false);
        const men = cl(lw / 22, 3, 9); for (let n = 0; n < men; n++) k.man(x0 + 6 + Math.round(n * (lw - 12) / men), G - 1);
        for (let n = 0; n < cl(lw / 18, 3, 10); n++) k.beast('fish', x0 + Math.round(lw * .2) + (n * 19) % Math.round(lw * .6), G + 9 + (n * 7) % Math.max(4, d - 16));
        // banks: cabin on the left, pines, a snowman
        const side = x0;
        house(k, Math.max(3, Math.round(side * .5 - 7)), G, Math.min(15, side - 7), RED, true);
        if (side > 60) { pine(k, 9, G, 1.3); pine(k, side - 12, G, 1); k.man(side - 22, G - 1); }
        const s2 = W - x1 - 1; for (let x = x1 + 9; x < W - 5; x += 19) pine(k, x, G, 1 + ((x * 3) % 4) * .17);
        if (s2 > 40) { const sx = x1 + 18; k.D(sx, G - 3, 3, M.ICE, WHITE); k.D(sx, G - 8, 2, M.ICE, WHITE); P(sx + 1, G - 9, M.ICE, BLACK); P(sx - 1, G - 9, M.ICE, BLACK); P(sx, G - 8, M.ICE, 2); }
      },
    },
    {
      id: 'ship', name: 'Pirate ship', tries: ['w_torpedo', 'flame', 'w_storm'],
      blurb: 'Gold and gunpowder below deck, and a lot of dry sail.',
      build(k) {
        const { W, H, M, P, R } = k, bed = H - cl(H * .07, 7, 14), sea = H - cl(H * .36, 38, 70);
        R(0, bed, W - 1, H - 1, M.STONE, BROWN); R(0, sea, W - 1, bed - 1, M.WATER);
        // hull: wide at the deck, narrow at the keel, three cells thick
        const L = cl(W * .56, 62, 190), sx = cl(W * .42, L / 2 + 4, W - L / 2 - 4), deck = sea - 7, keel = Math.min(bed - 5, sea + cl(H * .13, 13, 24)), hh = keel - deck;
        const half = y => { const f = (y - deck) / hh; return f < 0 || f > 1 ? -1 : Math.round(L / 2 * (1 - .42 * Math.pow(f, 1.7))); };
        const inside = (x, y) => Math.abs(x - sx) <= half(y);
        k.built(true);
        for (let y = deck; y <= keel; y++) for (let x = sx - half(y); x <= sx + half(y); x++) {
          const shell = y < deck + 2 || !inside(x - 3, y) || !inside(x + 3, y) || !inside(x, y + 3) || !inside(x + 2, y + 2) || !inside(x - 2, y + 2);
          if (shell) P(x, y, M.WOOD, y === deck + 4 ? 3 : 0); else k.hole(x, y, x, y);
        }
        const h0 = half(deck);
        R(sx - h0, deck - 4, sx - h0 + 1, deck - 1, M.WOOD); R(sx + h0 - 1, deck - 4, sx + h0, deck - 1, M.WOOD);
        for (let n = 0; n < 12; n++) R(sx + h0 + n, deck - 3 - (n >> 1), sx + h0 + n + 1, deck - 3 - (n >> 1), M.WOOD); // bowsprit
        // masts, sails, flag. Sails hang above head height so the crew can pass
        const mh = cl(H * .42, 42, 84), masts = L > 110 ? [-.28, .05, .36] : [-.2, .24];
        masts.forEach((f, n) => {
          const mx = Math.round(sx + f * L), top = deck - Math.round(mh * (n === 1 ? 1 : .84)), sw = Math.round(L * (masts.length > 2 ? .13 : .17));
          for (const [a, b, w] of [[.1, .42, .8], [.48, .76, 1]]) {
            const y0 = Math.round(top + (deck - top) * a), y1 = Math.min(deck - 12, Math.round(top + (deck - top) * b));
            for (let y = y0; y <= y1; y++) { const s = Math.round(sw * w * (.86 + .14 * Math.sin(Math.PI * (y - y0) / (y1 - y0 + 1)))); R(mx - s, y, mx + s, y, M.WOOD, y === y0 ? 0 : WHITE); }
          }
          R(mx, top, mx, deck - 12, M.WOOD);
          if (n === 1) R(mx + 1, top, mx + 8, top + 4, M.WOOD, BLACK);
        });
        k.built(false);
        const ix = sx + L / 2 + 20, seaEnd = W - ix > 34 ? ix - 4 : W - 5;
        // below deck: powder, gold, barrels
        const hold = y => half(y) - 5; let fy = keel - 4; while (fy > deck + 8 && k.at(sx, fy)) fy--;
        for (let h = 0; h < 5; h++) { R(sx - 12 + h, fy - h, sx - 2 - h, fy - h, M.POWDER); R(sx + 4 + h, fy - h, sx + 14 - h, fy - h, M.GOLD); }
        if (hold(fy) > 30) { k.body('barrel', sx - 21, fy - 6); k.body('barrel', sx + 23, fy - 6); }
        for (let n = 0, c = cl(L / 18, 3, 8); n < c; n++) k.man(Math.round(sx - h0 + 6 + n * (2 * h0 - 12) / (c - 1)), deck - 1);
        for (let n = 0; n < cl(W / 26, 3, 12); n++) k.beast('fish', 5 + (n * 43) % (seaEnd - 5), keel + 2 + (n % 2));
        // an island with a palm, when there is room for one
        if (W - ix > 40) {
          const rise = Math.min(26, W - 35 - ix); // flat from the beach wall to the edge, so nobody walks into the sea
          for (let x = Math.round(ix); x < W; x++) { const h = Math.round(Math.pow(Math.min(1, (x - ix) / rise), .7) * (bed - sea + 5)); R(x, bed - h, x, bed, M.STONE, 3); }
          const py = sea - 5, px = W - 12; R(px, py - 15, px, py - 1, M.WOOD);
          for (let a = -4; a <= 4; a++) if (a) for (let n = 0; n < 7; n++) P(px + Math.sign(a) * n, py - 15 - Math.round(Math.abs(a) * .9) + Math.round(n * n * .12) + 1, M.PLANT);
          R(W - 32, py - 3, W - 31, py, M.STONE, 3); k.man(W - 22, py - 1);
        }
      },
    },
  ];
  window.SANDLOT_SCENES = SCENES;
})();
