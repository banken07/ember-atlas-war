import { DISTRICTS, DIFFICULTIES, ALGORITHMS, FACTIONS, buildDistrict, bfsPath, neighbours, optimalMoves, rng, N, E, S as SB, W } from "./maze.js";

const $ = id => document.getElementById(id);
const board = $("board"), ctx = board.getContext("2d");
const chart = $("chart"), cctx = chart.getContext("2d");
const ROMAN = ["I","II","III","IV","V","VI","VII","VIII","IX","X","XI","XII"];
const UPGRADES = [
  ["🏮","Lantern+",3,7,"+0.5 fog radius per level. See farther into the ash."],
  ["🛢️","Oil Tank",2,4,"+30 max lantern oil per level."],
  ["🥾","Swift Boots",2,9,"+15% par time and par bonus per level."],
  ["🧿","Warden Charm",2,5,"Longer grace after a warden catches you."],
  ["🗺️","Chart Ink",2,4,"The chart inks one extra ring around your lantern."],
  ["🧲","Ember Magnet",2,8,"Embers within 2 cells drift into your pouch."],
  ["❤️","Heart Vessel",2,6,"+1 heart per level, every district."],
  ["🌀","Portal Attunement",1,6,"Portals cost no oil and leave a chart trail."],
  ["⚔️","Ember Blade",2,8,"Strike the Gatekeeper from 2 cells away."],
  ["👑","Cartographer's Crown",1,14,"+20% score and +1 reputation per quest."],
];
const FEATS = ["First Ember Key","Seal Breaker","Dawn Reached","Untouched","Par Star","Full Chart",
  "Ember Sweep","Ink Current","Scent Lost","Second Flame","Flag Planted","Better Equipped",
  "Full Kit","Tempest Walker","No Thread","Three Seals","Half the Sea","Heart of the Ink Sea",
  "Gatekeeper Felled","Daily Chartist","Endless Ash","Three Algorithms","Ember Rich","Rival Beaten",
  "Both Rivals Beaten","Faction Sworn","Master Crafter","Storm Survivor","Ghost Racer","War Cartographer"];
const FEAT_ICONS = ["🗝️","🚪","🌅","🕊️","⭐","🗺️","💎","🌀","👃","🔥","🚩","⬆️","🎒","🌩️","🧵","🔱","⚓","💠","👹","📅","♾️","🧮","👑","🏁","🏆","⚔️","🔨","🌪️","👻","🎖️"];
const RECIPES = [
  ["Flare","🔆",3,"Reveal fog in a wide ring for 20s"],
  ["Ward Shield","🛡️",4,"Block the next warden catch"],
  ["Key Shard","🗝️",6,"Counts as an ember key"],
  ["Oil Bomb","💣",5,"+40 oil and stun all wardens"],
];
const QUEST_TYPES = [
  ["chart", "Chart 90% of the district", 3],
  ["race", "Beat both rivals to the Dawn Gate", 5],
  ["embers", "Collect every ember", 4],
  ["par", "Clear inside par moves", 3],
  ["nodamage", "Clear without losing a heart", 4],
  ["nothread", "Clear without the hint thread", 4],
  ["swift", "Clear inside par time", 3],
  ["ghost", "Beat your ghost replay", 4],
];
function loadMeta() {
  try { return JSON.parse(localStorage.getItem("emberAtlas3") || "{}"); } catch { return {}; }
}
const meta = Object.assign({ bank: 0, stars: {}, feats: [], quests: [], upgrades: {}, faction: "Ash",
  reputation: 0, ghosts: {}, ngPlus: false, cleared12: false, season: "" }, loadMeta());
function saveMeta() { try { localStorage.setItem("emberAtlas3", JSON.stringify(meta)); } catch {} }

let S = null;
const shotMode = new URLSearchParams(location.search).get("shot");
function questsFor(tier) {
  return [0, 1, 2, 3].map(i => {
    const q = QUEST_TYPES[(tier * 4 + i) % QUEST_TYPES.length];
    return { id: tier + ":" + q[0], type: q[0], label: q[1], reward: q[2],
      done: meta.quests.includes(tier + ":" + q[0]) };
  });
}
function newRun(tier, opts = {}) {
  const algo = opts.algo ?? S?.algo ?? 0;
  const diffName = opts.diff ?? S?.diffName ?? "Standard";
  const seed = opts.seed ?? DISTRICTS[tier].seed;
  const m = opts.custom || buildDistrict(tier, seed, algo);
  const diff = DIFFICULTIES[diffName];
  const up = meta.upgrades;
  const hearts = diff.hearts + (up[6] || 0) + (meta.faction === "Dawn" ? 1 : 0);
  S = {
    tier, algo, diffName, diff, m, seed, mode: opts.mode || "campaign",
    x: m.start[0], y: m.start[1], checkpoint: [...m.start],
    moves: 0, seconds: 0, keysHeld: 0, gatesOpen: 0, embersGot: 0,
    oil: 100 + (up[1] || 0) * 30, oilMax: 100 + (up[1] || 0) * 30,
    hearts, heartsMax: hearts, explored: new Set(), charted: new Set(),
    hint: null, hintUsed: false, damaged: false, paused: false, over: false, won: false,
    grace: 0, shield: false, flareUntil: 0, stunUntil: 0,
    inventory: [1, 0, 0, 1], crafted: 0,
    parts: { Keys: 0, Gates: 0, Embers: 0, Checkpoints: 0, Oil: 0, "Clear bonus": 0, "Par bonus": 0, "Race bonus": 0, Quests: 0 },
    quests: questsFor(tier), questsDoneRun: [],
    rivals: [
      { name: "Sable", color: "#39d0d8", idx: 0, x: m.start[0], y: m.start[1], trail: [], finished: false, sabotage: 0 },
      { name: "Vex", color: "#c792ff", idx: 0, x: m.start[0], y: m.start[1], trail: [], finished: false, sabotage: 0 },
    ],
    boss: tier === 11 ? { x: m.exit[0] - 1, y: m.exit[1], hp: 3, phase: 1 } : null,
    weather: null, weatherUntil: 0, nextWeather: 45 + Math.random() * 40,
    ghost: meta.ghosts[tier] || null, ghostOn: true, record: [],
    finalSeconds: null, message: "", editor: null,
  };
  reveal();
  setMessage(opts.message || (S.mode === "daily" ? "Daily seed district — chart it before your rivals."
    : S.mode === "endless" ? "Endless ash — districts keep coming, faster every loop."
    : "Chart the ash, cartographer. Sable and Vex are already moving."));
  updateAll();
}
function fogRadius() {
  let r = S.diff.fog + (meta.upgrades[0] || 0) * 0.5 + (meta.faction === "Ink" ? 0.6 : 0);
  if (S.weather === "Ash storm") r *= 0.62;
  if (performance.now() / 1000 < S.flareUntil) r += 3;
  if (meta.ngPlus) r *= 0.85;
  return r;
}
function reveal() {
  const r = fogRadius(), chartR = r + 1 + (meta.upgrades[4] || 0);
  for (let y = 0; y < S.m.h; y++) for (let x = 0; x < S.m.w; x++) {
    const d = Math.hypot(x - S.x, y - S.y);
    if (d <= r) S.explored.add(y * S.m.w + x);
    if (d <= chartR) S.charted.add(y * S.m.w + x);
  }
}
function chartPct() { return Math.round(100 * S.charted.size / (S.m.w * S.m.h)); }
function scoreMul() {
  return S.diff.scoreMul * (meta.faction === "Ash" ? 1.15 : 1) *
    (meta.upgrades[9] ? 1.2 : 1) * (meta.ngPlus ? 1.5 : 1);
}
function score() {
  return Math.round(Object.values(S.parts).reduce((a, b) => a + b, 0) * scoreMul());
}
function setMessage(t) { S.message = t; $("message").textContent = t; }
function toast(t) {
  const el = $("toast"); el.textContent = t; el.classList.remove("hidden");
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add("hidden"), 2600);
}
function banner(t) {
  const el = $("banner");
  if (!t) { el.classList.add("hidden"); return; }
  el.textContent = t; el.classList.remove("hidden");
}
function unlockFeat(i) {
  if (meta.feats.includes(i)) return;
  meta.feats.push(i); saveMeta();
  toast("🏅 Feat unlocked: " + FEATS[i]);
  if (meta.feats.length >= 30) unlockFeatSilent(29);
}
function unlockFeatSilent(i) { if (!meta.feats.includes(i)) { meta.feats.push(i); saveMeta(); } }
function addScore(part, n) { S.parts[part] += n; }
function gateAt(x, y) { return S.m.gates.find(g => g.x === x && g.y === y); }
function playerProgress() {
  const sol = S.m.solution; let best = 0, bd = 1e9;
  sol.forEach(([x, y], i) => { const d = Math.abs(x - S.x) + Math.abs(y - S.y); if (d < bd) { bd = d; best = i; } });
  return S.won ? 100 : Math.round(100 * best / Math.max(1, sol.length - 1));
}
function rivalProgress(r) { return Math.round(100 * r.idx / Math.max(1, S.m.solution.length - 1)); }

