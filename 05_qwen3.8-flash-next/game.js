/* ============================================================
   Cyber Defense TD - 2.5D 俯視角資安機房塔防
   index.html + style.css + game.js (傳統 script，無 module)
   效能守則：鎖定 1x DPR、粒子/子彈/敵人一律不使用 shadowBlur，
             光暈使用開場預先烘焙的 glow sprite 或雙層描邊。
   ============================================================ */
'use strict';
(function () {

/* ================= DOM ================= */
const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
/* 鎖定 1x DPR：畫布內部尺寸固定為 960x540，不依 devicePixelRatio 放大 */
canvas.width = 960; canvas.height = 540;

const stage = $('stage');
const menuEl = $('menu');
const resultEl = $('result'), resultTitle = $('resultTitle'), resultDesc = $('resultDesc');
const uiGold = $('uiGold'), uiLives = $('uiLives'), uiWave = $('uiWave');
const btnEarly = $('btnEarly'), btnSpeed = $('btnSpeed'), btnPause = $('btnPause'),
      btnMute = $('btnMute'), btnBack = $('btnBack');
const buildPanel = $('buildPanel'), btnBuildClose = $('btnBuildClose');
const towerPanel = $('towerPanel'), towerName = $('towerName'), towerLv = $('towerLv'),
      towerStat = $('towerStat'), btnUpgrade = $('btnUpgrade'), btnSell = $('btnSell'),
      btnTowerClose = $('btnTowerClose');
const btnEmp = $('btnEmp'), empCdMask = $('empCdMask'), empCdText = $('empCdText');

/* ================= 等視(2.5D)常數 ================= */
const TW = 64, TH = 32;           // 格寬/格高（菱形）
const OX = 480, OY = 88;          // 原點
const GW = 12, GH = 12;           // 網格尺寸
const isoX = (gx, gy) => OX + (gx - gy) * TW / 2;
const isoY = (gx, gy) => OY + (gx + gy) * TH / 2;
function unIso(px, py) {
  const a = (px - OX) / (TW / 2), b = (py - OY) / (TH / 2);
  return [(b + a) / 2, (b - a) / 2];
}

/* ================= 工具 ================= */
function rr(x, y, w, h, r) { // path only
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ell(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
}
function sAng(fx, fy, tx, ty) { // 網格座標系方向 → 螢幕角度
  const dx = tx - fx, dy = ty - fy;
  return Math.atan2((dx + dy) * TH / 2, (dx - dy) * TW / 2);
}
function angLerp(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
function diamondPath(cx, cy, hw, hh) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}
/* 立體薄板：菱形頂面 + 兩個前側面（假光源：左上） */
function isoPlate(cx, cy, hw, hh, ht, topC, lC, rC, strokeC) {
  if (ht > 0) {
    ctx.fillStyle = rC;
    ctx.beginPath();
    ctx.moveTo(cx + hw, cy - ht); ctx.lineTo(cx, cy + hh - ht);
    ctx.lineTo(cx, cy + hh); ctx.lineTo(cx + hw, cy);
    ctx.closePath(); ctx.fill();
    // 左前側面
    ctx.fillStyle = lC;
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy - ht); ctx.lineTo(cx, cy + hh - ht);
    ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
    ctx.closePath(); ctx.fill();
  }
  diamondPath(cx, cy - ht, hw, hh);
  ctx.fillStyle = topC; ctx.fill();
  if (strokeC) { ctx.strokeStyle = strokeC; ctx.lineWidth = 1; ctx.stroke(); }
}
/* 立方體（伺服器等） */
function isoBox(cx, cy, hw, hh, ht, topC, lC, rC) {
  ctx.fillStyle = rC;
  ctx.beginPath();
  ctx.moveTo(cx + hw, cy - ht); ctx.lineTo(cx, cy + hh - ht);
  ctx.lineTo(cx, cy + hh); ctx.lineTo(cx + hw, cy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = lC;
  ctx.beginPath();
  ctx.moveTo(cx - hw, cy - ht); ctx.lineTo(cx, cy + hh - ht);
  ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy);
  ctx.closePath(); ctx.fill();
  diamondPath(cx, cy - ht, hw, hh);
  ctx.fillStyle = topC; ctx.fill();
}

/* ================= 預烤光暈貼圖（開場一次性，之後只 drawImage） ================= */
function makeGlow(r, g, b, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g2 = c.getContext('2d');
  const gr = g2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  const rgb = r + ',' + g + ',' + b;
  gr.addColorStop(0, 'rgba(' + rgb + ',1)');
  gr.addColorStop(0.4, 'rgba(' + rgb + ',0.45)');
  gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g2.fillStyle = gr;
  g2.fillRect(0, 0, size, size);
  return c;
}
const GL = {
  cyan: makeGlow(64, 240, 230, 96),
  orange: makeGlow(255, 150, 60, 96),
  purple: makeGlow(178, 110, 255, 96),
  ice: makeGlow(120, 205, 255, 96),
  white: makeGlow(255, 255, 255, 64),
  red: makeGlow(255, 70, 70, 96)
};
function glow(sp, cx, cy, s, a) {
  ctx.globalAlpha = a;
  ctx.drawImage(sp, cx - s / 2, cy - s / 2, s, s);
  ctx.globalAlpha = 1;
}

/* ================= Web Audio 合成音效 ================= */
let AC = null, noiseBuf = null, muted = false;
function ac() {
  if (!AC) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    AC = new Ctor();
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.5, AC.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function beep(f0, f1, dur, type, vol) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur);
}
function boom(vol, dur, cut) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const s = c.createBufferSource(); s.buffer = noiseBuf;
  const f = c.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(cut || 900, c.currentTime);
  f.frequency.exponentialRampToValueAtTime(80, c.currentTime + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  s.connect(f); f.connect(g); g.connect(c.destination);
  s.start(); s.stop(c.currentTime + dur);
}
const _lastFx = {};
function fx(name, gapMs, fn) {
  const t = performance.now();
  if ((_lastFx[name] || -1e9) + gapMs > t) return;
  _lastFx[name] = t; fn();
}
const sfx = {
  laser: () => fx('laser', 45, () => beep(1500, 420, 0.07, 'square', 0.04)),
  missile: () => fx('msl', 90, () => beep(240, 90, 0.16, 'sawtooth', 0.06)),
  explode: () => fx('exp', 60, () => boom(0.22, 0.32, 1200)),
  kill: () => fx('kill', 70, () => beep(680, 160, 0.1, 'triangle', 0.06)),
  place: () => { beep(420, 840, 0.09, 'square', 0.07); beep(840, 1200, 0.07, 'square', 0.04); },
  upg: () => { beep(500, 900, 0.1, 'square', 0.07); setTimeout(() => beep(900, 1400, 0.12, 'square', 0.06), 80); },
  sell: () => beep(900, 250, 0.16, 'triangle', 0.08),
  deny: () => beep(180, 120, 0.14, 'sawtooth', 0.06),
  leak: () => { beep(300, 120, 0.25, 'sawtooth', 0.1); },
  wave: () => beep(320, 520, 0.18, 'square', 0.05),
  boss: () => { beep(90, 45, 0.7, 'sawtooth', 0.16); boom(0.25, 0.6, 400); },
  emp: () => { beep(2200, 40, 0.5, 'sawtooth', 0.14); boom(0.3, 0.5, 2400); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, f, 0.18, 'triangle', 0.09), i * 130)),
  lose: () => [400, 330, 260, 180].forEach((f, i) => setTimeout(() => beep(f, f * 0.85, 0.24, 'sawtooth', 0.09), i * 170))
};

