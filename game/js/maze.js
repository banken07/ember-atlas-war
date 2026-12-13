// EMBER ATLAS III — maze engine: 3 generators, sealed gates, solver audit.
// Pure module: runs in the browser and in Node (sim audit imports it as-is).
export const N = 1, E = 2, S = 4, W = 8;
export const DIRS = [
  { dx: 0, dy: -1, bit: N, opp: S, name: "north" },
  { dx: 1, dy: 0, bit: E, opp: W, name: "east" },
  { dx: 0, dy: 1, bit: S, opp: N, name: "south" },
  { dx: -1, dy: 0, bit: W, opp: E, name: "west" },
];
export const ALGORITHMS = ["Backtracker", "Prim's", "Wilson's"];
export const DIFFICULTIES = {
  Calm:     { fog: 4.2, oilDrain: 0.55, wardenSpeed: 0.45, hearts: 4, scoreMul: 1 },
  Standard: { fog: 3.4, oilDrain: 0.8,  wardenSpeed: 0.65, hearts: 3, scoreMul: 1.25 },
  Tempest:  { fog: 2.7, oilDrain: 1.1,  wardenSpeed: 0.9,  hearts: 3, scoreMul: 1.6 },
};
export const DISTRICTS = [
  { name: "Ashen Steps",      w: 15, h: 10, gates: 1, wardens: 1, embers: 10, seed: 7101 },
  { name: "Kiln Rows",        w: 17, h: 11, gates: 2, wardens: 1, embers: 11, seed: 7102 },
  { name: "Cinder Vaults",    w: 18, h: 12, gates: 2, wardens: 2, embers: 12, seed: 7103 },
  { name: "Warden's Margin",  w: 20, h: 13, gates: 2, wardens: 2, embers: 13, seed: 7104 },
  { name: "Ember Steps",      w: 21, h: 14, gates: 3, wardens: 2, embers: 14, seed: 7105 },
  { name: "Obsidian Choir",   w: 23, h: 15, gates: 3, wardens: 3, embers: 15, seed: 7106 },
  { name: "Portal Reefs",     w: 24, h: 16, gates: 3, wardens: 3, embers: 15, seed: 7107 },
  { name: "Sable Crossing",   w: 26, h: 17, gates: 3, wardens: 3, embers: 16, seed: 7108 },
  { name: "Vex Hollow",       w: 27, h: 18, gates: 3, wardens: 4, embers: 17, seed: 7109 },
  { name: "Ashen Crown",      w: 29, h: 19, gates: 3, wardens: 4, embers: 18, seed: 7110 },
  { name: "Dawn Bastion",     w: 31, h: 20, gates: 3, wardens: 4, embers: 19, seed: 7111 },
  { name: "Gatekeeper Heart", w: 33, h: 22, gates: 3, wardens: 4, embers: 20, seed: 7112 },
];
export const TOTAL_EMBERS = DISTRICTS.reduce((a, d) => a + d.embers, 0); // 180
export const FACTIONS = {
  Ash:  { perk: "+15% score, embers worth +25", color: "#ff9a3c" },
  Ink:  { perk: "+0.6 fog radius, chart inks wider", color: "#39d0d8" },
  Dawn: { perk: "+1 heart, oil drains 20% slower", color: "#ffd75e" },
};
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const idx = (w, x, y) => y * w + x;
function carve(walls, w, x, y, d) {
  walls[idx(w, x, y)] &= ~d.bit;
  walls[idx(w, x + d.dx, y + d.dy)] &= ~d.opp;
}
function genBacktracker(w, h, rand) {
  const walls = new Array(w * h).fill(15), seen = new Array(w * h).fill(false);
  const stack = [[0, h - 1]]; seen[idx(w, 0, h - 1)] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIRS.filter(d => {
      const nx = x + d.dx, ny = y + d.dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[idx(w, nx, ny)];
    });
    if (!opts.length) { stack.pop(); continue; }
    const d = opts[(rand() * opts.length) | 0];
    carve(walls, w, x, y, d);
    seen[idx(w, x + d.dx, y + d.dy)] = true;
    stack.push([x + d.dx, y + d.dy]);
  }
  return walls;
}
function genPrim(w, h, rand) {
  const walls = new Array(w * h).fill(15), inTree = new Array(w * h).fill(false);
  const frontier = [];
  const add = (x, y) => {
    inTree[idx(w, x, y)] = true;
    for (const d of DIRS) {
      const nx = x + d.dx, ny = y + d.dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && !inTree[idx(w, nx, ny)])
        frontier.push([x, y, d]);
    }
  };
  add(0, h - 1);
  while (frontier.length) {
    const i = (rand() * frontier.length) | 0;
    const [x, y, d] = frontier.splice(i, 1)[0];
    const nx = x + d.dx, ny = y + d.dy;
    if (inTree[idx(w, nx, ny)]) continue;
    carve(walls, w, x, y, d); add(nx, ny);
  }
  return walls;
}
function genWilson(w, h, rand) {
  const walls = new Array(w * h).fill(15), inTree = new Array(w * h).fill(false);
  inTree[idx(w, w - 1, 0)] = true;
  let remaining = w * h - 1;
  while (remaining > 0) {
    let sx = 0, sy = 0;
    do { sx = (rand() * w) | 0; sy = (rand() * h) | 0; } while (inTree[idx(w, sx, sy)]);
    const path = [[sx, sy]], pos = new Map([[idx(w, sx, sy), 0]]);
    let x = sx, y = sy;
    while (!inTree[idx(w, x, y)]) {
      const opts = DIRS.filter(d => {
        const nx = x + d.dx, ny = y + d.dy;
        return nx >= 0 && ny >= 0 && nx < w && ny < h;
      });
      const d = opts[(rand() * opts.length) | 0];
      x += d.dx; y += d.dy;
      const k = idx(w, x, y);
      if (pos.has(k)) {
        const cut = pos.get(k) + 1;
        for (let i = cut; i < path.length; i++) pos.delete(idx(w, path[i][0], path[i][1]));
        path.length = cut;
      } else { pos.set(k, path.length); path.push([x, y]); }
    }
    for (let i = 0; i + 1 < path.length; i++) {
      const [ax, ay] = path[i], [bx, by] = path[i + 1];
      const d = DIRS.find(dd => ax + dd.dx === bx && ay + dd.dy === by);
      carve(walls, w, ax, ay, d);
    }
    for (const [px, py] of path) if (!inTree[idx(w, px, py)]) { inTree[idx(w, px, py)] = true; remaining--; }
  }
  return walls;
}
const GENERATORS = [genBacktracker, genPrim, genWilson];
export function neighbours(m, x, y, blocked) {
  const out = [];
  for (const d of DIRS) {
    if (m.walls[idx(m.w, x, y)] & d.bit) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
    if (blocked && blocked.has(idx(m.w, nx, ny))) continue;
    out.push([nx, ny]);
  }
  return out;
}
export function bfsPath(m, sx, sy, tx, ty, blocked) {
  const prev = new Map(), q = [[sx, sy]], seen = new Set([idx(m.w, sx, sy)]);
  while (q.length) {
    const [x, y] = q.shift();
    if (x === tx && y === ty) break;
    for (const [nx, ny] of neighbours(m, x, y, blocked)) {
      const k = idx(m.w, nx, ny);
      if (seen.has(k)) continue;
      seen.add(k); prev.set(k, idx(m.w, x, y)); q.push([nx, ny]);
    }
  }
  if (!seen.has(idx(m.w, tx, ty))) return null;
  const path = []; let k = idx(m.w, tx, ty);
  while (k !== undefined) { path.push([k % m.w, (k / m.w) | 0]); k = prev.get(k); }
  return path.reverse();
}
function distances(m, sx, sy, blocked) {
  const dist = new Array(m.w * m.h).fill(-1), q = [[sx, sy]];
  dist[idx(m.w, sx, sy)] = 0;
  while (q.length) {
    const [x, y] = q.shift();
    for (const [nx, ny] of neighbours(m, x, y, blocked))
      if (dist[idx(m.w, nx, ny)] < 0) { dist[idx(m.w, nx, ny)] = dist[idx(m.w, x, y)] + 1; q.push([nx, ny]); }
  }
  return dist;
}
// Build one district: perfect maze, gates sealed ON the unique solution path,
// each key placed in the region reachable before its gate. Exit is therefore
// unreachable with zero keys, and reachable once keys are collected in order.
export function buildDistrict(tier, seed, algo = 0) {
  const cfg = DISTRICTS[tier], rand = rng(seed * 7919 + algo * 104729 + tier * 31);
  const { w, h } = cfg;
  const walls = GENERATORS[algo](w, h, rand);
  const m = { w, h, walls, tier, cfg, algo, seed,
    start: [0, h - 1], exit: [w - 1, 0], gates: [], keys: [], embers: [],
    flasks: [], portals: [], traps: [], checkpoints: [], wardens: [] };
  const sol = bfsPath(m, ...m.start, ...m.exit, null);
  m.solution = sol;
  const fracs = cfg.gates === 1 ? [0.55] : cfg.gates === 2 ? [0.38, 0.72] : [0.3, 0.55, 0.8];
  const gateCells = new Set();
  for (const f of fracs) {
    let i = Math.min(sol.length - 2, Math.max(2, Math.round(sol.length * f)));
    while (gateCells.has(idx(w, ...sol[i])) && i < sol.length - 2) i++;
    gateCells.add(idx(w, ...sol[i]));
    m.gates.push({ x: sol[i][0], y: sol[i][1], open: false });
  }
  const solSet = new Set(sol.map(([x, y]) => idx(w, x, y)));
  const used = new Set([idx(w, ...m.start), idx(w, ...m.exit), ...gateCells]);
  for (let g = 0; g < m.gates.length; g++) {
    const blocked = new Set(m.gates.slice(g).map(gt => idx(w, gt.x, gt.y)));
    const dist = distances(m, ...m.start, blocked);
    let best = null, bestScore = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = idx(w, x, y);
      if (dist[k] < 4 || used.has(k)) continue;
      const score = dist[k] + (solSet.has(k) ? 0 : 25) + rand() * 6;
      if (score > bestScore) { bestScore = score; best = [x, y]; }
    }
    if (!best) { // fallback: farthest reachable cell at all
      let bd = -1;
      for (let k = 0; k < w * h; k++) if (dist[k] > bd && !used.has(k)) { bd = dist[k]; best = [k % w, (k / w) | 0]; }
    }
    m.keys.push({ x: best[0], y: best[1], taken: false, gate: g });
    used.add(idx(w, ...best));
  }
  const free = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (!used.has(idx(w, x, y))) free.push([x, y]);
  const take = () => {
    if (!free.length) return null;
    const i = (rand() * free.length) | 0, c = free.splice(i, 1)[0];
    used.add(idx(w, ...c)); return c;
  };
  for (let i = 0; i < cfg.embers; i++) { const c = take(); if (c) m.embers.push({ x: c[0], y: c[1], taken: false }); }
  for (let i = 0; i < 2; i++) { const c = take(); if (c) m.flasks.push({ x: c[0], y: c[1], taken: false }); }
  for (let i = 0; i < 2; i++) { const c = take(); if (c) m.traps.push({ x: c[0], y: c[1] }); }
  { const c = take(); if (c) m.checkpoints.push({ x: c[0], y: c[1], lit: false }); }
  const p1 = take(), p2 = take();
  if (p1 && p2) m.portals.push({ x: p1[0], y: p1[1], pair: 1 }, { x: p2[0], y: p2[1], pair: 0 });
  const distAll = distances(m, ...m.start, null);
  const far = free.filter(([x, y]) => distAll[idx(w, x, y)] > (w + h) / 2);
  const types = ["patrol", "chaser", "sentry", "stalker"];
  for (let i = 0; i < cfg.wardens && far.length; i++) {
    const c = far.splice((rand() * far.length) | 0, 1)[0];
    m.wardens.push({ x: c[0], y: c[1], home: c, type: types[i % 4], dir: i % 4, cooldown: 0 });
  }
  m.optimal = optimalMoves(m);
  m.parMoves = Math.round(m.optimal * 1.3);
  m.parSeconds = Math.round(m.parMoves * 0.8);
  return m;
}
// State-space BFS: position + keys held + gates opened mask. Keys are generic:
// holding any key opens the next sealed gate you step on.
export function optimalMoves(m, allowKeys = true) {
  const gateAt = new Map(m.gates.map((g, i) => [idx(m.w, g.x, g.y), i]));
  const keyAt = new Map(m.keys.map((k, i) => [idx(m.w, k.x, k.y), i]));
  const startK = idx(m.w, ...m.start), exitK = idx(m.w, ...m.exit);
  const seen = new Set([startK + "|0|0"]);
  const q = [[m.start[0], m.start[1], 0, 0, 0, 0]]; // x y keysHeld gatesMask keysTakenMask dist
  while (q.length) {
    const [x, y, held, gMask, kMask, d] = q.shift();
    if (idx(m.w, x, y) === exitK) return d;
    for (const [nx, ny] of neighbours(m, x, y, null)) {
      let h2 = held, g2 = gMask, k2 = kMask;
      const nk = idx(m.w, nx, ny);
      if (gateAt.has(nk) && !(gMask & (1 << gateAt.get(nk)))) {
        if (!allowKeys || held <= 0) continue;
        h2--; g2 |= 1 << gateAt.get(nk);
      }
      if (allowKeys && keyAt.has(nk) && !(kMask & (1 << keyAt.get(nk)))) {
        h2++; k2 |= 1 << keyAt.get(nk);
      }
      const id = nk + "|" + g2 + "|" + k2;
      if (seen.has(id)) continue;
      seen.add(id); q.push([nx, ny, h2, g2, k2, d + 1]);
    }
  }
  return -1;
}
export function exitWithoutKeys(m) { return optimalMoves(m, false) >= 0; }