function step(dx, dy) {
  if (!S || S.over || S.paused || S.editor) return;
  const nx = S.x + dx, ny = S.y + dy;
  if (nx < 0 || ny < 0 || nx >= S.m.w || ny >= S.m.h) return;
  const dir = [[0,-1,N],[1,0,E],[0,1,SB],[-1,0,W]].find(d => d[0] === dx && d[1] === dy);
  if (S.m.walls[S.y * S.m.w + S.x] & dir[2]) { setMessage("Ashen wall. No way through there."); return; }
  const gate = gateAt(nx, ny);
  if (gate && !gate.open) {
    if (S.keysHeld <= 0) { setMessage("Sealed gate — you need an ember key. There is no way around it."); return; }
    S.keysHeld--; gate.open = true; S.gatesOpen++;
    addScore("Gates", 200); unlockFeat(1);
    if (S.gatesOpen >= 3) unlockFeat(15);
    setMessage("The seal breaks. " + (S.m.gates.length - S.gatesOpen) + " sealed gate(s) remain.");
  }
  S.x = nx; S.y = ny; S.moves++;
  S.record.push([nx, ny]);
  const drain = S.diff.oilDrain * (meta.faction === "Dawn" ? 0.8 : 1) * (meta.ngPlus ? 1.2 : 1);
  S.oil = Math.max(0, S.oil - drain);
  onEnterCell();
  rivalTick(); wardenTick();
  reveal();
  if (S.x === S.m.exit[0] && S.y === S.m.exit[1]) return winDistrict();
  if (S.oil <= 0) return gameOver("Your lantern dies in the ash.");
  updateAll();
}
function onEnterCell() {
  const m = S.m;
  for (const k of m.keys) if (!k.taken && k.x === S.x && k.y === S.y) {
    k.taken = true; S.keysHeld++; addScore("Keys", 150); unlockFeat(0);
    setMessage("Ember key in hand — the sealed gate is ahead, and there is no way around it.");
  }
  const magnet = (meta.upgrades[5] || 0) > 0;
  for (const e of m.embers) if (!e.taken && Math.abs(e.x - S.x) + Math.abs(e.y - S.y) <= (magnet ? 2 : 0)) {
    e.taken = true; S.embersGot++; meta.bank++;
    addScore("Embers", 100 + (meta.faction === "Ash" ? 25 : 0));
    if (meta.bank >= 60) unlockFeat(22);
  }
  for (const f of m.flasks) if (!f.taken && f.x === S.x && f.y === S.y) {
    f.taken = true; S.oil = Math.min(S.oilMax, S.oil + 35); unlockFeat(9);
    setMessage("Oil flask — lantern refilled.");
  }
  for (const c of m.checkpoints) if (!c.lit && c.x === S.x && c.y === S.y) {
    c.lit = true; S.checkpoint = [c.x, c.y]; addScore("Checkpoints", 50); unlockFeat(10);
    setMessage("Checkpoint flag planted. You will respawn here.");
  }
  for (const p of m.portals) if (p.x === S.x && p.y === S.y && !S._portalLock) {
    const q = m.portals[p.pair];
    S.x = q.x; S.y = q.y; S._portalLock = true;
    if (!meta.upgrades[7]) S.oil = Math.max(0, S.oil - 4);
    unlockFeat(7); setMessage("Ink current — the portal spits you out elsewhere.");
    setTimeout(() => S._portalLock = false, 600);
  }
  for (const t of m.traps) if (t.x === S.x && t.y === S.y) {
    S.oil = Math.max(0, S.oil - 6);
    setMessage("Lava pool — oil sizzles away.");
  }
  if (S.weather === "Ember rain" && Math.random() < 0.1) { meta.bank++; addScore("Embers", 100); }
}
function rivalTick() {
  const sol = S.m.solution;
  for (const r of S.rivals) {
    if (r.finished) continue;
    const speed = S.diffName === "Tempest" ? 1.15 : S.diffName === "Calm" ? 0.7 : 0.92;
    r.acc = (r.acc || 0) + speed * (meta.ngPlus ? 1.2 : 1);
    while (r.acc >= 1 && r.idx < sol.length - 1) {
      r.acc -= 1; r.idx++;
      r.x = sol[r.idx][0]; r.y = sol[r.idx][1];
      r.trail.push([r.x, r.y]); if (r.trail.length > 220) r.trail.shift();
      if (Math.random() < 0.012 && Math.abs(r.x - S.x) + Math.abs(r.y - S.y) < 7) {
        S.m.traps.push({ x: S.x, y: S.y }); r.sabotage++;
        setMessage(r.name + " drops an ink trap at your feet!");
      }
      const e = S.m.embers.find(e2 => !e2.taken && e2.x === r.x && e2.y === r.y);
      if (e && Math.random() < 0.5) e.taken = true;
    }
    if (r.idx >= sol.length - 1 && !r.finished) {
      r.finished = true;
      setMessage(r.name + " reached the Dawn Gate first. Finish for pride and par.");
    }
  }
}
function wardenTick() {
  if (performance.now() / 1000 < S.stunUntil) return;
  const speed = S.diff.wardenSpeed * (S.weather === "Warden frenzy" ? 1.8 : 1) * (meta.ngPlus ? 1.25 : 1);
  S._wAcc = (S._wAcc || 0) + speed;
  if (S._wAcc < 1) return;
  S._wAcc -= 1;
  for (const wd of S.m.wardens) {
    const dist = Math.abs(wd.x - S.x) + Math.abs(wd.y - S.y);
    let target = null;
    if ((wd.type === "chaser" || wd.type === "stalker") && dist <= 6) target = [S.x, S.y];
    else if (wd.type === "patrol") target = dist <= 3 ? [S.x, S.y] : wd.home;
    if (wd.type === "stalker" && dist > 4 && dist <= 8 && Math.random() < 0.3) {
      const opts = neighbours(S.m, S.x, S.y, null);
      if (opts.length) { const c = opts[(Math.random() * opts.length) | 0]; wd.x = c[0]; wd.y = c[1]; }
    } else if (target && wd.type !== "sentry") {
      const path = bfsPath(S.m, wd.x, wd.y, target[0], target[1], null);
      if (path && path.length > 1) { wd.x = path[1][0]; wd.y = path[1][1]; }
    }
    if (wd.x === S.x && wd.y === S.y) catchPlayer(wd);
  }
  if (S.boss && S.boss.hp > 0) {
    const dist = Math.abs(S.boss.x - S.x) + Math.abs(S.boss.y - S.y);
    if (dist <= 5 && dist > 1) {
      const path = bfsPath(S.m, S.boss.x, S.boss.y, S.x, S.y, null);
      if (path && path.length > 1) { S.boss.x = path[1][0]; S.boss.y = path[1][1]; }
    }
    if (S.boss.x === S.x && S.boss.y === S.y) catchPlayer(S.boss);
  }
}
function catchPlayer(who) {
  if (S.grace > 0) return;
  if (S.shield) { S.shield = false; S.grace = 6; setMessage("Your ward shield shatters — you slip away."); return; }
  S.hearts--; S.damaged = true; S.grace = 6 + (meta.upgrades[3] || 0) * 3;
  unlockFeat(8);
  if (S.hearts <= 0) return gameOver("The wardens drag your chart into the ash.");
  S.x = S.checkpoint[0]; S.y = S.checkpoint[1];
  setMessage("Caught! You wake at your checkpoint, one heart lighter.");
  reveal();
}
function strikeBoss() {
  if (!S.boss || S.boss.hp <= 0) return;
  const range = 1 + (meta.upgrades[8] || 0);
  const dist = Math.abs(S.boss.x - S.x) + Math.abs(S.boss.y - S.y);
  if (dist > range) { setMessage("Too far to strike the Gatekeeper."); return; }
  S.boss.hp--; S.boss.phase = 4 - S.boss.hp;
  unlockFeat(18);
  if (S.boss.hp <= 0) {
    S.keysHeld++; addScore("Keys", 150);
    setMessage("Gatekeeper felled! Its boss key is yours.");
    banner(null);
  } else setMessage("Gatekeeper HP " + S.boss.hp + " — phase " + S.boss.phase + "!");
  updateAll();
}
function useItem(i) {
  if (S.over || S.inventory[i] <= 0) return;
  S.inventory[i]--;
  if (i === 0) { S.flareUntil = performance.now() / 1000 + 20; reveal(); setMessage("Flare! The fog recoils."); }
  if (i === 1) { S.shield = true; setMessage("Ward shield raised."); }
  if (i === 2) { S.keysHeld++; setMessage("Key shard hums — it will open a sealed gate."); }
  if (i === 3) { S.oil = Math.min(S.oilMax, S.oil + 40); S.stunUntil = performance.now() / 1000 + 8; setMessage("Oil bomb! Lantern full, wardens stunned."); }
  updateAll();
}
function craft(i) {
  const cost = RECIPES[i][2];
  if (meta.bank < cost) { toast("Need " + cost + " banked embers"); return; }
  meta.bank -= cost; S.inventory[i]++; S.crafted++;
  if (S.crafted >= 3) unlockFeat(26);
  saveMeta(); showOutfitter(); updateAll();
}
function hint() {
  if (S.over) return;
  if (S.oil < 8) { setMessage("Not enough oil for the red thread."); return; }
  S.oil -= 8; S.hintUsed = true;
  const blocked = new Set(S.m.gates.filter(g => !g.open).map(g => g.y * S.m.w + g.x));
  let target = null;
  if (S.keysHeld > 0) { const g = S.m.gates.find(g2 => !g2.open); target = g ? [g.x, g.y] : S.m.exit; }
  else {
    const k = S.m.keys.find(k2 => !k2.taken);
    target = k ? [k.x, k.y] : S.m.exit;
    if (k) blocked.delete(k.y * S.m.w + k.x);
  }
  S.hint = bfsPath(S.m, S.x, S.y, target[0], target[1],
    target === S.m.exit ? null : new Set([...blocked].filter(c => c !== target[1] * S.m.w + target[0])));
  setMessage("A thread of red ink runs toward the " +
    (target === S.m.exit ? "Dawn Gate" : S.keysHeld > 0 ? "sealed gate" : "ember key") + " (−8 oil).");
  updateAll();
}
function questMet(q) {
  if (q.type === "chart") return chartPct() >= 90;
  if (q.type === "race") return S.rivals.every(r => !r.finished);
  if (q.type === "embers") return S.embersGot >= S.m.cfg.embers;
  if (q.type === "par") return S.moves <= S.m.parMoves;
  if (q.type === "nodamage") return !S.damaged;
  if (q.type === "nothread") return !S.hintUsed;
  if (q.type === "swift") return S.seconds <= S.m.parSeconds * (1 + (meta.upgrades[2] || 0) * 0.15);
  if (q.type === "ghost") return !S.ghost || S.moves <= S.ghost.length;
  return false;
}
function winDistrict() {
  S.won = true; S.over = true; S.finalSeconds = Math.floor(S.seconds);
  addScore("Clear bonus", 500);
  addScore("Oil", Math.round(S.oil * 0.8));
  addScore("Par bonus", Math.max(0, Math.round((S.m.parMoves - S.moves) * 1.2)));
  const beatBoth = S.rivals.every(r => !r.finished);
  const beatOne = S.rivals.some(r => !r.finished);
  if (beatBoth) { addScore("Race bonus", 400); unlockFeat(24); }
  else if (beatOne) addScore("Race bonus", 200);
  if (beatOne) unlockFeat(23);
  unlockFeat(2);
  if (!S.damaged) unlockFeat(3);
  if (chartPct() >= 100) unlockFeat(5);
  if (S.embersGot >= S.m.cfg.embers) unlockFeat(6);
  if (S.diffName === "Tempest") unlockFeat(13);
  if (!S.hintUsed) unlockFeat(14);
  if (S.mode === "daily") unlockFeat(19);
  if (S.mode === "endless") unlockFeat(20);
  if (S.ghost && S.moves <= S.ghost.length) unlockFeat(28);
  let stars = 1 + (S.moves <= S.m.parMoves ? 1 : 0) + (!S.damaged || S.seconds <= S.m.parSeconds ? 1 : 0);
  if (stars === 3) unlockFeat(4);
  meta.stars[S.tier] = Math.max(meta.stars[S.tier] || 0, stars);
  if (!meta.ghosts[S.tier] || S.record.length < meta.ghosts[S.tier].length) meta.ghosts[S.tier] = S.record;
  if (S.tier === 11) { meta.cleared12 = true; unlockFeat(17); }
  if (Object.keys(meta.stars).length >= 6) unlockFeat(16);
  for (const q of S.quests) if (!q.done && questMet(q)) {
    q.done = true; S.questsDoneRun.push(q);
    meta.quests.push(q.id); meta.bank += q.reward;
    meta.reputation += 1 + (meta.upgrades[9] ? 1 : 0);
    addScore("Quests", q.reward * 25);
  }
  saveMeta(); banner(null);
  setMessage("The Dawn Gate opens. The chart is yours, cartographer.");
  showCleared(stars, beatBoth, beatOne);
  updateAll();
}
function gameOver(reason) {
  S.over = true; banner(null);
  showOverlay(`<div class="card"><h2>THE ASH TAKES THE CHART</h2>
    <p class="sub">${reason}</p>
    <p>District ${ROMAN[S.tier]} · ${S.m.cfg.name} — ${chartPct()}% charted · Score ${score()}</p>
    <div class="bigBtns"><button onclick="window.__restart()">Restart district (R)</button></div></div>`);
  updateAll();
}
function fmtTime(s) { return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); }
function totalStars() { return Object.values(meta.stars).reduce((a, b) => a + b, 0); }
function objectiveText() {
  if (S.won) return "The Dawn Gate is open · this district is charted";
  const sealed = S.m.gates.filter(g => !g.open).length;
  if (S.boss && S.boss.hp > 0 && sealed === 0) return "Strike the Gatekeeper with Space · then reach the Dawn Gate";
  if (sealed === 0) return "Every seal is open · reach the Dawn Gate";
  if (S.keysHeld > 0) return "Unseal the next gate with your ember key · " + sealed + " sealed gate to the Dawn Gate";
  return "Chart the ash · gate " + S.gatesOpen + "/" + S.m.gates.length + " open · find the next ember key · " + sealed + " sealed gate to the Dawn Gate";
}
function updateAll() {
  if (!S) return;
  $("districtName").textContent = "District " + ROMAN[S.tier] + " · " + S.m.cfg.name +
    (meta.ngPlus ? " · NG+" : "") + (S.mode !== "campaign" ? " · " + S.mode : "");
  $("objective").textContent = objectiveText();
  $("hudTime").textContent = fmtTime(S.finalSeconds ?? S.seconds);
  $("hudMoves").textContent = S.moves;
  $("hudScore").textContent = score();
  $("chartPct").textContent = chartPct() + "% charted";
  const you = playerProgress();
  $("raceYou").style.width = you + "%"; $("raceYouPct").textContent = you + "%";
  S.rivals.forEach((r, i) => {
    const p = r.finished ? 100 : rivalProgress(r);
    $(i === 0 ? "raceSable" : "raceVex").style.width = p + "%";
    $(i === 0 ? "raceSablePct" : "raceVexPct").textContent = p + "%";
  });
  $("raceNote").textContent = S.won ? "you won the race"
    : Math.abs(you - rivalProgress(S.rivals[0])) <= 3 ? "neck and neck"
    : you > rivalProgress(S.rivals[0]) ? "you lead" : "rivals ahead";
  $("parInfo").textContent = "par " + S.m.parMoves + " moves · " + fmtTime(S.m.parSeconds);
  $("oilBar").style.width = Math.max(0, 100 * S.oil / S.oilMax) + "%";
  $("oilNum").textContent = Math.round(S.oil);
  const hidden = S.m.keys.filter(k => !k.taken).length;
  $("statKeys").textContent = "🗝️ Keys " + S.keysHeld + " held · " + hidden + " hidden · Gates " +
    S.gatesOpen + "/" + S.m.gates.length + " open";
  $("statEmbers").textContent = "💎 Embers " + S.embersGot + " / " + S.m.cfg.embers + " (+100 each) · bank " + meta.bank;
  $("statHearts").textContent = "♥ Hearts " + S.hearts + " / " + S.heartsMax + " · " + S.diffName +
    (S.boss ? " · Gatekeeper " + Math.max(0, S.boss.hp) + " HP" : "") + (S.shield ? " · 🛡️ shield" : "");
  const parts = Object.entries(S.parts).filter(([, v]) => v > 0)
    .map(([k, v]) => k + " +" + v).join(" · ");
  $("scoreBreak").textContent = "Score " + score() +
    (parts ? " = (" + parts + ") ×" + scoreMul().toFixed(2) + " " + S.diffName + "·" + meta.faction : "");
  $("statMeta").textContent = "🏅 Feats " + meta.feats.length + "/30 · ⭐ " + totalStars() + "/36 stars · " +
    meta.faction + " faction · rep " + meta.reputation;
  $("questCount").textContent = meta.quests.length + "/48 done";
  $("questList").innerHTML = S.quests.map(q =>
    `<li class="${q.done ? "done" : ""}">${q.done ? "☑" : "☐"} ${q.label} +${q.reward} bank</li>`).join("");
  $("hotbar").innerHTML = RECIPES.map((r, i) =>
    `<div class="slot"><b>${i + 1} ${r[1]} ×${S.inventory[i]}</b>${r[0]}</div>`).join("");
  renderPickers();
  drawBoard(); drawChart();
}
function renderPickers() {
  $("factionRow").innerHTML = Object.keys(FACTIONS).map(f =>
    `<button class="${meta.faction === f ? "on" : ""}" data-faction="${f}" title="${FACTIONS[f].perk}">${f}</button>`).join("");
  $("diffRow").innerHTML = Object.keys(DIFFICULTIES).map(d =>
    `<button class="${S.diffName === d ? "on" : ""}" data-diff="${d}">${d}</button>`).join("");
  $("algoRow").innerHTML = ALGORITHMS.map((a, i) =>
    `<button class="${S.algo === i ? "on" : ""}" data-algo="${i}">${a}</button>`).join("");
  document.querySelectorAll("[data-faction]").forEach(b => b.onclick = () => {
    meta.faction = b.dataset.faction; unlockFeat(25); saveMeta();
    newRun(S.tier, { message: meta.faction + " faction sworn: " + FACTIONS[meta.faction].perk });
  });
  document.querySelectorAll("[data-diff]").forEach(b => b.onclick = () => newRun(S.tier, { diff: b.dataset.diff }));
  document.querySelectorAll("[data-algo]").forEach(b => b.onclick = () => {
    meta._algos = [...new Set([...(meta._algos || []), +b.dataset.algo])];
    if (meta._algos.length >= 3) unlockFeat(21);
    saveMeta(); newRun(S.tier, { algo: +b.dataset.algo });
  });
}
function cellSize() { return Math.min(856 / S.m.w, 700 / S.m.h); }
function drawBoard() {
  const m = S.m, cs = cellSize();
  const ox = (856 - cs * m.w) / 2, oy = (700 - cs * m.h) / 2;
  ctx.fillStyle = "#160a04"; ctx.fillRect(0, 0, 856, 700);
  const rand = rng(42);
  ctx.fillStyle = "rgba(255,150,60,.5)";
  for (let i = 0; i < 90; i++) ctx.fillRect(rand() * 856, rand() * 700, 2, 2);
  const r = fogRadius();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const k = y * m.w + x, px = ox + x * cs, py = oy + y * cs;
    const d = Math.hypot(x - S.x, y - S.y);
    if (!S.explored.has(k)) {
      const g = ctx.createRadialGradient(px + cs / 2, py + cs / 2, 2, px + cs / 2, py + cs / 2, cs);
      g.addColorStop(0, "#2a1408"); g.addColorStop(1, "#170a04");
      ctx.fillStyle = g; ctx.fillRect(px, py, cs, cs);
      continue;
    }
    ctx.fillStyle = d <= r ? "#e8cf9e" : "#b99a68";
    ctx.fillRect(px, py, cs, cs);
    ctx.fillStyle = "rgba(120,80,30,.18)";
    if ((x * 7 + y * 13) % 5 === 0) ctx.fillRect(px + cs * .2, py + cs * .6, cs * .5, 2);
  }
  const drawTrail = (trail, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.setLineDash([5, 5]); ctx.beginPath();
    trail.forEach(([x, y], i) => {
      const px = ox + (x + .5) * cs, py = oy + (y + .5) * cs;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    });
    ctx.stroke(); ctx.setLineDash([]);
  };
  drawTrail(S.rivals[0].trail, "rgba(57,208,216,.75)");
  drawTrail(S.rivals[1].trail, "rgba(199,146,255,.75)");
  if (S.hint) drawTrail(S.hint, "rgba(220,40,40,.9)");
  ctx.strokeStyle = "#4a2a10"; ctx.lineWidth = Math.max(2, cs / 9); ctx.lineCap = "round";
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!S.explored.has(y * m.w + x)) continue;
    const px = ox + x * cs, py = oy + y * cs, wbits = m.walls[y * m.w + x];
    ctx.beginPath();
    if (wbits & N) { ctx.moveTo(px, py); ctx.lineTo(px + cs, py); }
    if (wbits & E) { ctx.moveTo(px + cs, py); ctx.lineTo(px + cs, py + cs); }
    if (wbits & SB) { ctx.moveTo(px, py + cs); ctx.lineTo(px + cs, py + cs); }
    if (wbits & W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cs); }
    ctx.stroke();
  }
  const glyph = (x, y, text, size = .72) => {
    ctx.font = Math.round(cs * size) + "px serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, ox + (x + .5) * cs, oy + (y + .5) * cs + 1);
  };
  const seen = (x, y) => S.explored.has(y * m.w + x);
  for (const e of m.embers) if (!e.taken && seen(e.x, e.y)) glyph(e.x, e.y, "💎", .55);
  for (const f of m.flasks) if (!f.taken && seen(f.x, f.y)) glyph(f.x, f.y, "🔥", .6);
  for (const t of m.traps) if (seen(t.x, t.y)) glyph(t.x, t.y, "🕳️", .6);
  for (const c of m.checkpoints) if (seen(c.x, c.y)) glyph(c.x, c.y, "🚩", .62);
  for (const p of m.portals) if (seen(p.x, p.y)) glyph(p.x, p.y, "🌀", .7);
  for (const k of m.keys) if (!k.taken && seen(k.x, k.y)) glyph(k.x, k.y, "🗝️", .72);
  for (const g of m.gates) if (seen(g.x, g.y)) {
    ctx.fillStyle = g.open ? "rgba(120,90,40,.35)" : "#6d3a12";
    ctx.fillRect(ox + g.x * cs + 2, oy + g.y * cs + 2, cs - 4, cs - 4);
    if (!g.open) glyph(g.x, g.y, "🔒", .58);
    ctx.fillStyle = "#2b1408"; ctx.font = "bold 9px Georgia"; ctx.textAlign = "center";
    ctx.fillText("GATE", ox + (g.x + .5) * cs, oy + (g.y + 1) * cs - 3);
  }
  const ex = ox + (m.exit[0] + .5) * cs, ey = oy + (m.exit[1] + .5) * cs;
  const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, cs * 2.2);
  glow.addColorStop(0, "rgba(255,200,80,.95)"); glow.addColorStop(1, "rgba(255,160,40,0)");
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(ex, ey, cs * 2.2, 0, 7); ctx.fill();
  glyph(m.exit[0], m.exit[1], "🌅", .85);
  if (S.ghostOn && S.ghost && S.ghost[S.moves]) {
    ctx.globalAlpha = .45; glyph(S.ghost[S.moves][0], S.ghost[S.moves][1], "👻", .8); ctx.globalAlpha = 1;
  }
  for (const wd of m.wardens) if (seen(wd.x, wd.y))
    glyph(wd.x, wd.y, wd.type === "sentry" ? "👁️" : wd.type === "stalker" ? "🦇" : "👹", .8);
  if (S.boss && S.boss.hp > 0) {
    glyph(S.boss.x, S.boss.y, "👺", 1.15);
    ctx.fillStyle = "#300"; ctx.fillRect(ox + S.boss.x * cs, oy + S.boss.y * cs - 7, cs, 5);
    ctx.fillStyle = "#e33"; ctx.fillRect(ox + S.boss.x * cs, oy + S.boss.y * cs - 7, cs * S.boss.hp / 3, 5);
  }
  for (const r2 of S.rivals) {
    ctx.strokeStyle = r2.color; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ox + (r2.x + .5) * cs, oy + (r2.y + .5) * cs, cs * .42, 0, 7); ctx.stroke();
    glyph(r2.x, r2.y, r2.name === "Sable" ? "🧕" : "🧙", .78);
    ctx.fillStyle = r2.color; ctx.font = "bold 9px Georgia"; ctx.textAlign = "center";
    ctx.fillText(r2.name.toUpperCase(), ox + (r2.x + .5) * cs, oy + r2.y * cs - 3);
  }
  const px = ox + (S.x + .5) * cs, py = oy + (S.y + .5) * cs;
  const lg = ctx.createRadialGradient(px, py, 2, px, py, cs * r * .8);
  lg.addColorStop(0, "rgba(255,210,110,.35)"); lg.addColorStop(1, "rgba(255,180,60,0)");
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(px, py, cs * r * .8, 0, 7); ctx.fill();
  ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py, cs * .44, 0, 7); ctx.stroke();
  glyph(S.x, S.y, "🧑‍🎨", .85);
  const chip = (x, y, text, anchorEnd) => {
    ctx.font = "bold 11px Georgia";
    const w = ctx.measureText(text).width + 16;
    const cx = anchorEnd ? ox + (x + 1) * cs - w : ox + x * cs;
    const cy = y === 0 ? oy + 4 : oy + (y + 1) * cs - 20;
    ctx.fillStyle = "#241009"; ctx.strokeStyle = "#ffb347"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(cx, cy, w, 17, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffe9bd"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, cx + w / 2, cy + 9);
  };
  chip(m.start[0], m.start[1], "START", false);
  chip(m.exit[0], m.exit[1], "EXIT · DAWN GATE", true);
}
function drawChart() {
  const m = S.m, cw = 342, ch = 72;
  cctx.fillStyle = "#f9ecd0"; cctx.fillRect(0, 0, cw, ch);
  const cs = Math.min(cw / m.w, ch / m.h);
  const ox = (cw - cs * m.w) / 2, oy = (ch - cs * m.h) / 2;
  cctx.strokeStyle = "rgba(140,100,50,.25)"; cctx.lineWidth = 1;
  for (let x = 0; x <= m.w; x += 4) { cctx.beginPath(); cctx.moveTo(ox + x * cs, oy); cctx.lineTo(ox + x * cs, oy + m.h * cs); cctx.stroke(); }
  cctx.strokeStyle = "#4a2c10"; cctx.lineWidth = Math.max(1, cs / 6);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!S.charted.has(y * m.w + x)) continue;
    const px = ox + x * cs, py = oy + y * cs, wb = m.walls[y * m.w + x];
    cctx.beginPath();
    if (wb & N) { cctx.moveTo(px, py); cctx.lineTo(px + cs, py); }
    if (wb & E) { cctx.moveTo(px + cs, py); cctx.lineTo(px + cs, py + cs); }
    if (wb & SB) { cctx.moveTo(px, py + cs); cctx.lineTo(px + cs, py + cs); }
    if (wb & W) { cctx.moveTo(px, py); cctx.lineTo(px, py + cs); }
    cctx.stroke();
  }
  const dot = (x, y, color, r2 = 3) => {
    cctx.fillStyle = color; cctx.beginPath();
    cctx.arc(ox + (x + .5) * cs, oy + (y + .5) * cs, r2, 0, 7); cctx.fill();
  };
  dot(...m.start, "#0e7d86"); dot(...m.exit, "#e8a812", 4);
  for (const r of S.rivals) {
    cctx.strokeStyle = r.color; cctx.lineWidth = 1.6; cctx.setLineDash([3, 3]); cctx.beginPath();
    r.trail.forEach(([x, y], i) => i ? cctx.lineTo(ox + (x + .5) * cs, oy + (y + .5) * cs)
      : cctx.moveTo(ox + (x + .5) * cs, oy + (y + .5) * cs));
    cctx.stroke(); cctx.setLineDash([]);
    dot(r.x, r.y, r.color, 3.5);
  }
  dot(S.x, S.y, "#b33a1e", 4);
  cctx.fillStyle = "#7a3c08"; cctx.font = "bold 9px Georgia"; cctx.textAlign = "right";
  cctx.fillText("DAWN GATE", cw - 4, 10);
}
function showOverlay(html) { const o = $("overlay"); o.innerHTML = html; o.classList.remove("hidden"); }
function hideOverlay() { $("overlay").classList.add("hidden"); }
function showCleared(stars, beatBoth, beatOne) {
  const q = S.questsDoneRun.map(x => x.label + " (+" + x.reward + " bank)").join(" · ") || "none this run";
  showOverlay(`<div class="card"><h2>THE DAWN GATE OPENS</h2>
    <p class="sub">${S.m.cfg.name} — charted on ${S.diffName}. ${beatBoth ? "You beat Sable and Vex to the Dawn Gate (+400)." : beatOne ? "You beat one rival home (+200)." : "Your rivals beat you home this time."}</p>
    <p>Time ${fmtTime(S.finalSeconds)} · Moves ${S.moves} · Embers ${S.embersGot}/${S.m.cfg.embers} · Chart ${chartPct()}%</p>
    <p><b>Score ${score()}</b> · par ${S.m.parMoves} moves · ${fmtTime(S.m.parSeconds)}</p>
    <div class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)} <span style="font-size:18px">total ⭐ ${totalStars()}/36</span></div>
    <p>Quests done: ${q}</p>
    <p><i>Spend embers on upgrades and crafting, then chart the next district.</i></p>
    <div class="bigBtns"><button onclick="window.__outfitter()">⬆ Upgrades</button>
    <button onclick="window.__next()">${S.tier >= 11 ? (meta.ngPlus ? "NG+ District I →" : "Start NG+ →") : "Next district →"}</button></div></div>`);
}
function showOutfitter() {
  const cards = UPGRADES.map((u, i) => {
    const lv = meta.upgrades[i] || 0;
    return `<div class="upCard"><div class="ico">${u[0]}</div><h3>${u[1]}</h3>
      <div>${"●".repeat(lv)}${"○".repeat(u[2] - lv)} Lv ${lv}/${u[2]}</div><p>${u[4]}</p>
      <button ${lv >= u[2] ? "disabled" : ""} onclick="window.__buy(${i})">${lv >= u[2] ? "MAX" : "Buy · 💎 " + u[3]}</button></div>`;
  }).join("");
  const feats = FEATS.map((f, i) =>
    `<div class="feat ${meta.feats.includes(i) ? "" : "locked"}"><span class="ico">${FEAT_ICONS[i]}</span>${f}</div>`).join("");
  const craftBtns = RECIPES.map((r, i) =>
    `<button onclick="window.__craft(${i})">${r[1]} Craft ${r[0]} · 💎 ${r[2]} (have ${S.inventory[i]})</button>`).join("");
  showOverlay(`<div class="card"><h2>CARTOGRAPHER'S OUTFITTER</h2>
    <p class="sub">💎 Ember bank: <b>${meta.bank}</b> · ⭐ ${totalStars()}/36 stars · 🏅 Feats ${meta.feats.length}/30 · 📜 Quests ${meta.quests.length}/48 · ${meta.faction} faction rep ${meta.reputation}</p>
    <div class="cardGrid upGrid">${cards}</div>
    <h3>Crafting</h3><div class="craftRow">${craftBtns}</div>
    <h3>Feats</h3><div class="cardGrid featGrid">${feats}</div>
    <div class="bigBtns"><button onclick="window.__close()">Back to the ash</button></div></div>`);
}
function showEditor() {
  if (!S.editor) {
    const m = buildDistrict(2, 4242, 0);
    S.editor = { m, tool: "wall", msg: "Click a cell to toggle its east wall. Validate, then play." };
  }
  const ed = S.editor;
  showOverlay(`<div class="card"><h2>DISTRICT EDITOR</h2>
    <p class="sub">${ed.msg}</p>
    <canvas id="edCanvas" width="560" height="380" style="background:#f9ecd0;border-radius:10px;cursor:pointer"></canvas>
    <div class="editorBar">
      ${["wall","start","exit","key","gate"].map(t => `<button class="${ed.tool === t ? "on" : ""}" onclick="window.__edTool('${t}')">${t}</button>`).join("")}
      <button onclick="window.__edValidate()">Validate solvable</button>
      <button onclick="window.__edPlay()">▶ Play custom</button>
    </div>
    <input class="seed" id="edSeed" value="${edSeed(ed.m)}">
    <div class="bigBtns"><button onclick="window.__edLoad()">Load seed</button>
    <button onclick="window.__close()">Back to the ash</button></div></div>`);
  drawEditor();
  $("edCanvas").onclick = ev => {
    const rect = ev.target.getBoundingClientRect(), m = ed.m;
    const cs = Math.min(560 / m.w, 380 / m.h);
    const x = Math.floor((ev.clientX - rect.left - (560 - cs * m.w) / 2) / cs);
    const y = Math.floor((ev.clientY - rect.top - (380 - cs * m.h) / 2) / cs);
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return;
    if (ed.tool === "wall" && x < m.w - 1) {
      m.walls[y * m.w + x] ^= E; m.walls[y * m.w + x + 1] ^= W;
    } else if (ed.tool === "start") m.start = [x, y];
    else if (ed.tool === "exit") m.exit = [x, y];
    else if (ed.tool === "key") m.keys = [{ x, y, taken: false, gate: 0 }];
    else if (ed.tool === "gate") m.gates = [{ x, y, open: false }];
    m.solution = bfsPath(m, ...m.start, ...m.exit, null) || [[...m.start]];
    showEditor();
  };
}
function edSeed(m) {
  return btoa(JSON.stringify({ w: m.w, h: m.h, walls: m.walls, start: m.start, exit: m.exit,
    keys: m.keys.map(k => [k.x, k.y]), gates: m.gates.map(g => [g.x, g.y]) }));
}
function drawEditor() {
  const c = $("edCanvas"); if (!c) return;
  const g = c.getContext("2d"), m = S.editor.m;
  const cs = Math.min(560 / m.w, 380 / m.h), ox = (560 - cs * m.w) / 2, oy = (380 - cs * m.h) / 2;
  g.fillStyle = "#e8cf9e"; g.fillRect(ox, oy, cs * m.w, cs * m.h);
  g.strokeStyle = "#4a2a10"; g.lineWidth = 3;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const px = ox + x * cs, py = oy + y * cs, wb = m.walls[y * m.w + x];
    g.beginPath();
    if (wb & N) { g.moveTo(px, py); g.lineTo(px + cs, py); }
    if (wb & E) { g.moveTo(px + cs, py); g.lineTo(px + cs, py + cs); }
    if (wb & SB) { g.moveTo(px, py + cs); g.lineTo(px + cs, py + cs); }
    if (wb & W) { g.moveTo(px, py); g.lineTo(px, py + cs); }
    g.stroke();
  }
  g.font = Math.round(cs * .8) + "px serif"; g.textAlign = "center"; g.textBaseline = "middle";
  const put = (x, y, t) => g.fillText(t, ox + (x + .5) * cs, oy + (y + .5) * cs);
  put(...m.start, "🧑‍🎨"); put(...m.exit, "🌅");
  m.keys.forEach(k => put(k.x, k.y, "🗝️")); m.gates.forEach(gt => put(gt.x, gt.y, "🔒"));
}
window.__close = () => { S.editor = null; hideOverlay(); updateAll(); };
window.__outfitter = showOutfitter;
window.__restart = () => { hideOverlay(); newRun(S.tier, { mode: S.mode, seed: S.seed }); };
window.__next = () => {
  hideOverlay();
  if (S.tier >= 11) { meta.ngPlus = true; saveMeta(); newRun(0, { message: "NG+ — faster wardens, thicker fog, 1.5× score. Seasonal districts unlocked in Daily." }); }
  else newRun(S.tier + 1);
};
window.__buy = i => {
  const u = UPGRADES[i], lv = meta.upgrades[i] || 0;
  if (lv >= u[2] || meta.bank < u[3]) { toast("Not enough banked embers"); return; }
  meta.bank -= u[3]; meta.upgrades[i] = lv + 1; unlockFeat(11);
  if (Object.keys(meta.upgrades).length >= 10) unlockFeat(12);
  saveMeta(); showOutfitter(); updateAll();
};
window.__craft = craft;
window.__edTool = t => { S.editor.tool = t; showEditor(); };
window.__edValidate = () => {
  const m = S.editor.m, opt = optimalMoves(m);
  S.editor.msg = opt >= 0
    ? "✅ Solvable in " + opt + " moves. Exit sealed without the key: " + (optimalMoves(m, false) < 0 ? "yes" : "NO — add a gate on the path")
    : "❌ Not solvable — open a path or move the key before the gate.";
  showEditor();
};
window.__edPlay = () => {
  const m = S.editor.m;
  if (optimalMoves(m) < 0) { S.editor.msg = "❌ Validate first: this district is not solvable."; showEditor(); return; }
  m.cfg = DISTRICTS[2]; m.optimal = optimalMoves(m);
  m.parMoves = Math.round(m.optimal * 1.3); m.parSeconds = Math.round(m.parMoves * .8);
  m.embers = m.embers || []; m.flasks = []; m.traps = []; m.checkpoints = []; m.portals = []; m.wardens = [];
  m.solution = bfsPath(m, ...m.start, ...m.exit, null);
  hideOverlay();
  newRun(2, { custom: m, mode: "custom", message: "Custom district — Sable and Vex race your own maze." });
};
window.__edLoad = () => {
  try {
    const d = JSON.parse(atob($("edSeed").value.trim()));
    const m = S.editor.m;
    Object.assign(m, { w: d.w, h: d.h, walls: d.walls, start: d.start, exit: d.exit,
      keys: d.keys.map(([x, y]) => ({ x, y, taken: false, gate: 0 })),
      gates: d.gates.map(([x, y]) => ({ x, y, open: false })) });
    S.editor.msg = "Seed loaded. Validate before playing.";
  } catch { S.editor.msg = "❌ That seed string does not parse."; }
  showEditor();
};
$("btnHint").onclick = hint;
$("btnFeats").onclick = showOutfitter;
$("btnUpgrades").onclick = showOutfitter;
$("btnEditor").onclick = showEditor;
$("btnRestart").onclick = () => window.__restart();
$("btnNext").onclick = () => window.__next();
$("btnDaily").onclick = () => {
  const d = new Date(), seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const season = ["Winter","Spring","Summer","Autumn"][(d.getMonth() / 3) | 0];
  meta.season = season; saveMeta();
  newRun(5, { seed, mode: "daily", message: season + " seasonal district — daily seed " + seed + "." });
};
$("btnEndless").onclick = () => newRun(Math.min(11, 3 + ((Math.random() * 9) | 0)),
  { seed: (Math.random() * 1e9) | 0, mode: "endless" });