/* ================= 地圖 ================= */
/* grid 值：0=可建 1=路徑 2=装饰(不可建) */
const MAP_DEFS = [
  { // 地圖一：經典 S 型機房通道（單入口）
    name: 'S 型機房通道',
    entries: [[[-1, 1], [8, 1], [8, 4], [3, 4], [3, 8], [8, 8], [8, 10], [12, 10]]],
    blocked: [[1, 9], [10, 3], [10, 9], [1, 6]]
  },
  { // 地圖二：雙入口匯流
    name: '雙入口匯流機房',
    entries: [
      [[-1, 2], [4, 2], [4, 6], [8, 6], [8, 10], [12, 10]],
      [[-1, 9], [2, 9], [2, 6], [4, 6], [8, 6], [8, 10], [12, 10]]
    ],
    blocked: [[1, 5], [10, 2], [7, 1], [10, 7]]
  }
];

/* ================= 防禦塔資料 ================= */
const TOWERS = {
  fw: {
    name: '防火牆塔', color: '#5ec8ff', key: 'fw',
    cost: [70, 90, 140], range: [2.3, 2.6, 2.9],
    dps: [10, 17, 26], slow: [0.40, 0.50, 0.58],
    stat: i => '持續 DPS ' + TOWERS.fw.dps[i] + ' ・ 減速 ' + Math.round(TOWERS.fw.slow[i] * 100) + '% ・ 射程 ' + TOWERS.fw.range[i]
  },
  waf: {
    name: 'WAF 雷射塔', color: '#2ff3e0', key: 'waf',
    cost: [100, 120, 180], range: [3.0, 3.3, 3.7],
    dmg: [12, 21, 34], rate: [4, 5, 6.2], crit: [0.30, 0.38, 0.45],
    stat: i => '傷害 ' + TOWERS.waf.dmg[i] + ' ・ 射速 ' + TOWERS.waf.rate[i] + '/秒 ・ 暴擊 ' + Math.round(TOWERS.waf.crit[i] * 100) + '%(x2.5)'
  },
  edr: {
    name: 'EDR 飛彈塔', color: '#ff8b3d', key: 'edr',
    cost: [140, 170, 240], range: [4.2, 4.7, 5.2],
    dmg: [32, 52, 80], rate: [0.75, 0.85, 0.95], splash: [1.2, 1.35, 1.5],
    stat: i => '傷害 ' + TOWERS.edr.dmg[i] + ' ・ 射速 ' + TOWERS.edr.rate[i] + '/秒 ・ 爆炸範圍 ' + TOWERS.edr.splash[i]
  },
  siem: {
    name: 'SIEM 雷達塔', color: '#b06bff', key: 'siem',
    cost: [110, 130, 190], range: [2.6, 3.0, 3.4],
    buff: [0.20, 0.30, 0.40],
    stat: i => '光環攻速 +' + Math.round(TOWERS.siem.buff[i] * 100) + '% ・ 反隱形掃描 ・ 範圍 ' + TOWERS.siem.range[i]
  }
};

/* ================= 敵人資料 ================= */
const ETYPES = {
  crawler: {
    name: '爬蟲小兵', hp: w => 26 + w * 12, speed: 2.3, armor: () => 0,
    gold: w => 6 + (w >> 1), dmg: 1, r: 13, body: '#59d94c', dark: '#2e7d27'
  },
  ransom: {
    name: '勒索病毒', hp: w => 150 + w * 75, speed: 0.85, armor: w => 4 + Math.floor(w / 3),
    gold: () => 20, dmg: 2, r: 18, body: '#d84a4a', dark: '#7c2020'
  },
  zeroday: {
    name: '0-Day 隱形怪', hp: w => 80 + w * 34, speed: 1.5, armor: () => 2,
    gold: () => 15, dmg: 1, r: 14, body: '#aef4ff', dark: '#4aa8bd', invis: true
  },
  boss: {
    name: 'APT 魔王', hp: w => (w === 5 ? 1000 + (state.mapIdx || 0) * 200 : 3000 + (state.mapIdx || 0 * 0) * 600),
    speed: 0.6, armor: () => 12, gold: w => (w === 5 ? 150 : 300), dmg: 5, r: 30,
    body: '#7b3fbf', dark: '#3c1f63', boss: true
  }
};

/* ================= 全域狀態 ================= */
const EMP_CD = 30, EMP_DMG = 200, EMP_FREEZE = 3;
const state = {
  phase: 'idle',           // idle | countdown | wave | won | lost
  mapIdx: 0,
  grid: [], pathCells: [], arrows: [], entries: [],
  towers: [], towerAt: {},
  enemies: [], missiles: [], beams: [], parts: [], texts: [], rings: [],
  gold: 0, lives: 0,
  waveIdx: 0, countdown: 0, waveT: 0, spawnQ: [],
  timeScale: 1, paused: false,
  empCd: 0, empFlash: 0, shake: 0, banner: null,
  sel: null,               // {type:'build'|'tower', cx,cy, tower?}
  hover: null
};