$("btnCampaign").onclick = () => newRun(0);
$("btnGhost").onclick = e => { S.ghostOn = !S.ghostOn; e.target.textContent = "Ghost: " + (S.ghostOn ? "on" : "off"); updateAll(); };
board.onclick = ev => {
  if (!S || S.over) return;
  const rect = board.getBoundingClientRect(), cs = cellSize();
  const ox = (856 - cs * S.m.w) / 2, oy = (700 - cs * S.m.h) / 2;
  const x = Math.floor((ev.clientX - rect.left - ox) / cs);
  const y = Math.floor((ev.clientY - rect.top - oy) / cs);
  const dx = x - S.x, dy = y - S.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) step(dx, dy);
  else setMessage("Step by step, cartographer — click a neighbouring cell. No auto-pathfinding.");
};
addEventListener("keydown", ev => {
  const k = ev.key.toLowerCase();
  if (k === "arrowup" || k === "w") step(0, -1);
  else if (k === "arrowdown" || k === "s") step(0, 1);
  else if (k === "arrowleft" || k === "a") step(-1, 0);
  else if (k === "arrowright" || k === "d") step(1, 0);
  else if (k === "h") hint();
  else if (k === "f" || k === "u") showOutfitter();
  else if (k === "e") showEditor();
  else if (k === " ") { ev.preventDefault(); strikeBoss(); }
  else if (k === "p") { S.paused = !S.paused; setMessage(S.paused ? "Paused." : "Chart on."); }
  else if (k === "r") window.__restart();
  else if (k === "n") window.__next();
  else if (["1","2","3","4"].includes(k)) useItem(+k - 1);
  else if (k === "escape") window.__close();
});
let audio = null;
function blip(freq) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = freq; g.gain.value = .04;
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .12);
  } catch {}
}
board.addEventListener("click", () => blip(520));
setInterval(() => {
  if (!S || S.over || S.paused || shotMode) return;
  S.seconds += 1;
  S.oil = Math.max(0, S.oil - S.diff.oilDrain * .35);
  if (S.grace > 0) S.grace--;
  if (S.seconds >= S.nextWeather && !S.weather) {
    S.weather = ["Ash storm", "Ember rain", "Warden frenzy"][(Math.random() * 3) | 0];
    S.weatherUntil = S.seconds + 14;
    banner("🌪️ " + S.weather.toUpperCase() + " — " +
      (S.weather === "Ash storm" ? "LANTERN SHRINKS" : S.weather === "Ember rain" ? "BONUS EMBERS FALL" : "WARDENS SPEED UP"));
    if (S.weather === "Ash storm") unlockFeat(27);
    reveal();
  }
  if (S.weather && S.seconds >= S.weatherUntil) {
    S.weather = null; S.nextWeather = S.seconds + 50 + Math.random() * 40;
    banner(S.boss && S.boss.hp > 0 ? "⚠️ THE GATEKEEPER STIRS — STRIKE WITH SPACE!" : null);
    reveal();
  }
  if (S.oil <= 0) return gameOver("Your lantern dies in the ash.");
  updateAll();
}, 1000);