/* ================= 建圖 ================= */
function buildMap(idx) {
  const def = MAP_DEFS[idx];
  const grid = [];
  for (let y = 0; y < GH; y++) { grid.push(new Array(GW).fill(0)); }
  const entries = [];
  def.entries.forEach(wpList => {
    const pts = wpList.map(p => ({ x: p[0] + 0.5, y: p[1] + 0.5 }));
    // 標記路徑格
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(1, Math.ceil(d * 8));
      for (let k = 0; k <= n; k++) {
        const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
        const cx = Math.floor(x), cy = Math.floor(y);
        if (cx >= 0 && cx < GW && cy >= 0 && cy < GH) grid[cy][cx] = 1;
      }
    }
    // 弧長參數
    const seg = [], cum = [0];
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      seg.push(d); total += d; cum.push(total);
    }
    entries.push({ pts, seg, cum, total });
  });
  def.blocked.forEach(b => { grid[b[1]][b[0]] = 2; });
  // 路徑方向箭頭（每 1.7 格一個）
  const arrows = [];
  entries.forEach(e => {
    for (let d = 1.2; d < e.total - 0.6; d += 1.7) {
      const p = posAtEntry(e, d), q = posAtEntry(e, Math.min(d + 0.3, e.total));
      arrows.push({ x: p.x, y: p.y, a: sAng(p.x, p.y, q.x, q.y) });
    }
  });
  // 進出格子標記
  let first = null, last = null;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    if (grid[y][x] === 1) { if (!first) first = [x, y]; last = [x, y]; }
  }
  // 以入口附近/出口附近為準：直接用第一條 entry 的第一个/最後一個在格內節點
  const e0 = entries[0].pts;
  first = null; last = null;
  for (const p of e0) {
    const cx = Math.floor(p.x), cy = Math.floor(p.y);
    if (cx >= 0 && cx < GW && cy >= 0 && cy < GH) { if (!first) first = [cx, cy]; last = [cx, cy]; }
  }
  return { grid, entries, arrows, first, last, name: def.name };
}
function posAtEntry(E, d) {
  if (d <= 0) return E.pts[0];
  if (d >= E.total) return E.pts[E.pts.length - 1];
  let i = 0;
  while (E.cum[i + 1] < d) i++;
  const t = (d - E.cum[i]) / E.seg[i];
  const a = E.pts[i], b = E.pts[i + 1];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/* ================= 波次 ================= */
function buildWaveGroups(w) {
  const two = MAP_DEFS[state.mapIdx].entries.length > 1;
  const g = [];
  g.push({ type: 'crawler', count: 6 + w * 2, gap: 0.55, delay: 0, entry: 0 });
  if (w >= 3) g.push({ type: 'ransom', count: 2 + Math.floor(w / 2), gap: 1.4, delay: 2, entry: two ? 1 : 0 });
  if (w >= 4) g.push({ type: 'zeroday', count: 2 + Math.floor(w / 3), gap: 1.1, delay: 4, entry: 0 });
  if (w === 5 || w === 10) g.push({ type: 'boss', count: 1, gap: 0, delay: 2.5, entry: two ? 1 : 0 });
  if (w >= 6) g.push({ type: 'zeroday', count: Math.floor(w / 3), gap: 1.2, delay: 8, entry: two ? 1 : 0 });
  if (w === 10) g.push({ type: 'crawler', count: 22, gap: 0.3, delay: 5, entry: two ? 1 : 0 });
  return g;
}
function startWave() {
  const w = state.waveIdx + 1;
  state.spawnQ = [];
  buildWaveGroups(w).forEach(gr => {
    const ent = gr.entry % state.entries.length;
    for (let i = 0; i < gr.count; i++) state.spawnQ.push({ t: gr.delay + i * gr.gap, type: gr.type, entry: ent });
  });
  state.spawnQ.sort((a, b) => a.t - b.t);
  state.waveT = 0;
  state.phase = 'wave';
  sfx.wave();
  if (w === 5 || w === 10) { state.banner = { txt: '⚠ 第 ' + w + ' 波：巨型 APT 魔王入侵！', t: 2.6 }; }
  else state.banner = { txt: '⚡ 第 ' + w + ' 波入侵開始', t: 1.6 };
  updateHUD();
}

/* ================= 生命週期 ================= */
function startGame(mapIdx) {
  state.mapIdx = mapIdx;
  const m = buildMap(mapIdx);
  state.grid = m.grid; state.entries = m.entries; state.arrows = m.arrows;
  state.mapFirst = m.first; state.mapLast = m.last;
  state.towers = []; state.towerAt = {};
  state.enemies = []; state.missiles = []; state.beams = [];
  state.parts = []; state.texts = []; state.rings = [];
  state.gold = 320; state.lives = 20;
  state.waveIdx = 0; state.countdown = 8;
  state.spawnQ = []; state.timeScale = 1; state.paused = false;
  state.empCd = 0; state.empFlash = 0; state.shake = 0; state.banner = null;
  state.sel = null;
  btnSpeed.textContent = '1x'; btnSpeed.classList.remove('on');
  btnPause.textContent = '⏸'; btnPause.classList.remove('on');
  state.phase = 'countdown';
  menuEl.style.display = 'none';
  resultEl.style.display = 'none';
  closePanels();
  updateHUD();
}
function showResult(win) {
  resultEl.style.display = 'flex';
  resultEl.classList.toggle('win', win);
  resultEl.classList.toggle('lose', !win);
  resultTitle.textContent = win ? '🛡️ 防禦成功！' : '💥 資料中心淪陷';
  resultDesc.textContent = win
    ? '地圖「' + MAP_DEFS[state.mapIdx].name + '」10 波攻擊全數抵禦，資安長非你莫屬！'
    : '異端流量攻入了核心機房… 重整旗鼓，再次部署防禦線！';
  state.phase = win ? 'won' : 'lost';
  closePanels();
  win ? sfx.win() : sfx.lose();
}
function updateHUD() {
  uiGold.textContent = state.gold;
  uiLives.textContent = state.lives;
  uiWave.textContent = Math.min(state.waveIdx + 1, 10) + '/10';
  refreshAffordable();
}

/* ================= 戰鬥 ================= */
function towerVal(t, key) { return TOWERS[t.type][key][t.lv]; }
function spawnEnemy(type, entry) {
  const def = ETYPES[type], w = state.waveIdx + 1;
  const hp = def.hp(w);
  state.enemies.push({
    type, def, wave: w,
    hp, maxHp: hp, armor: def.armor(w), gold: def.gold(w), dmg: def.dmg,
    speed: def.speed, entry, dist: 0,
    x: state.entries[entry].pts[0].x, y: state.entries[entry].pts[0].y,
    freezeT: 0, slowT: 0, slowF: 0, flash: 0, frost: 0, revealed: false,
    dead: false, wob: Math.random() * 7
  });
}
function hurt(e, raw, silent) {
  if (e.dead) return;
  const a = Math.max(1, raw - e.armor);
  e.hp -= a;
  if (!silent) e.flash = 0.12;
  if (e.hp <= 0) {
    e.dead = true;
    state.gold += e.gold;
    addText(e.x, e.y, '+$' + e.gold, '#ffd35c');
    burst(e.x, e.y, e.def.body, e.def.boss ? 22 : 8);
    if (e.def.boss) {
      state.shake = 0.45; sfx.explode();
      state.rings.push({ x: e.x, y: e.y, t: 0, ttl: 0.6, r: 3.2, c: '255,120,255' });
      state.banner = { txt: '🎯 APT 魔王已清除！', t: 1.6 };
    } else sfx.kill();
    updateHUD();
  }
}
function findTarget(t, range) {
  let best = null, bd = -1;
  const cx = t.gx + 0.5, cy = t.gy + 0.5, r2 = range * range;
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.def.invis && !e.revealed) continue;
    const dx = e.x - cx, dy = e.y - cy;
    if (dx * dx + dy * dy <= r2 && e.dist > bd) { bd = e.dist; best = e; }
  }
  return best;
}
function fireTower(t, dt) {
  const d = TOWERS[t.type];
  if (t.type === 'siem') { t.spin += dt * 1.9; return; }
  t.cd -= dt * (t.bmult || 1);
  const tgt = findTarget(t, towerVal(t, 'range'));
  if (tgt) t.angle = angLerp(t.angle, sAng(t.gx + 0.5, t.gy + 0.5, tgt.x, tgt.y), Math.min(1, dt * 14));
  if (t.type === 'fw') {
    t.pulse = (t.pulse || 0) + dt * 2.4;
    const r2 = towerVal(t, 'range') * towerVal(t, 'range');
    for (const e of state.enemies) {
      if (e.dead) continue;
      const dx = e.x - (t.gx + 0.5), dy = e.y - (t.gy + 0.5);
      if (dx * dx + dy * dy <= r2) {
        const dps = towerVal(t, 'dps');
        hurt(e, Math.max(dps * 0.25, dps - e.armor) * dt, true);
        e.slowT = 0.55; e.slowF = Math.max(e.slowF, towerVal(t, 'slow'));
        e.frost = 0.25;
        if (Math.random() < dt * 2.2) addPart(e.x, e.y, '#9fdcff', 1.2, 0.5);
      }
    }
    return;
  }
  if (!tgt || t.cd > 0) return;
  t.cd = 1 / towerVal(t, 'rate');
  const px = isoX(t.gx + 0.5, t.gy + 0.5), py = isoY(t.gx + 0.5, t.gy + 0.5) - 10 - t.lv * 2;
  if (t.type === 'waf') {
    const crit = Math.random() < TOWERS.waf.crit[t.lv];
    const dmg = TOWERS.waf.dmg[t.lv] * (crit ? 2.5 : 1);
    hurt(tgt, dmg);
    if (crit) addText(tgt.x, tgt.y, '暴擊!', '#ffe14d');
    state.beams.push({
      x1: px + Math.cos(t.angle) * 18, y1: py + Math.sin(t.angle) * 18,
      x2: isoX(tgt.x, tgt.y), y2: isoY(tgt.x, tgt.y) - 8, t: 0, ttl: 0.1, c: '80,245,230'
    });
    t.muzzle = 0.07;
    sfx.laser();
  } else if (t.type === 'edr') {
    state.missiles.push({
      x: t.gx + 0.5, y: t.gy + 0.5, z: 14, target: tgt,
      lx: tgt.x, ly: tgt.y, spd: 6.5,
      dmg: TOWERS.edr.dmg[t.lv], splash: TOWERS.edr.splash[t.lv], angle: t.angle
    });
    sfx.missile();
  }
}
function explodeAt(x, y, r, dmg) {
  state.rings.push({ x, y, t: 0, ttl: 0.4, r, c: '255,160,60' });
  burst(x, y, '#ffb45c', 10);
  state.shake = Math.max(state.shake, 0.12);
  sfx.explode();
  const r2 = r * r;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const dx = e.x - x, dy = e.y - y;
    if (dx * dx + dy * dy <= r2) hurt(e, dmg);
  }
}
function fireEMP() {
  if (state.phase === 'idle' || state.phase === 'won' || state.phase === 'lost') return;
  if (state.empCd > 0) { sfx.deny(); return; }
  state.empCd = EMP_CD;
  state.empFlash = 0.5;
  state.rings.push({ x: 6, y: 6, t: 0, ttl: 0.8, r: 10, c: '120,220,255' });
  for (const e of state.enemies) {
    if (e.dead) continue;
    e.freezeT = EMP_FREEZE;
    hurt(e, EMP_DMG, true);
  }
  state.banner = { txt: '⚡ EMP 全網冷凍炸彈！', t: 1.4 };
  state.shake = 0.3;
  sfx.emp();
}

/* ================= 更新 ================= */
function update(dt) {
  /* 波次管理 */
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    if (state.countdown <= 0) startWave();
  }
  if (state.phase === 'wave') {
    state.waveT += dt;
    while (state.spawnQ.length && state.spawnQ[0].t <= state.waveT) {
      const s = state.spawnQ.shift();
      spawnEnemy(s.type, s.entry);
      if (s.type === 'boss') { sfx.boss(); state.shake = 0.3; }
    }
  }
  /* SIEM 反隱形 + 攻速光環 */
  for (const t of state.towers) if (t.type === 'siem') t.buffed = [];
  for (const e of state.enemies) e.revealed = false;
  for (const s of state.towers) {
    if (s.type !== 'siem') continue;
    const r2 = towerVal(s, 'range') * towerVal(s, 'range');
    for (const e of state.enemies) {
      const dx = e.x - (s.gx + 0.5), dy = e.y - (s.gy + 0.5);
      if (dx * dx + dy * dy <= r2) e.revealed = true;
    }
    for (const t of state.towers) {
      if (t === s || t.type === 'siem') continue;
      const dx = t.gx - s.gx, dy = t.gy - s.gy;
      if (dx * dx + dy * dy <= r2) { t.bmult = Math.min(1.9, (t.bmult || 1) + TOWERS.siem.buff[s.lv]); s.buffed.push(t); }
    }
  }
  /* 塔 */
  for (const t of state.towers) {
    if (t.bmult === undefined) t.bmult = 1;
    fireTower(t, dt);
    if (t.muzzle > 0) t.muzzle -= dt;
    t.bmult = 1; // 下幀重算
  }
  /* 敵人 */
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (e.freezeT > 0) { e.freezeT -= dt; }
    else {
      let sp = e.speed;
      if (e.slowT > 0) { e.slowT -= dt; sp *= 1 - e.slowF; }
      else e.slowF = 0;
      e.dist += sp * dt;
    }
    if (e.flash > 0) e.flash -= dt;
    if (e.frost > 0) e.frost -= dt;
    e.wob += dt * 10;
    const E = state.entries[e.entry];
    if (e.dist >= E.total) {
      e.dead = true;
      state.lives -= e.dmg;
      addText(6, 10, '資料外洩 -' + e.dmg + '🛡️', '#ff7a7a');
      state.empFlash = Math.max(state.empFlash, 0.18);
      sfx.leak();
      updateHUD();
      if (state.lives <= 0) { state.lives = 0; updateHUD(); showResult(false); return; }
      continue;
    }
    const p = posAtEntry(E, e.dist);
    e.x = p.x; e.y = p.y;
  }
  if (state.enemies.some(e => e.dead)) state.enemies = state.enemies.filter(e => !e.dead);
  /* 飛彈 */
  for (const m of state.missiles) {
    const tx = m.target && !m.target.dead ? m.target.x : m.lx;
    const ty = m.target && !m.target.dead ? m.target.y : m.ly;
    m.lx = tx; m.ly = ty;
    const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
    m.angle = sAng(m.x, m.y, tx, ty);
    const step = m.spd * dt;
    if (d <= step || d < 0.12) {
      m.done = true;
      explodeAt(tx, ty, m.splash, m.dmg);
    } else {
      m.x += dx / d * step; m.y += dy / d * step;
      m.z = 14 + Math.sin(Math.min(1, 1 - d / 6) * Math.PI) * 14;
      if (Math.random() < 0.7) addPart(m.x, m.y, '#c8c8d8', 0.8, 0.35, 0.25);
    }
  }
  if (state.missiles.length) state.missiles = state.missiles.filter(m => !m.done);
  /* 特效 */
  for (const b of state.beams) b.t += dt;
  state.beams = state.beams.filter(b => b.t < b.ttl);
  for (const p of state.parts) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 2;
  }
  if (state.parts.length) state.parts = state.parts.filter(p => p.t < p.ttl);
  for (const t of state.texts) { t.t += dt; }
  state.texts = state.texts.filter(t => t.t < t.ttl);
  for (const r of state.rings) r.t += dt;
  state.rings = state.rings.filter(r => r.t < r.ttl);
  if (state.empFlash > 0) state.empFlash -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.banner) { state.banner.t -= dt; if (state.banner.t <= 0) state.banner = null; }
  /* EMP 冷卻 */
  if (state.empCd > 0) state.empCd = Math.max(0, state.empCd - dt);
  /* 波次結束判定 */
  if (state.phase === 'wave' && !state.spawnQ.length && !state.enemies.length) {
    state.waveIdx++;
    if (state.waveIdx >= 10) { showResult(true); return; }
    const bonus = 25 + state.waveIdx * 5;
    state.gold += bonus;
    addText(6, 5, '抵禦成功 +$' + bonus, '#8ef0b6');
    state.phase = 'countdown';
    state.countdown = 14;
    updateHUD();
  }
}

/* ================= 粒子 / 文字 ================= */
function addPart(gx, gy, color, size, ttl, spd) {
  if (state.parts.length > 450) return;
  const a = Math.random() * Math.PI * 2, v = (spd || 1) * (0.5 + Math.random());
  state.parts.push({
    x: gx, y: gy, vx: Math.cos(a) * v * 0.7, vy: Math.sin(a) * v * 0.5 - 1.2,
    color, size: size * (0.6 + Math.random() * 0.8), t: 0, ttl: ttl * (0.7 + Math.random() * 0.6)
  });
}
function burst(gx, gy, color, n) { for (let i = 0; i < n; i++) addPart(gx, gy, color, 1.6, 0.55, 1.8); }
function addText(gx, gy, txt, color) {
  state.texts.push({ x: gx, y: gy, txt, color, t: 0, ttl: 1.1 });
}