// ---- deterministic screenshot staging (real solver walks, consistent state) ----
function walkSolution(fraction, rivalFraction) {
  const sol = S.m.solution;
  const target = Math.floor((sol.length - 1) * fraction);
  for (let i = 1; i <= target; i++) {
    const [x, y] = sol[i];
    const gate = gateAt(x, y);
    if (gate && !gate.open) {
      const key = S.m.keys.find(k => !k.taken);
      if (key) {
        const blocked = new Set(S.m.gates.filter(g => !g.open).map(g => g.y * S.m.w + g.x));
        const toKey = bfsPath(S.m, S.x, S.y, key.x, key.y, blocked);
        if (toKey) for (const [kx, ky] of toKey.slice(1)) { S.x = kx; S.y = ky; S.moves++; onEnterCell(); reveal(); }
        const back = bfsPath(S.m, S.x, S.y, sol[i - 1][0], sol[i - 1][1], blocked);
        if (back) for (const [kx, ky] of back.slice(1)) { S.x = kx; S.y = ky; S.moves++; onEnterCell(); reveal(); }
      }
      if (S.keysHeld > 0) { S.keysHeld--; gate.open = true; S.gatesOpen++; addScore("Gates", 200); }
    }
    S.x = x; S.y = y; S.moves++;
    S.record.push([x, y]);
    onEnterCell(); reveal();
  }
  for (const r of S.rivals) {
    r.idx = Math.floor((sol.length - 1) * rivalFraction);
    r.x = sol[r.idx][0]; r.y = sol[r.idx][1];
    r.trail = sol.slice(Math.max(0, r.idx - 90), r.idx + 1).map(c => [...c]);
  }
  S.seconds = Math.round(S.moves * 0.82);
  S.oil = Math.max(24, S.oilMax - S.moves * S.diff.oilDrain * .8);
}
function stageShot(n) {
  meta.bank = 34; meta.faction = "Ash"; meta.reputation = 9;
  meta.feats = [0,1,2,3,4,6,7,8,9,10,11,14,23,25];
  meta.quests = ["0:chart","0:race","0:embers","1:par","1:nodamage","3:chart","3:race"];
  meta.upgrades = { 0: 1, 2: 1 };
  meta.stars = { 0: 3, 1: 3, 2: 3 };
  if (n === 1) {
    newRun(6);
    walkSolution(0.62, 0.60);
    S.rivals[1].idx = Math.floor(S.m.solution.length * 0.57);
    const c = S.m.solution[S.rivals[1].idx];
    S.rivals[1].x = c[0]; S.rivals[1].y = c[1];
    S.rivals[1].trail = S.m.solution.slice(Math.max(0, S.rivals[1].idx - 90), S.rivals[1].idx + 1).map(v => [...v]);
    hint();
    setMessage("Sable and Vex are close — the red thread runs to the sealed gate. Race them!");
  } else if (n === 2) {
    newRun(2);
    walkSolution(1, 0.99);
    S.rivals.forEach(r => r.finished = false);
    winDistrict();
    showOutfitter();
  } else if (n === 3) {
    newRun(11);
    walkSolution(0.58, 0.55);
    S.rivals[1].idx = Math.floor(S.m.solution.length * 0.56);
    const c = S.m.solution[S.rivals[1].idx];
    S.rivals[1].x = c[0]; S.rivals[1].y = c[1];
    S.rivals[1].trail = S.m.solution.slice(Math.max(0, S.rivals[1].idx - 90), S.rivals[1].idx + 1).map(v => [...v]);
    if (S.boss) { S.boss.x = Math.min(S.m.w - 1, S.x + 2); S.boss.y = S.y; S.boss.hp = 2; }
    S.weather = "Ash storm"; reveal();
    banner("🌪️ ASH STORM — LANTERN SHRINKS · 9s");
    setMessage("Ash storm! The Gatekeeper stirs — strike it with Space, or break its line of sight!");
  } else if (n === 4) {
    newRun(2);
    walkSolution(1, 0.99);
    S.rivals.forEach(r => r.finished = false);
    winDistrict();
  }
  updateAll();
}
if (shotMode) stageShot(+shotMode);
else newRun(0);