/* ================= 渲染 ================= */
function render() {
  ctx.clearRect(0, 0, 960, 540);
  if (state.phase === 'idle') return;
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 14, (Math.random() - 0.5) * state.shake * 10);
  }
  drawFloor();
  /* 深排序：依 gx+gy */
  const items = [];
  for (const t of state.towers) items.push({ d: t.gx + t.gy + 1, k: 0, o: t });
  for (const e of state.enemies) items.push({ d: e.x + e.y, k: 1, o: e });
  for (const m of state.missiles) items.push({ d: m.x + m.y + 0.5, k: 2, o: m });
  items.sort((a, b) => a.d - b.d);
  /* 選取範圍顯示（畫在實體下層） */
  if (state.sel) {
    if (state.sel.type === 'tower') drawRange(state.sel.tower.gx, state.sel.tower.gy, towerVal(state.sel.tower, 'range'), TOWERS[state.sel.tower.type].color);
    else if (state.sel.type === 'build' && state.sel.prev) drawRange(state.sel.cx, state.sel.cy, state.sel.prev.range[0], state.sel.prev.color);
  }
  /* SIEM 連線 */
  for (const s of state.towers) {
    if (s.type !== 'siem' || !s.buffed) continue;
    ctx.strokeStyle = 'rgba(176,107,255,0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 5]);
    const sx = isoX(s.gx + 0.5, s.gy + 0.5), sy = isoY(s.gx + 0.5, s.gy + 0.5) - 26;
    for (const t of s.buffed) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(isoX(t.gx + 0.5, t.gy + 0.5), isoY(t.gx + 0.5, t.gy + 0.5) - 12);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  for (const it of items) {
    if (it.k === 0) drawTower(it.o);
    else if (it.k === 1) drawEnemy(it.o);
    else drawMissile(it.o);
  }
  drawEffects();
  ctx.restore();
  /* 全屏閃光（EMP / 洩入） */
  if (state.empFlash > 0) {
    ctx.fillStyle = 'rgba(120,210,255,' + (state.empFlash * 0.35) + ')';
    ctx.fillRect(0, 0, 960, 540);
  }
  /* 橫幅 */
  if (state.banner) {
    const a = Math.min(1, state.banner.t * 2);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = 'bold 26px "Microsoft JhengHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.strokeText(state.banner.txt, 480, 150);
    ctx.fillStyle = state.banner.txt.indexOf('APT') >= 0 ? '#ff7ad8' : '#cfe9ff';
    ctx.fillText(state.banner.txt, 480, 150);
    ctx.restore();
  }
  if (state.paused && state.phase !== 'idle') {
    ctx.fillStyle = 'rgba(4,8,18,.55)';
    ctx.fillRect(0, 0, 960, 540);
    ctx.font = 'bold 42px "Microsoft JhengHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#cfe9ff';
    ctx.fillText('⏸ 已暫停', 480, 280);
  }
}

function drawFloor() {
  /* 依深度畫所有格子 */
  for (let s = 0; s < GW + GH - 1; s++) {
    for (let gx = 0; gx < GW; gx++) {
      const gy = s - gx;
      if (gy < 0 || gy >= GH) continue;
      const v = state.grid[gy][gx];
      const cx = isoX(gx + 0.5, gy + 0.5), cy = isoY(gx + 0.5, gy + 0.5);
      if (v === 1) {
        isoPlate(cx, cy, TW / 2 - 1.5, TH / 2 - 1.5, 5, '#1c2a47', '#101b31', '#15233d', 'rgba(70,120,200,.55)');
      } else if (v === 0) {
        diamondPath(cx, cy, TW / 2 - 2, TH / 2 - 2);
        ctx.fillStyle = 'rgba(16,28,50,.55)'; ctx.fill();
        ctx.strokeStyle = 'rgba(70,110,175,.28)'; ctx.lineWidth = 1; ctx.stroke();
      } else {
        /* 裝飾：機架伺服器 */
        ell(cx, cy + 3, 22, 10); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fill();
        isoBox(cx, cy, 20, 10, 26, '#2c3856', '#161f33', '#202b46');
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i % 2 ? '#63f56f' : '#58c9ff';
          ctx.fillRect(cx - 12, cy - 8 - i * 7, 3, 2);
          ctx.fillStyle = '#ffd35c';
          ctx.fillRect(cx - 7, cy - 8 - i * 7, 3, 2);
        }
      }
    }
  }
  /* 方向箭頭 */
  ctx.fillStyle = 'rgba(110,190,255,.4)';
  for (const a of state.arrows) {
    const x = isoX(a.x, a.y), y = isoY(a.x, a.y) - 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a.a);
    ctx.scale(1, 0.55);
    ctx.beginPath();
    ctx.moveTo(5, 0); ctx.lineTo(-3, -4); ctx.lineTo(-1, 0); ctx.lineTo(-3, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  /* 入口 / 出口 */
  if (state.mapFirst) {
    const p = 0.5 + 0.3 * Math.sin(performance.now() / 300);
    const x = isoX(state.mapFirst[0] + 0.5, state.mapFirst[1] + 0.5), y = isoY(state.mapFirst[0] + 0.5, state.mapFirst[1] + 0.5);
    glow(GL.red, x, y - 6, 60 + p * 14, 0.5);
    diamondPath(x, y - 5, TW / 2 - 3, TH / 2 - 3);
    ctx.strokeStyle = 'rgba(255,90,90,.9)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ff9d9d'; ctx.fillText('入侵入口', x, y - 22);
  }
  if (state.mapLast) {
    const x = isoX(state.mapLast[0] + 0.5, state.mapLast[1] + 0.5), y = isoY(state.mapLast[0] + 0.5, state.mapLast[1] + 0.5);
    glow(GL.ice, x, y - 8, 56, 0.35 + 0.15 * Math.sin(performance.now() / 500));
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#9dffb8'; ctx.fillText('🛡 核心', x, y - 26);
  }
  /* 編輯選格 */
  if (state.hover && state.phase !== 'won' && state.phase !== 'lost') {
    const h = state.hover;
    if (h.cx >= 0 && h.cx < GW && h.cy >= 0 && h.cy < GH) {
      const x = isoX(h.cx + 0.5, h.cy + 0.5), y = isoY(h.cx + 0.5, h.cy + 0.5);
      diamondPath(x, y - (state.grid[h.cy][h.cx] === 1 ? 5 : 0), TW / 2 - 2, TH / 2 - 2);
      ctx.strokeStyle = 'rgba(255,225,120,.8)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}
function drawRange(cx, cy, r, color) {
  const x = isoX(cx + 0.5, cy + 0.5), y = isoY(cx + 0.5, cy + 0.5);
  const rx = r * (TW / 2) * Math.SQRT2, ry = r * (TH / 2) * Math.SQRT2;
  ell(x, y - 4, rx, ry);
  ctx.fillStyle = hexA(color, 0.07); ctx.fill();
  ctx.strokeStyle = hexA(color, 0.55); ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
}

/* ---------- 防禦塔 ---------- */
function drawTower(t) {
  const d = TOWERS[t.type];
  const cx = isoX(t.gx + 0.5, t.gy + 0.5), cy = isoY(t.gx + 0.5, t.gy + 0.5);
  /* 腳下陰影 */
  ell(cx, cy + 4, 24, 11); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fill();
  /* 防火牆範圍脈動光環 */
  if (t.type === 'fw') {
    const r = towerVal(t, 'range') * Math.SQRT2 * 0.55 + Math.sin((t.pulse || 0)) * 0.06;
    ell(cx, cy - 4, r * TW / 2 * 1.4, r * TH / 2 * 1.4);
    ctx.strokeStyle = 'rgba(120,205,255,' + (0.22 + 0.12 * Math.sin(t.pulse || 0)) + ')';
    ctx.lineWidth = 2; ctx.stroke();
  }
  if (t.type === 'siem') glow(GL.purple, cx, cy - 6, 56, 0.35);
  /* 底座 */
  isoPlate(cx, cy, 22, 11, 9 + t.lv, '#42557d', '#232f4b', '#2c3c5f', 'rgba(140,180,240,.35)');
  /* 等級點 */
  for (let i = 0; i <= t.lv; i++) {
    ctx.fillStyle = '#ffd35c';
    ctx.fillRect(cx - 9 + i * 8, cy - 3, 5, 3);
  }
  ctx.save();
  ctx.translate(cx, cy - 10 - t.lv);
  if (t.type === 'fw') {
    const faceW = 0.45 + 0.55 * Math.abs(Math.cos(t.angle));
    ctx.save();
    ctx.translate(0, -13);
    ctx.transform(faceW, 0, Math.sin(t.angle) * 0.25, 1, 0, 0);
    rr(-17, -14, 34, 27, 4);
    ctx.fillStyle = '#2e78b8'; ctx.fill();
    ctx.strokeStyle = '#8fd0ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(190,235,255,.8)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-17, -4); ctx.lineTo(17, -4);
    ctx.moveTo(-17, 5); ctx.lineTo(17, 5);
    ctx.moveTo(-6, -14); ctx.lineTo(-6, -4);
    ctx.moveTo(7, -4); ctx.lineTo(7, 5);
    ctx.moveTo(-2, 5); ctx.lineTo(-2, 13);
    ctx.stroke();
    ctx.fillStyle = 'rgba(180,235,255,.9)';
    ctx.fillRect(-13, -11, 7, 4);
    ctx.restore();
  } else if (t.type === 'waf') {
    ell(0, 0, 12, 6); ctx.fillStyle = '#1c6f68'; ctx.fill();
    ctx.save();
    ctx.rotate(t.angle);
    rr(-5, -5, 27, 10, 3); ctx.fillStyle = '#0f4d53'; ctx.fill();
    ctx.strokeStyle = '#2ff3e0'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#bffffa'; ctx.fillRect(19, -3, 5, 6);
    if (t.muzzle > 0) glow(GL.white, 30, 0, 20, 0.9);
    ctx.restore();
    ell(0, -3, 8, 4); ctx.fillStyle = '#25b3a9'; ctx.fill();
  } else if (t.type === 'edr') {
    ctx.save();
    ctx.rotate(t.angle);
    rr(-11, -10, 22, 20, 4); ctx.fillStyle = '#5a3416'; ctx.fill();
    ctx.strokeStyle = '#ff8b3d'; ctx.lineWidth = 1.5; ctx.stroke();
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const ty2 = -6 + i * 8;
      ctx.fillStyle = '#2a1809';
      ctx.fillRect(4, ty2, 12, 6);
      ctx.fillStyle = '#ffd9b0';
      ctx.fillRect(14, ty2 + 1, 3, 4);
    }
    ell(-4, 0, 5, 5); ctx.fillStyle = '#c96c22'; ctx.fill();
    ctx.restore();
  } else { /* siem */
    ctx.fillStyle = '#3b2c5e';
    ctx.fillRect(-2.5, -22, 5, 22);
    ctx.save();
    ctx.translate(0, -26);
    ctx.rotate(Math.sin(t.spin) * 0.35);
    ctx.save();
    ctx.scale(1, 0.5);
    ctx.rotate(t.spin);
    ell(0, 0, 14, 14);
    ctx.fillStyle = '#4b3178'; ctx.fill();
    ctx.strokeStyle = '#d7b3ff'; ctx.lineWidth = 2; ctx.stroke();
    ell(0, 0, 7, 7);
    ctx.strokeStyle = 'rgba(215,179,255,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.fillStyle = '#e6d5ff';
    ctx.fillRect(-1.5, -33, 3, 4);
    glow(GL.white, 0, -34, 8 + 3 * Math.sin(t.spin * 2), 0.8);
  }
  ctx.restore();
}

/* ---------- 敵人 ---------- */
function drawEnemy(e) {
  const x = isoX(e.x, e.y), y = isoY(e.x, e.y);
  const r = e.def.r, ph = Math.sin(e.wob);
  let alpha = 1;
  if (e.def.invis && !e.revealed) alpha = 0.16;
  ctx.save();
  ctx.globalAlpha = alpha;
  /* 腳下陰影 */
  ell(x, y + 2, r * 1.05, r * 0.48);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fill();

  if (e.type === 'crawler') {
    ctx.strokeStyle = '#1d5a19'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const ox = -6 + i * 6, sw = Math.sin(e.wob * 1.6 + i * 2) * 3;
      ctx.beginPath(); ctx.moveTo(x + ox - 2, y - 6);
      ctx.lineTo(x + ox - 5 + sw, y + 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + ox + 2, y - 6);
      ctx.lineTo(x + ox + 5 - sw, y + 2); ctx.stroke();
    }
    ell(x, y - 9 + Math.abs(ph), r, r * 0.78);
    ctx.fillStyle = e.def.dark; ctx.fill();
    ell(x, y - 12 + Math.abs(ph), r * 0.85, r * 0.66);
    ctx.fillStyle = e.def.body; ctx.fill();
    ctx.strokeStyle = '#174d13'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#0e2b0b';
    ctx.beginPath(); ctx.arc(x + 5, y - 15 + Math.abs(ph), 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath(); ctx.arc(x + 6.5, y - 16 + Math.abs(ph), 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#174d13';
    ctx.beginPath(); ctx.moveTo(x + 6, y - 19); ctx.lineTo(x + 11, y - 24); ctx.stroke();
  } else if (e.type === 'ransom') {
    const wob = Math.sin(e.wob * 0.7) * 2;
    ctx.strokeStyle = '#9aa4b5'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x + wob * 0.4, y - 24, 8, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(x - 14, y - 10, 28, 4);
    rr(x - 15 + wob, y - 30, 30, 28, 5);
    ctx.fillStyle = e.def.dark; ctx.fill();
    rr(x - 15 + wob, y - 32 + wob * 0.2, 30, 26, 5);
    ctx.fillStyle = e.def.body; ctx.fill();
    ctx.strokeStyle = '#ffb0b0'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#2a0d0d';
    ctx.beginPath(); ctx.arc(x + wob, y - 22 + wob * 0.2, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - 2 + wob, y - 21, 4, 8);
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 11 + wob, y - 28); ctx.lineTo(x - 6 + wob, y - 28); ctx.stroke();
  } else if (e.type === 'zeroday') {
    const fl = Math.sin(e.wob * 0.8) * 3;
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 4 + fl);
    for (let i = 0; i < 5; i++) {
      const px = x - 11 + i * 5.5;
      ctx.quadraticCurveTo(px + 2.7, y - (i % 2 ? 10 : 1) + fl, px + 5.5, y - 4 + fl);
    }
    ctx.lineTo(x + 11, y - 12);
    ctx.arc(x, y - 12, 11, 0, Math.PI, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(174,244,255,.55)'; ctx.fill();
    ctx.strokeStyle = e.revealed ? '#7df3ff' : 'rgba(174,244,255,.7)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash(e.revealed ? [] : [3, 3]);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#083040';
    ctx.beginPath(); ctx.arc(x - 4, y - 14, 2.2, 0, Math.PI * 2); ctx.arc(x + 4, y - 14, 2.2, 0, Math.PI * 2); ctx.fill();
    if (e.revealed) {
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#7df3ff'; ctx.fillText('已標記', x, y - 30);
    }
  } else { /* boss */
    const bob = Math.abs(Math.sin(e.wob * 0.5)) * 3;
    glow(GL.purple, x, y - 24 - bob, 110, 0.4);
    /* 機櫃本體 */
    ctx.fillStyle = e.def.dark;
    ctx.fillRect(x - 22, y - 40 - bob, 44, 40);
    ctx.fillStyle = e.def.body;
    ctx.fillRect(x - 22, y - 44 - bob, 44, 34);
    ctx.strokeStyle = '#c86bff'; ctx.lineWidth = 2;
    ctx.strokeRect(x - 22, y - 44 - bob, 44, 40);
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    for (let i = 0; i < 3; i++) ctx.fillRect(x - 17, y - 38 + i * 9 - bob, 34, 5);
    /* 紅眼 */
    glow(GL.red, x - 8, y - 32 - bob, 22, 0.9);
    glow(GL.red, x + 8, y - 32 - bob, 22, 0.9);
    ctx.fillStyle = '#ff2020';
    ctx.beginPath(); ctx.arc(x - 8, y - 32 - bob, 3.4, 0, Math.PI * 2); ctx.arc(x + 8, y - 32 - bob, 3.4, 0, Math.PI * 2); ctx.fill();
    /* 天線尖刺 */
    ctx.strokeStyle = '#c86bff'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 44 - bob); ctx.lineTo(x - 18, y - 54 - bob);
    ctx.moveTo(x, y - 44 - bob); ctx.lineTo(x, y - 56 - bob);
    ctx.moveTo(x + 14, y - 44 - bob); ctx.lineTo(x + 18, y - 54 - bob);
    ctx.stroke();
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ff9de2'; ctx.fillText('APT', x, y - 60 - bob);
  }
  /* 受擊閃白 */
  if (e.flash > 0) {
    ctx.globalAlpha = Math.min(0.85, e.flash * 7) * alpha;
    ell(x, y - r * 0.9, r * 1.05, r * 1.15);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.globalAlpha = alpha;
  }
  /* 冰凍/減速霜色 */
  if (e.freezeT > 0 || e.frost > 0) {
    ctx.globalAlpha = 0.45 * alpha;
    ell(x, y - r * 0.9, r, r);
    ctx.fillStyle = e.freezeT > 0 ? '#8fe8ff' : '#bfe8ff'; ctx.fill();
    ctx.globalAlpha = alpha;
    if (e.freezeT > 0) {
      ctx.strokeStyle = '#dff8ff'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r); ctx.lineTo(x - r - 4, y - r - 5);
      ctx.moveTo(x + r, y - r); ctx.lineTo(x + r + 4, y - r - 5);
      ctx.stroke();
    }
  }
  ctx.restore();
  /* 血條 */
  const bw = e.def.boss ? 60 : Math.max(24, r * 2), bh = e.def.boss ? 7 : 4;
  const bx = x - bw / 2, by = y - (e.def.boss ? 68 : r + 20);
  ctx.fillStyle = 'rgba(0,0,0,.65)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  const pct = Math.max(0, e.hp / e.maxHp);
  ctx.fillStyle = pct > 0.5 ? '#57e06c' : pct > 0.25 ? '#ffd35c' : '#ff5c5c';
  ctx.fillRect(bx, by, bw * pct, bh);
}

/* ---------- 飛彈 / 特效 ---------- */
function drawMissile(m) {
  const x = isoX(m.x, m.y), y = isoY(m.x, m.y) - m.z;
  glow(GL.orange, x, y, 22, 0.55);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(m.angle);
  ctx.fillStyle = '#ffd9b0';
  ctx.fillRect(-7, -2.5, 12, 5);
  ctx.fillStyle = '#ff8b3d';
  ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(11, 0); ctx.lineTo(5, 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c9541d';
  ctx.fillRect(-8, -4, 3, 8);
  ctx.restore();
}
function drawEffects() {
  /* 雷射光束（雙層描邊假光暈，不用 shadowBlur） */
  for (const b of state.beams) {
    const a = 1 - b.t / b.ttl;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(' + b.c + ',' + (0.28 * a) + ')';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * a) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
  /* 爆炸環 */
  for (const r of state.rings) {
    const k = r.t / r.ttl, a = 1 - k;
    const x = isoX(r.x, r.y), y = isoY(r.x, r.y);
    glow(r.c === '255,160,60' ? GL.orange : GL.ice, x, y - 6, 40 + k * 60, a * 0.8);
    ell(x, y - 4, k * r.r * 45 * 1.41, k * r.r * 45 * 0.72);
    ctx.strokeStyle = 'rgba(' + r.c + ',' + a * 0.8 + ')';
    ctx.lineWidth = 3; ctx.stroke();
  }
  /* 粒子：純色小方塊，零漸層零 shadow */
  for (const p of state.parts) {
    const a = 1 - p.t / p.ttl;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    const x = isoX(p.x, p.y), y = isoY(p.x, p.y) - 4;
    const s = p.size * 2.4;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
  /* 飄浮文字 */
  ctx.font = 'bold 13px "Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'center';
  for (const t of state.texts) {
    const k = t.t / t.ttl;
    ctx.globalAlpha = 1 - k * k;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
    const x = isoX(t.x, t.y), y = isoY(t.x, t.y) - 26 - k * 22;
    ctx.strokeText(t.txt, x, y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.txt, x, y);
  }
  ctx.globalAlpha = 1;
}

/* ================= 主迴圈 ================= */
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (state.phase !== 'idle' && !state.paused && state.phase !== 'won' && state.phase !== 'lost') {
    update(rdt * state.timeScale);
  }
  syncUI();
  render();
}
requestAnimationFrame(frame);

function syncUI() {
  /* 提前出兵按鈕 */
  if (state.phase === 'countdown') {
    const bonus = earlyBonus();
    btnEarly.disabled = false;
    btnEarly.textContent = '⚡ 提前出兵 +' + bonus + ' (' + Math.ceil(state.countdown) + 's)';
  } else if (state.phase === 'wave') {
    btnEarly.disabled = true;
    btnEarly.textContent = '🔥 交戰中… 第 ' + (state.waveIdx + 1) + ' 波';
  } else {
    btnEarly.disabled = true;
    btnEarly.textContent = '⚡ 提前出兵';
  }
  /* EMP 按鈕 */
  const cd = state.empCd;
  btnEmp.disabled = cd > 0 || state.phase === 'idle' || state.phase === 'won' || state.phase === 'lost';
  empCdMask.style.height = (cd / EMP_CD * 100) + '%';
  empCdText.textContent = cd > 0.05 ? Math.ceil(cd) : '';
}
function earlyBonus() {
  return 20 + state.waveIdx * 5 + Math.floor(state.countdown) * 2;
}

/* ================= UI 事件 ================= */
$('btnMap1').addEventListener('click', () => { ac(); startGame(0); });
$('btnMap2').addEventListener('click', () => { ac(); startGame(1); });
btnEarly.addEventListener('click', () => {
  if (state.phase !== 'countdown') return;
  const bonus = earlyBonus();
  state.gold += bonus;
  addText(6, 5, '提前出兵 +$' + bonus, '#ffe08a');
  state.countdown = 0;
  updateHUD();
});
btnSpeed.addEventListener('click', () => {
  state.timeScale = state.timeScale === 1 ? 2 : 1;
  btnSpeed.textContent = state.timeScale + 'x';
  btnSpeed.classList.toggle('on', state.timeScale === 2);
});
btnPause.addEventListener('click', () => {
  state.paused = !state.paused;
  btnPause.textContent = state.paused ? '▶' : '⏸';
  btnPause.classList.toggle('on', state.paused);
});
btnMute.addEventListener('click', () => {
  muted = !muted;
  btnMute.textContent = muted ? '🔇' : '🔊';
  btnMute.classList.toggle('on', !muted);
});
btnBack.addEventListener('click', () => {
  state.phase = 'idle';
  closePanels();
  resultEl.style.display = 'none';
  menuEl.style.display = 'flex';
});
btnEmp.addEventListener('click', () => fireEMP());
$('btnRetry').addEventListener('click', () => startGame(state.mapIdx));
$('btnMenu').addEventListener('click', () => {
  state.phase = 'idle';
  resultEl.style.display = 'none';
  menuEl.style.display = 'flex';
});

/* ---------- 面板 ---------- */
function closePanels() {
  buildPanel.style.display = 'none';
  towerPanel.style.display = 'none';
  state.sel = null;
}
function placePanel(p, clientX, clientY) {
  const sr = stage.getBoundingClientRect();
  const sc = sr.width / canvas.width;
  let x = (clientX - sr.left) / sc + 14, y = (clientY - sr.top) / sc + 10;
  x = Math.max(6, Math.min(x, canvas.width - 240));
  y = Math.max(6, Math.min(y, canvas.height - 210));
  p.style.left = x + 'px';
  p.style.top = y + 'px';
}
function refreshAffordable() {
  document.querySelectorAll('#buildPanel .build-btn').forEach(b => {
    const k = b.getAttribute('data-tower');
    b.disabled = state.gold < TOWERS[k].cost[0];
  });
  if (state.sel && state.sel.type === 'tower') {
    const t = state.sel.tower;
    btnUpgrade.disabled = t.lv >= 2 || state.gold < TOWERS[t.type].cost[t.lv + 1];
  }
}
function openBuildPanel(cx, cy, clientX, clientY) {
  towerPanel.style.display = 'none';
  state.sel = { type: 'build', cx, cy };
  buildPanel.style.display = 'block';
  placePanel(buildPanel, clientX, clientY);
  refreshAffordable();
}
function openTowerPanel(t, clientX, clientY) {
  buildPanel.style.display = 'none';
  state.sel = { type: 'tower', cx: t.gx, cy: t.gy, tower: t };
  towerPanel.style.display = 'block';
  placePanel(towerPanel, clientX, clientY);
  refreshTowerPanel();
}
function refreshTowerPanel() {
  const t = state.sel && state.sel.tower;
  if (!t) return;
  const d = TOWERS[t.type];
  towerName.textContent = d.name;
  towerName.style.color = d.color;
  towerLv.textContent = 'Lv.' + (t.lv + 1);
  let s = d.stat(t.lv);
  if (t.lv < 2) s += '<br>升級後：' + d.stat(t.lv + 1);
  towerStat.innerHTML = s;
  if (t.lv >= 2) btnUpgrade.textContent = '★ 已滿級';
  else btnUpgrade.textContent = '⬆ 升級 $' + d.cost[t.lv + 1];
  btnSell.textContent = '💸 出售 +$' + sellValue(t);
  btnUpgrade.disabled = t.lv >= 2 || state.gold < d.cost[t.lv + 1];
}
function sellValue(t) { return Math.round(t.invested * 0.7); }

canvas.addEventListener('click', ev => {
  if (state.phase === 'idle') return;
  const rect = canvas.getBoundingClientRect();
  const sc = canvas.width / rect.width;
  const px = (ev.clientX - rect.left) * sc, py = (ev.clientY - rect.top) * sc;
  const f = unIso(px, py);
  const cx = Math.floor(f[0]), cy = Math.floor(f[1]);
  if (cx < 0 || cx >= GW || cy < 0 || cy >= GH) { closePanels(); return; }
  const key = cx + ',' + cy;
  if (state.towerAt[key]) { openTowerPanel(state.towerAt[key], ev.clientX, ev.clientY); return; }
  if (state.grid[cy][cx] === 0) { openBuildPanel(cx, cy, ev.clientX, ev.clientY); return; }
  closePanels();
});
canvas.addEventListener('mousemove', ev => {
  const rect = canvas.getBoundingClientRect();
  const sc = canvas.width / rect.width;
  const f = unIso((ev.clientX - rect.left) * sc, (ev.clientY - rect.top) * sc);
  state.hover = { cx: Math.floor(f[0]), cy: Math.floor(f[1]) };
});
canvas.addEventListener('mouseleave', () => { state.hover = null; });

document.querySelectorAll('#buildPanel .build-btn').forEach(b => {
  b.addEventListener('click', () => {
    if (!state.sel || state.sel.type !== 'build') return;
    const k = b.getAttribute('data-tower'), d = TOWERS[k];
    const cx = state.sel.cx, cy = state.sel.cy, key = cx + ',' + cy;
    if (state.towerAt[key]) { sfx.deny(); return; }
    if (state.gold < d.cost[0]) { sfx.deny(); return; }
    state.gold -= d.cost[0];
    const t = { type: k, gx: cx, gy: cy, lv: 0, cd: 0, angle: -0.6, spin: Math.random() * 6, muzzle: 0, invested: d.cost[0], pulse: 0, bmult: 1 };
    state.towers.push(t);
    state.towerAt[key] = t;
    sfx.place();
    closePanels();
    updateHUD();
  });
});
btnBuildClose.addEventListener('click', closePanels);
btnTowerClose.addEventListener('click', closePanels);
btnUpgrade.addEventListener('click', () => {
  const t = state.sel && state.sel.tower;
  if (!t || t.lv >= 2) return;
  const cost = TOWERS[t.type].cost[t.lv + 1];
  if (state.gold < cost) { sfx.deny(); return; }
  state.gold -= cost;
  t.invested += cost;
  t.lv++;
  sfx.upg();
  updateHUD();
  refreshTowerPanel();
});
btnSell.addEventListener('click', () => {
  const t = state.sel && state.sel.tower;
  if (!t) return;
  state.gold += sellValue(t);
  state.towers = state.towers.filter(x => x !== t);
  delete state.towerAt[t.gx + ',' + t.gy];
  sfx.sell();
  closePanels();
  updateHUD();
});

/* 鍵盤快捷鍵：空白鍵暫停、1/2 加速、E 放 EMP */
window.addEventListener('keydown', ev => {
  if (state.phase === 'idle') return;
  if (ev.code === 'Space') { ev.preventDefault(); btnPause.click(); }
  else if (ev.key === '1') btnSpeed.click();
  else if (ev.key === 'e' || ev.key === 'E') fireEMP();
});

})();
