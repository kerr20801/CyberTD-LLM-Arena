'use strict';
/* ============================================================
   Cyber Defense TD — 2.5D 資安機房塔防
   传统 script，无 module。Canvas 向量绘制，无 shadowBlur。
   ============================================================ */

// ---------- 基本 ----------
const W = 960, H = 640, CELL = 40, COLS = 24, ROWS = 16;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
// 锁定 1x DPR，避免高 DPI 下填充率爆炸
const DPR = 1;
cv.width = W * DPR; cv.height = H * DPR;
cv.style.width = W + 'px'; cv.style.height = H + 'px';
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

const $ = id => document.getElementById(id);
const hudMoney = $('hudMoney'), hudLives = $('hudLives'), hudWave = $('hudWave');
const btnSpeed = $('btnSpeed'), btnPause = $('btnPause'), btnMute = $('btnMute');
const waveInfo = $('waveInfo'), btnEarly = $('btnEarly');
const btnEmp = $('btnEmp'), empCd = $('empCd');
const buildMenu = $('buildMenu'), bmClose = $('bmClose');
const towerPanel = $('towerPanel'), tpName = $('tpName'), tpStats = $('tpStats');
const btnUpgrade = $('btnUpgrade'), btnSell = $('btnSell'), tpClose = $('tpClose');
const overlayStart = $('overlayStart'), overlayEnd = $('overlayEnd');
const endTitle = $('endTitle'), endMsg = $('endMsg'), btnRestart = $('btnRestart');

// ---------- 工具 ----------
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

// ---------- 預烘焙發光貼圖（取代 shadowBlur） ----------
const glowCache = {};
function makeGlow(color, size) {
  const key = color + '|' + size;
  if (glowCache[key]) return glowCache[key];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, rgba(color, 0.9));
  grd.addColorStop(0.35, rgba(color, 0.35));
  grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  glowCache[key] = c;
  return c;
}
function drawGlow(x, y, r, color, alpha) {
  const img = makeGlow(color, 64);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

// ---------- 音效 (Web Audio 合成) ----------
let AC = null, muted = false;
function ac() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function beep(freq, dur, type, vol, slide) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, a.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), a.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.04, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g); g.connect(a.destination);
  o.start(); o.stop(a.currentTime + dur);
}
const sfx = {
  shoot: () => beep(880, 0.06, 'square', 0.025, -300),
  missile: () => beep(220, 0.18, 'sawtooth', 0.03, -120),
  boom: () => beep(90, 0.3, 'sawtooth', 0.06, -50),
  hit: () => beep(160, 0.05, 'triangle', 0.03),
  kill: () => beep(520, 0.12, 'triangle', 0.04, 300),
  build: () => beep(440, 0.1, 'sine', 0.05, 220),
  up: () => beep(660, 0.12, 'sine', 0.05, 440),
  sell: () => beep(330, 0.1, 'sine', 0.04, -150),
  wave: () => beep(300, 0.25, 'square', 0.04, 200),
  leak: () => beep(120, 0.35, 'sawtooth', 0.06, -60),
  emp: () => { beep(60, 0.5, 'sawtooth', 0.08, 40); beep(1200, 0.3, 'sine', 0.04, -900); },
  crit: () => beep(1320, 0.07, 'square', 0.03, 400),
};

// ---------- 塔定義 ----------
const TOWERS = {
  firewall: {
    name: '防火牆塔', color: '#4fc3f7', cost: 80, up: [60, 100],
    range: [95, 112, 130], dps: [6, 10, 16], slow: [0.35, 0.47, 0.6],
    desc: '範圍減速 + 持續燒傷'
  },
  waf: {
    name: 'WAF 雷射塔', color: '#00e5ff', cost: 100, up: [80, 140],
    range: [135, 160, 185], rate: [6, 8.5, 11], dmg: [7, 13, 20], crit: [0.25, 0.32, 0.42],
    desc: '高射速單體點射、高暴擊'
  },
  edr: {
    name: 'EDR 飛彈塔', color: '#ff7043', cost: 150, up: [120, 200],
    range: [215, 245, 275], rate: [0.9, 1.15, 1.45], dmg: [36, 62, 100], aoe: [55, 66, 80],
    desc: '遠程範圍爆炸 AOE'
  },
  siem: {
    name: 'SIEM 雷達塔', color: '#b388ff', cost: 120, up: [90, 150],
    range: [115, 142, 170], buff: [0.2, 0.32, 0.45],
    desc: '光環加速 + 反隱形'
  }
};

// ---------- 敵人定義 ----------
const ENEMIES = {
  crawler: { name: '爬蟲小兵', hp: 26, spd: 88, armor: 0, gold: 8, r: 11, lives: 1, gap: 0.5, color: '#69f0ae' },
  ransom:  { name: '勒索病毒重裝兵', hp: 165, spd: 42, armor: 5, gold: 22, r: 15, lives: 2, gap: 1.0, color: '#ef5350' },
  zero:    { name: '0-Day 隱形怪', hp: 75, spd: 66, armor: 2, gold: 16, r: 12, lives: 1, gap: 0.8, stealth: true, color: '#b388ff' },
  boss:    { name: '巨型 APT 魔王', hp: 2400, spd: 30, armor: 8, gold: 220, r: 27, lives: 5, gap: 2.0, boss: true, color: '#e040fb' }
};

// ---------- 地圖定義 (格子座標) ----------
const MAPS = [
  {
    name: '經典 S 型機房通道',
    paths: [[[-1, 2], [21, 2], [21, 6], [2, 6], [2, 10], [21, 10], [21, 13], [24, 13]]]
  },
  {
    name: '雙入口匯流機房',
    paths: [
      [[-1, 3], [6, 3], [6, 7], [14, 7], [14, 8], [24, 8]],
      [[-1, 12], [6, 12], [6, 8], [14, 8], [24, 8]]
    ]
  }
];

function cellPx(c, r) { return [(c + 0.5) * CELL, (r + 0.5) * CELL]; }
function buildPath(cellPath) {
  const pts = cellPath.map(p => cellPx(p[0], p[1]));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  return { pts: pts, cum: cum, total: cum[cum.length - 1] };
}
function pointAt(path, d) {
  const pts = path.pts, cum = path.cum;
  if (d <= 0) return [pts[0][0], pts[0][1]];
  if (d >= path.total) return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
  let i = 1;
  while (cum[i] < d) i++;
  const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1]);
  return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
          pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
}
// 點到線段距離
function ptSegDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// ---------- 全域狀態 ----------
const G = {
  phase: 'menu',        // menu | prep | wave | over
  mapIdx: 0,
  paths: [],
  blocked: [],          // 每格是否不可建
  occupied: {},         // "c,r" -> tower
  towers: [], enemies: [], missiles: [], beams: [], parts: [], rings: [], texts: [],
  gold: 0, lives: 0, wave: 0, maxWave: 10,
  countdown: 0, spawnQueue: [], spawnGap: 0,
  speed: 1, paused: false,
  selTower: null, menuCell: null,
  empCd: 0, empMax: 40,
  time: 0, bgCanvas: null, corePos: [0, 0]
};

function key(c, r) { return c + ',' + r; }

// ---------- 背景烘焙 ----------
function bakeBackground() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 地板
  g.fillStyle = '#0b1220';
  g.fillRect(0, 0, W, H);
  // 機房地板磁磚
  g.strokeStyle = 'rgba(70,130,200,0.09)';
  g.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { g.beginPath(); g.moveTo(x * CELL, 0); g.lineTo(x * CELL, H); g.stroke(); }
  for (let y = 0; y <= ROWS; y++) { g.beginPath(); g.moveTo(0, y * CELL); g.lineTo(W, y * CELL); g.stroke(); }
  // 地板機櫃裝飾點
  g.fillStyle = 'rgba(0,229,255,0.05)';
  for (let i = 0; i < 60; i++) {
    const x = (i * 137) % W, y = (i * 211) % H;
    g.fillRect(x, y, 3, 3);
  }
  // 通道（雙層描邊呈現光暈，不用 shadowBlur）
  for (const p of G.paths) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,229,255,0.10)'; g.lineWidth = 44;
    strokePath(g, p);
    g.strokeStyle = 'rgba(0,229,255,0.18)'; g.lineWidth = 38;
    strokePath(g, p);
    g.strokeStyle = '#101d31'; g.lineWidth = 34;
    strokePath(g, p);
    g.strokeStyle = '#182b47'; g.lineWidth = 28;
    strokePath(g, p);
    // 通道虛線
    g.strokeStyle = 'rgba(0,229,255,0.28)'; g.lineWidth = 2;
    g.setLineDash([8, 12]);
    strokePath(g, p);
    g.setLineDash([]);
  }
  // 可建格提示點
  g.fillStyle = 'rgba(120,220,255,0.10)';
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (!G.blocked[r * COLS + c]) {
      g.beginPath(); g.arc((c + 0.5) * CELL, (r + 0.5) * CELL, 2.4, 0, 7); g.fill();
    }
  }
  G.bgCanvas = c;
}
function strokePath(g, p) {
  g.beginPath();
  g.moveTo(p.pts[0][0], p.pts[0][1]);
  for (let i = 1; i < p.pts.length; i++) g.lineTo(p.pts[i][0], p.pts[i][1]);
  g.stroke();
}

// ---------- 开局 ----------
function newGame(mapIdx) {
  G.mapIdx = mapIdx;
  G.paths = MAPS[mapIdx].paths.map(buildPath);
  G.corePos = pointAt(G.paths[0], G.paths[0].total - 6);
  G.blocked = new Array(COLS * ROWS).fill(false);
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
    let bad = false;
    for (const p of G.paths) {
      for (let i = 1; i < p.pts.length && !bad; i++) {
        if (ptSegDist(x, y, p.pts[i - 1][0], p.pts[i - 1][1], p.pts[i][0], p.pts[i][1]) < 34) bad = true;
      }
    }
    if (dist2(x, y, G.corePos[0], G.corePos[1]) < 50 * 50) bad = true;
    G.blocked[r * COLS + c] = bad;
  }
  bakeBackground();
  G.towers = []; G.enemies = []; G.missiles = []; G.beams = [];
  G.parts = []; G.rings = []; G.texts = [];
  G.occupied = {};
  G.gold = 320; G.lives = 20; G.wave = 0;
  G.countdown = 12; G.spawnQueue = []; G.spawnGap = 0;
  G.speed = 1; G.paused = false; G.empCd = 0; G.time = 0;
  G.selTower = null; G.menuCell = null;
  G.phase = 'prep';
  btnSpeed.textContent = '1x'; btnPause.textContent = '⏸';
  overlayStart.classList.add('hidden');
  overlayEnd.classList.add('hidden');
  closeMenus();
  updateHud();
}

// ---------- 波次 ----------
function waveList(n) {
  const L = [];
  const craw = 6 + n * 3;
  const rand = n >= 3 ? n - 2 : 0;
  const zero = n >= 6 ? n - 4 : 0;
  const boss = (n === 5 || n === 10) ? 1 : 0;
  // 交錯編排
  const pools = [];
  for (let i = 0; i < craw; i++) pools.push('crawler');
  for (let i = 0; i < rand; i++) pools.push('ransom');
  for (let i = 0; i < zero; i++) pools.push('zero');
  // 洗牌
  for (let i = pools.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = pools[i]; pools[i] = pools[j]; pools[j] = t;
  }
  for (const t of pools) L.push(t);
  for (let i = 0; i < boss; i++) L.push('boss');
  return L;
}
function startWave() {
  G.wave++;
  G.spawnQueue = waveList(G.wave);
  G.spawnGap = 0;
  G.phase = 'wave';
  sfx.wave();
  floatText(W / 2, 90, '第 ' + G.wave + ' 波來襲！', '#ffd54f');
  if (G.wave === 5 || G.wave === 10) floatText(W / 2, 120, '⚠ 巨型 APT 魔王出沒 ⚠', '#e040fb');
  updateHud();
}
function spawnEnemy(type) {
  const d = ENEMIES[type];
  const hpMul = 1 + (G.wave - 1) * 0.24 + G.mapIdx * 0.18;
  const pi = G.wave >= 0 ? Math.floor(Math.random() * G.paths.length) : 0;
  const path = G.paths[pi];
  G.enemies.push({
    type: type, def: d, path: path,
    hp: d.hp * hpMul, maxhp: d.hp * hpMul,
    armor: d.armor, dist: 0, x: path.pts[0][0], y: path.pts[0][1],
    slowT: 0, slowPct: 0, freezeT: 0, dotT: 0, dotDps: 0,
    flashT: 0, revealT: 0, seed: Math.random() * 10
  });
}
function waveCleared() {
  const bonus = 40 + G.wave * 12;
  G.gold += bonus;
  floatText(W / 2, 90, '波次獎勵 +$' + bonus, '#7dffc9');
  if (G.wave >= G.maxWave) {
    G.phase = 'over';
    endTitle.textContent = '🛡 防禦成功！';
    endTitle.style.color = '#2ee6a6';
    endMsg.textContent = '你成功守住機房 10 波攻擊，網路安全無虞。';
    overlayEnd.classList.remove('hidden');
    return;
  }
  G.phase = 'prep';
  G.countdown = 10;
  updateHud();
}

// ---------- 戰鬥邏輯 ----------
function dealDamage(e, dmg, noArmor) {
  if (e.dead) return;
  const real = noArmor ? dmg : Math.max(1, dmg - e.armor);
  e.hp -= real;
  e.flashT = 0.12;
  if (e.hp <= 0) {
    e.dead = true;
    G.gold += e.def.gold;
    floatText(e.x, e.y - 18, '+$' + e.def.gold, '#ffd54f');
    burst(e.x, e.y, e.def.color, e.def.boss ? 26 : 10);
    sfx.kill();
    if (e.def.boss) { G.rings.push({ x: e.x, y: e.y, r: 10, maxR: 120, t: 0, dur: 0.5, color: '#e040fb' }); sfx.boom(); }
  }
}
function burst(x, y, color, n) {
  if (G.parts.length > 300) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 120;
    G.parts.push({
      x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.4 + Math.random() * 0.4, t: 0, color: color, size: 2 + Math.random() * 3
    });
  }
}
function floatText(x, y, txt, color) {
  G.texts.push({ x: x, y: y, txt: txt, color: color, t: 0, dur: 1.2 });
}
function fireMissile(tw, target) {
  G.missiles.push({
    x: tw.x, y: tw.y - 14, tgt: target, tx: target.x, ty: target.y,
    spd: 300, dmg: TOWERS.edr.dmg[tw.lv - 1], aoe: TOWERS.edr.aoe[tw.lv - 1],
    ang: Math.atan2(target.y - tw.y, target.x - tw.x)
  });
  sfx.missile();
}
function explode(x, y, dmg, aoe) {
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (dist2(x, y, e.x, e.y) < (aoe + e.def.r) * (aoe + e.def.r)) dealDamage(e, dmg);
  }
  G.rings.push({ x: x, y: y, r: 8, maxR: aoe, t: 0, dur: 0.35, color: '#ff7043' });
  burst(x, y, '#ffab91', 14);
  sfx.boom();
}

// ---------- 更新 ----------
function update(dt) {
  G.time += dt;

  // 波次調度
  if (G.phase === 'prep') {
    G.countdown -= dt;
    if (G.countdown <= 0) startWave();
  } else if (G.phase === 'wave') {
    if (G.spawnQueue.length) {
      G.spawnGap -= dt;
      if (G.spawnGap <= 0) {
        const type = G.spawnQueue.shift();
        spawnEnemy(type);
        G.spawnGap = ENEMIES[type].gap * (G.wave >= 8 ? 0.8 : 1);
      }
    } else if (G.enemies.length === 0) {
      waveCleared();
    }
  }

  // SIEM 光環與反隱形
  for (const t of G.towers) t.buff = 1;
  for (const s of G.towers) {
    if (s.type !== 'siem') continue;
    const d = TOWERS.siem, rng = d.range[s.lv - 1], r2 = rng * rng;
    for (const t of G.towers) {
      if (t !== s && dist2(s.x, s.y, t.x, t.y) < r2) t.buff = Math.min(2, t.buff + d.buff[s.lv - 1]);
    }
    for (const e of G.enemies) {
      if (e.def.stealth && dist2(s.x, s.y, e.x, e.y) < r2) e.revealT = 0.2;
    }
  }

  // 敵人
  for (const e of G.enemies) {
    if (e.dead) continue;
    e.flashT = Math.max(0, e.flashT - dt);
    e.revealT = Math.max(0, e.revealT - dt);
    e.slowT = Math.max(0, e.slowT - dt);
    if (e.freezeT > 0) {
      e.freezeT -= dt;
    } else {
      let spd = e.def.spd;
      if (e.slowT > 0) spd *= (1 - e.slowPct);
      e.dist += spd * dt;
      const pos = pointAt(e.path, e.dist);
      e.x = pos[0]; e.y = pos[1];
    }
    if (e.dotT > 0) {
      e.dotT -= dt;
      e.hp -= e.dotDps * dt;
      if (e.hp <= 0) { dealDamage(e, 0.01, true); }
    }
    if (!e.dead && e.dist >= e.path.total) {
      e.dead = true; e.leaked = true;
      G.lives -= e.def.lives;
      sfx.leak();
      floatText(G.corePos[0], G.corePos[1] - 30, '-' + e.def.lives + ' ❤', '#ff5252');
      G.rings.push({ x: G.corePos[0], y: G.corePos[1], r: 6, maxR: 60, t: 0, dur: 0.4, color: '#ff5252' });
      if (G.lives <= 0) {
        G.lives = 0;
        G.phase = 'over';
        endTitle.textContent = '☠ 機房淪陷';
        endTitle.style.color = '#ff5252';
        endMsg.textContent = '防線被突破，核心資料外洩。再試一次吧！';
        overlayEnd.classList.remove('hidden');
      }
    }
  }
  G.enemies = G.enemies.filter(e => !e.dead);

  // 塔
  for (const t of G.towers) {
    const d = TOWERS[t.type];
    const lv = t.lv - 1;
    const rng = d.range[lv], r2 = rng * rng;

    if (t.type === 'firewall') {
      // 持續光環：減速 + 燒傷
      let hit = false;
      for (const e of G.enemies) {
        if (e.def.stealth && e.revealT <= 0) continue;
        if (dist2(t.x, t.y, e.x, e.y) < r2) {
          e.slowT = 0.35; e.slowPct = Math.max(e.slowPct, d.slow[lv]);
          e.dotT = 0.6; e.dotDps = d.dps[lv];
          hit = true;
        }
      }
      if (hit) {
        t.pulse = (t.pulse || 0) + dt;
        if (t.pulse > 0.9) {
          t.pulse = 0;
          G.rings.push({ x: t.x, y: t.y, r: 12, maxR: rng, t: 0, dur: 0.6, color: '#4fc3f7' });
        }
      }
      continue;
    }
    if (t.type === 'siem') {
      t.angle += dt * 1.6;
      continue;
    }
    // 選目標：射程內走最遠的
    let target = null, best = -1;
    for (const e of G.enemies) {
      if (e.def.stealth && e.revealT <= 0) continue;
      if (dist2(t.x, t.y, e.x, e.y) < r2 && e.dist > best) { best = e.dist; target = e; }
    }
    if (target) {
      const want = Math.atan2(target.y - t.y, target.x - t.x);
      let diff = want - t.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      t.angle += diff * Math.min(1, dt * 12);
    }
    t.cd -= dt * t.buff;
    if (t.cd <= 0 && target) {
      if (t.type === 'waf') {
        const crit = Math.random() < d.crit[lv];
        const dmg = d.dmg[lv] * (crit ? 2 : 1);
        dealDamage(target, dmg);
        if (crit) sfx.crit(); else sfx.shoot();
        G.beams.push({
          x1: t.x + Math.cos(t.angle) * 16, y1: t.y - 10 + Math.sin(t.angle) * 16,
          x2: target.x, y2: target.y, t: 0, dur: 0.08,
          color: crit ? '#ffffff' : '#00e5ff', w: crit ? 3.5 : 2
        });
        if (crit) burst(target.x, target.y, '#ffffff', 4);
        t.cd = 1 / d.rate[lv];
      } else if (t.type === 'edr') {
        fireMissile(t, target);
        t.cd = 1 / d.rate[lv];
      }
    }
  }

  // 飛彈
  for (const m of G.missiles) {
    if (m.tgt && !m.tgt.dead && !m.tgt.leaked) { m.tx = m.tgt.x; m.ty = m.tgt.y; }
    const dx = m.tx - m.x, dy = m.ty - m.y;
    const dd = Math.hypot(dx, dy);
    m.ang = Math.atan2(dy, dx);
    if (dd < m.spd * dt + 6) {
      m.done = true;
      explode(m.tx, m.ty, m.dmg, m.aoe);
    } else {
      m.x += dx / dd * m.spd * dt;
      m.y += dy / dd * m.spd * dt;
      if (G.parts.length < 260 && Math.random() < 0.6) {
        G.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.25, t: 0, color: '#ffab91', size: 2 });
      }
    }
  }
  G.missiles = G.missiles.filter(m => !m.done);

  // 特效
  for (const b of G.beams) b.t += dt;
  G.beams = G.beams.filter(b => b.t < b.dur);
  for (const r of G.rings) r.t += dt;
  G.rings = G.rings.filter(r => r.t < r.dur);
  for (const p of G.parts) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt;
  }
  G.parts = G.parts.filter(p => p.t < p.life);
  for (const t of G.texts) { t.t += dt; t.y -= 24 * dt; }
  G.texts = G.texts.filter(t => t.t < t.dur);

  G.empCd = Math.max(0, G.empCd - dt);
  updateHud();
}

// ---------- 大招 ----------
function castEmp() {
  if (G.empCd > 0 || (G.phase !== 'wave' && G.phase !== 'prep') || G.paused) return;
  G.empCd = G.empMax;
  sfx.emp();
  for (const e of G.enemies) {
    e.freezeT = 3;
    dealDamage(e, 90);
  }
  G.enemies = G.enemies.filter(e => !e.dead);
  G.rings.push({ x: W / 2, y: H / 2, r: 30, maxR: 620, t: 0, dur: 0.7, color: '#29b6ff' });
  G.rings.push({ x: W / 2, y: H / 2, r: 10, maxR: 400, t: 0, dur: 0.5, color: '#ffffff' });
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, s = 100 + Math.random() * 300;
    if (G.parts.length < 300) G.parts.push({
      x: W / 2, y: H / 2, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.6, t: 0, color: '#8ff', size: 2.5
    });
  }
  floatText(W / 2, H / 2 - 60, '⚡ EMP 全網凍結！', '#8ff');
}

// ---------- 繪製：塔 ----------
function drawShadow(x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
}
// 圓柱底座（2.5D 厚度）
function drawBase(x, y, r, h, color) {
  ctx.fillStyle = shade(color, -70);
  ctx.beginPath(); ctx.ellipse(x, y + h, r, r * 0.55, 0, 0, 7); ctx.fill();
  ctx.fillStyle = shade(color, -45);
  ctx.fillRect(x - r, y, r * 2, h);
  ctx.fillStyle = shade(color, -20);
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.55, 0, 0, 7); ctx.fill();
  ctx.fillStyle = shade(color, 15);
  ctx.beginPath(); ctx.ellipse(x, y - 2, r * 0.78, r * 0.42, 0, 0, 7); ctx.fill();
}
function drawTower(t) {
  const d = TOWERS[t.type], x = t.x, y = t.y;
  drawShadow(x, y + 12, 20, 8);
  drawBase(x, y, 17, 10, '#27435f');
  // 等級標記
  for (let i = 0; i < t.lv; i++) {
    ctx.fillStyle = '#ffd54f';
    ctx.fillRect(x - 12 + i * 9, y + 16, 6, 3);
  }

  if (t.type === 'firewall') {
    // 三根冰藍能量柱
    const glow = makeGlow('#4fc3f7', 64);
    for (let i = 0; i < 3; i++) {
      const a = t.angle + i * Math.PI * 2 / 3;
      const px = x + Math.cos(a) * 9, py = y - 4 + Math.sin(a) * 4;
      ctx.fillStyle = '#1c5f80';
      ctx.fillRect(px - 3, py - 12, 6, 14);
      ctx.fillStyle = '#4fc3f7';
      ctx.fillRect(px - 2, py - 12, 4, 12);
      ctx.fillStyle = '#cfefff';
      ctx.fillRect(px - 1, py - 12, 2, 4);
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.time * 4 + i);
      ctx.drawImage(glow, px - 8, py - 18, 16, 16);
      ctx.globalAlpha = 1;
    }
    drawBase(x, y - 6, 8, 5, '#3a7ca8');
  } else if (t.type === 'waf') {
    // 旋轉雙管雷射砲
    ctx.save();
    ctx.translate(x, y - 8);
    ctx.rotate(t.angle);
    ctx.fillStyle = '#0a3a44';
    ctx.fillRect(-4, -7, 22, 14);
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(0, -6, 20, 3.4);
    ctx.fillRect(0, 2.6, 20, 3.4);
    ctx.fillStyle = '#e0feff';
    ctx.fillRect(18, -6, 3, 3.4);
    ctx.fillRect(18, 2.6, 3, 3.4);
    ctx.restore();
    drawBase(x, y - 8, 10, 5, '#177a8c');
    ctx.fillStyle = '#8ff';
    ctx.beginPath(); ctx.arc(x, y - 12, 2.6, 0, 7); ctx.fill();
  } else if (t.type === 'edr') {
    // 旋轉飛彈發射箱
    ctx.save();
    ctx.translate(x, y - 9);
    ctx.rotate(t.angle);
    ctx.fillStyle = '#7a2f1a';
    ctx.fillRect(-8, -8, 20, 16);
    ctx.fillStyle = '#ff7043';
    ctx.fillRect(-6, -7, 16, 14);
    ctx.fillStyle = '#3a1408';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(8, -5 + i * 3.4, 1.7, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffd180';
    ctx.fillRect(-6, -7, 4, 14);
    ctx.restore();
    drawBase(x, y - 9, 9, 5, '#a84a2a');
  } else if (t.type === 'siem') {
    // 雷達掃描盤
    ctx.fillStyle = '#3d2a66';
    ctx.fillRect(x - 2, y - 22, 4, 16);
    ctx.save();
    ctx.translate(x, y - 20);
    ctx.rotate(Math.sin(t.angle) * 0.5);
    ctx.fillStyle = '#b388ff';
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 4.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#e6d9ff';
    ctx.beginPath(); ctx.ellipse(0, -1, 7, 2.6, 0, 0, 7); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(179,136,255,0.8)';
    ctx.lineWidth = 1.6;
    const sa = G.time * 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x + Math.cos(sa) * 14, y - 20 + Math.sin(sa) * 6);
    ctx.stroke();
    drawBase(x, y - 6, 7, 4, '#5e4099');
  }
}

// ---------- 繪製：敵人 ----------
function drawEnemy(e) {
  const x = e.x, y = e.y, d = e.def;
  const hidden = d.stealth && e.revealT <= 0;
  if (hidden) {
    // 隱形殘影
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#b388ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, d.r, d.r * 0.7, 0, 0, 7); ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  drawShadow(x, y + d.r * 0.55, d.r * 0.95, d.r * 0.4);

  if (e.type === 'crawler') {
    const wig = Math.sin(G.time * 14 + e.seed) * 2;
    ctx.strokeStyle = '#2e7d54';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x - d.r * 0.7, y + i * 4);
      ctx.lineTo(x - d.r - 4, y + i * 4 + wig * (i ? 1 : -1));
      ctx.moveTo(x + d.r * 0.7, y + i * 4);
      ctx.lineTo(x + d.r + 4, y + i * 4 - wig * (i ? 1 : -1));
      ctx.stroke();
    }
    ctx.fillStyle = '#2e9e63';
    ctx.beginPath(); ctx.ellipse(x, y + 2, d.r, d.r * 0.72, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#69f0ae';
    ctx.beginPath(); ctx.ellipse(x, y, d.r * 0.9, d.r * 0.62, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#1b5e3b';
    ctx.beginPath(); ctx.ellipse(x - d.r * 0.45, y, d.r * 0.42, d.r * 0.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5252';
    ctx.beginPath();
    ctx.arc(x + d.r * 0.4, y - 2, 1.8, 0, 7);
    ctx.arc(x + d.r * 0.4, y + 2.5, 1.8, 0, 7);
    ctx.fill();
  } else if (e.type === 'ransom') {
    // 六角重裝
    ctx.fillStyle = '#7f1d1d';
    hexPath(x, y + 3, d.r);
    ctx.fill();
    ctx.fillStyle = '#d32f2f';
    hexPath(x, y, d.r);
    ctx.fill();
    ctx.strokeStyle = '#801515';
    ctx.lineWidth = 2;
    hexPath(x, y, d.r);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - d.r * 0.6, y); ctx.lineTo(x + d.r * 0.6, y);
    ctx.moveTo(x, y - d.r * 0.6); ctx.lineTo(x, y + d.r * 0.6);
    ctx.stroke();
    // 鎖頭圖示
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.arc(x, y - 2, 3.4, Math.PI, 0); ctx.fill();
    ctx.fillRect(x - 4.4, y - 2, 8.8, 6.5);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(x - 1, y, 2, 3.4);
  } else if (e.type === 'zero') {
    ctx.globalAlpha = e.revealT > 0 ? 0.95 : 0.4;
    ctx.fillStyle = '#5e35b1';
    ctx.beginPath(); ctx.ellipse(x, y + 3, d.r, d.r * 0.7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#b388ff';
    ctx.beginPath(); ctx.ellipse(x, y, d.r * 0.9, d.r * 0.62, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ede7f6';
    ctx.beginPath();
    ctx.arc(x - 3.5, y - 2, 2, 0, 7);
    ctx.arc(x + 3.5, y - 2, 2, 0, 7);
    ctx.fill();
    if (e.revealT > 0) {
      ctx.strokeStyle = '#e6d9ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(x, y, d.r + 3, d.r * 0.7 + 3, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (e.type === 'boss') {
    const pulse = 1 + Math.sin(G.time * 5) * 0.04;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    // 尖刺
    ctx.fillStyle = '#6a1b9a';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + G.time * 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * d.r * 0.8, Math.sin(a) * d.r * 0.8);
      ctx.lineTo(Math.cos(a + 0.2) * d.r * 1.25, Math.sin(a + 0.2) * d.r * 1.25);
      ctx.lineTo(Math.cos(a + 0.4) * d.r * 0.8, Math.sin(a + 0.4) * d.r * 0.8);
      ctx.fill();
    }
    ctx.fillStyle = '#4a148c';
    octPath(0, 3, d.r);
    ctx.fill();
    ctx.fillStyle = '#8e24aa';
    octPath(0, 0, d.r);
    ctx.fill();
    ctx.strokeStyle = '#e040fb';
    ctx.lineWidth = 2.4;
    octPath(0, 0, d.r * 0.72);
    ctx.stroke();
    // 核心
    ctx.drawImage(makeGlow('#e040fb', 64), -14, -14, 28, 28);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#e040fb';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
    ctx.restore();
  }

  // 受擊閃白
  if (e.flashT > 0) {
    ctx.globalAlpha = Math.min(1, e.flashT * 7);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, d.r + 2, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // 凍結
  if (e.freezeT > 0) {
    ctx.strokeStyle = 'rgba(140,220,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, d.r + 4, d.r * 0.8 + 4, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = 'rgba(140,220,255,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y, d.r + 4, d.r * 0.8 + 4, 0, 0, 7); ctx.fill();
  }
  // 減速標示
  if (e.slowT > 0) {
    ctx.fillStyle = 'rgba(79,195,247,0.8)';
    ctx.beginPath();
    ctx.moveTo(x - d.r, y - d.r - 2);
    ctx.lineTo(x - d.r + 5, y - d.r + 3);
    ctx.lineTo(x - d.r - 5, y - d.r + 3);
    ctx.fill();
  }
  // 血條
  if (e.hp < e.maxhp || d.boss) {
    const bw = d.boss ? 60 : 26, bh = d.boss ? 6 : 4;
    const bx = x - bw / 2, by = y - d.r - (d.boss ? 16 : 10);
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#37474f';
    ctx.fillRect(bx, by, bw, bh);
    const pct = clamp(e.hp / e.maxhp, 0, 1);
    ctx.fillStyle = pct > 0.5 ? '#69f0ae' : (pct > 0.25 ? '#ffd54f' : '#ff5252');
    ctx.fillRect(bx, by, bw * pct, bh);
  }
}
function hexPath(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + i * Math.PI / 3;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.9;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
function octPath(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + i * Math.PI / 4;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r * 0.9;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ---------- 繪製：核心 ----------
function drawCore() {
  const x = G.corePos[0], y = G.corePos[1];
  drawShadow(x, y + 16, 24, 9);
  drawBase(x, y, 20, 12, '#1e5a8a');
  const pulse = 0.75 + Math.sin(G.time * 3) * 0.25;
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(x, y - 12, 26 * pulse, '#00e5ff', 0.7);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#062c3d';
  octPath(x, y - 12, 11);
  ctx.fill();
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 2;
  octPath(x, y - 12, 11);
  ctx.stroke();
  ctx.fillStyle = '#aef6ff';
  ctx.beginPath(); ctx.arc(x, y - 12, 4 + pulse * 1.5, 0, 7); ctx.fill();
  // 血量環
  ctx.strokeStyle = G.lives > 6 ? '#2ee6a6' : '#ff5252';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y - 12, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (G.lives / 20));
  ctx.stroke();
}

// ---------- 主繪製 ----------
function draw() {
  ctx.drawImage(G.bgCanvas, 0, 0);

  // 选中塔的射程
  if (G.selTower) {
    const d = TOWERS[G.selTower.type], lv = G.selTower.lv - 1;
    ctx.fillStyle = rgba(d.color, 0.07);
    ctx.strokeStyle = rgba(d.color, 0.55);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(G.selTower.x, G.selTower.y, d.range[lv], d.range[lv] * 0.85, 0, 0, 7);
    ctx.fill(); ctx.stroke();
  }
  // 建塔選單格提示
  if (G.menuCell) {
    ctx.strokeStyle = '#2ee6a6';
    ctx.lineWidth = 2;
    ctx.strokeRect(G.menuCell.c * CELL + 3, G.menuCell.r * CELL + 3, CELL - 6, CELL - 6);
    ctx.fillStyle = 'rgba(46,230,166,0.12)';
    ctx.fillRect(G.menuCell.c * CELL + 3, G.menuCell.r * CELL + 3, CELL - 6, CELL - 6);
  }

  drawCore();

  // 塔（依 y 排序製造前后遮擋）
  const towers = G.towers.slice().sort((a, b) => a.y - b.y);
  for (const t of towers) drawTower(t);

  // 敵人
  const enemies = G.enemies.slice().sort((a, b) => a.y - b.y);
  for (const e of enemies) drawEnemy(e);

  // 飛彈
  for (const m of G.missiles) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.ang);
    ctx.fillStyle = '#ff7043';
    ctx.beginPath();
    ctx.moveTo(8, 0); ctx.lineTo(-6, -3.5); ctx.lineTo(-6, 3.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd180';
    ctx.fillRect(-8, -1.6, 4, 3.2);
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(m.x - Math.cos(m.ang) * 9, m.y - Math.sin(m.ang) * 9, 7, '#ff7043', 0.8);
    ctx.globalCompositeOperation = 'source-over';
  }

  // 雷射光束（雙層描邊光暈）
  for (const b of G.beams) {
    const a = 1 - b.t / b.dur;
    ctx.globalAlpha = a;
    ctx.strokeStyle = rgba(b.color, 0.35);
    ctx.lineWidth = b.w + 4;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = b.w;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 擴散環
  for (const r of G.rings) {
    const p = r.t / r.dur;
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = rgba(r.color, 0.8);
    ctx.lineWidth = 3 * (1 - p) + 1;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r + (r.maxR - r.r) * p, (r.r + (r.maxR - r.r) * p) * 0.8, 0, 0, 7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 粒子（無 shadowBlur，小型發光用預烘焙貼圖）
  for (const p of G.parts) {
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.5, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Floating 文字
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px "Microsoft JhengHei",sans-serif';
  for (const t of G.texts) {
    const a = 1 - t.t / t.dur;
    ctx.globalAlpha = a;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(t.txt, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.txt, t.x, t.y);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';

  // 暫停提示
  if (G.paused && G.phase !== 'menu' && G.phase !== 'over') {
    ctx.fillStyle = 'rgba(4,8,16,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px "Microsoft JhengHei",sans-serif';
    ctx.fillStyle = '#7fdcff';
    ctx.fillText('⏸ 已暫停', W / 2, H / 2);
    ctx.textAlign = 'left';
  }
}

// ---------- HUD ----------
function updateHud() {
  hudMoney.textContent = '💰 ' + G.gold;
  hudLives.textContent = '❤ ' + G.lives;
  hudWave.textContent = '波次 ' + G.wave + '/' + G.maxWave;
  if (G.phase === 'prep') {
    waveInfo.textContent = '下一波倒數 ' + Math.ceil(G.countdown) + ' 秒';
    btnEarly.classList.remove('hidden');
    btnEarly.textContent = '提前出擊 +$' + Math.ceil(G.countdown) * 3;
  } else if (G.phase === 'wave') {
    waveInfo.textContent = '敵人中：' + G.enemies.length + '　待出兵：' + G.spawnQueue.length;
    btnEarly.classList.add('hidden');
  } else {
    waveInfo.textContent = G.mapIdx === 0 ? '經典 S 型機房' : '雙入口匯流機房';
    btnEarly.classList.add('hidden');
  }
  if (G.empCd > 0) {
    btnEmp.classList.add('cooling');
    empCd.textContent = Math.ceil(G.empCd) + 's';
  } else {
    btnEmp.classList.remove('cooling');
    empCd.textContent = 'READY';
  }
}

// ---------- 選單 UI ----------
function closeMenus() {
  buildMenu.classList.add('hidden');
  towerPanel.classList.add('hidden');
  G.menuCell = null; G.selTower = null;
}
function openBuildMenu(c, r, cx, cy) {
  G.selTower = null;
  G.menuCell = { c: c, r: r };
  buildMenu.classList.remove('hidden');
  const bx = clamp(cx + 14, 4, W - 200), by = clamp(cy - 60, 4, H - 210);
  buildMenu.style.left = bx + 'px';
  buildMenu.style.top = by + 'px';
  towerPanel.classList.add('hidden');
}
function openTowerPanel(t) {
  G.menuCell = null;
  G.selTower = t;
  buildMenu.classList.add('hidden');
  refreshTowerPanel();
  towerPanel.classList.remove('hidden');
  const bx = clamp(t.x + 26, 4, W - 200), by = clamp(t.y - 70, 4, H - 190);
  towerPanel.style.left = bx + 'px';
  towerPanel.style.top = by + 'px';
}
function refreshTowerPanel() {
  const t = G.selTower; if (!t) return;
  const d = TOWERS[t.type], lv = t.lv - 1;
  tpName.textContent = d.name + '  Lv.' + t.lv;
  tpName.style.color = d.color;
  let s = '';
  if (t.type === 'firewall') {
    s += '減速：' + Math.round(d.slow[lv] * 100) + '%<br>';
    s += '燒傷：' + d.dps[lv] + '/秒<br>';
    s += '範圍：' + d.range[lv];
  } else if (t.type === 'waf') {
    s += '射速：' + d.rate[lv] + '/秒<br>';
    s += '傷害：' + d.dmg[lv] + '（暴擊 ' + Math.round(d.crit[lv] * 100) + '% ×2）<br>';
    s += '範圍：' + d.range[lv];
  } else if (t.type === 'edr') {
    s += '發射：' + d.rate[lv] + '/秒<br>';
    s += '爆炸傷害：' + d.dmg[lv] + '（AOE ' + d.aoe[lv] + '）<br>';
    s += '範圍：' + d.range[lv];
  } else {
    s += '攻速光環：+' + Math.round(d.buff[lv] * 100) + '%<br>';
    s += '反隱形半徑：' + d.range[lv];
  }
  s += '<br>出售價值：$' + sellValue(t);
  tpStats.innerHTML = s;
  if (t.lv >= 3) {
    btnUpgrade.textContent = '已滿級';
    btnUpgrade.disabled = true;
  } else {
    const cost = d.up[lv];
    btnUpgrade.textContent = '升級 $' + cost;
    btnUpgrade.disabled = G.gold < cost;
  }
}
function sellValue(t) { return Math.floor(t.invested * 0.6); }

// ---------- 輸入 ----------
function canvasPos(ev) {
  const rect = cv.getBoundingClientRect();
  return [(ev.clientX - rect.left) * (W / rect.width), (ev.clientY - rect.top) * (H / rect.height)];
}
cv.addEventListener('click', ev => {
  ac();
  if (G.phase === 'menu' || G.phase === 'over') return;
  const p = canvasPos(ev);
  const x = p[0], y = p[1];
  // 點塔？
  for (const t of G.towers) {
    if (dist2(x, y, t.x, t.y) < 24 * 24) { openTowerPanel(t); return; }
  }
  // 點空地？
  const c = Math.floor(x / CELL), r = Math.floor(y / CELL);
  if (c >= 0 && c < COLS && r >= 0 && r < ROWS && !G.blocked[r * COLS + c] && !G.occupied[key(c, r)]) {
    openBuildMenu(c, r, x, y);
    return;
  }
  closeMenus();
});
document.querySelectorAll('.bmBtn').forEach(btn => {
  btn.addEventListener('click', () => {
    const type = btn.getAttribute('data-t');
    if (!G.menuCell) return;
    const d = TOWERS[type];
    if (G.gold < d.cost) {
      floatText((G.menuCell.c + 0.5) * CELL, (G.menuCell.r + 0.2) * CELL, '金幣不足！', '#ff5252');
      beep(140, 0.12, 'square', 0.04);
      return;
    }
    G.gold -= d.cost;
    const t = {
      type: type, lv: 1, cd: 0, angle: -Math.PI / 2, buff: 1,
      c: G.menuCell.c, r: G.menuCell.r,
      x: (G.menuCell.c + 0.5) * CELL, y: (G.menuCell.r + 0.5) * CELL,
      invested: d.cost
    };
    G.towers.push(t);
    G.occupied[key(t.c, t.r)] = t;
    sfx.build();
    burst(t.x, t.y, d.color, 8);
    closeMenus();
  });
});
bmClose.addEventListener('click', closeMenus);
tpClose.addEventListener('click', closeMenus);
btnUpgrade.addEventListener('click', () => {
  const t = G.selTower; if (!t || t.lv >= 3) return;
  const cost = TOWERS[t.type].up[t.lv - 1];
  if (G.gold < cost) return;
  G.gold -= cost;
  t.lv++;
  t.invested += cost;
  sfx.up();
  burst(t.x, t.y, '#ffd54f', 10);
  G.rings.push({ x: t.x, y: t.y, r: 6, maxR: 40, t: 0, dur: 0.4, color: '#ffd54f' });
  refreshTowerPanel();
});
btnSell.addEventListener('click', () => {
  const t = G.selTower; if (!t) return;
  G.gold += sellValue(t);
  delete G.occupied[key(t.c, t.r)];
  G.towers = G.towers.filter(x => x !== t);
  floatText(t.x, t.y - 16, '+$' + sellValue(t), '#ffd54f');
  sfx.sell();
  closeMenus();
});
btnEarly.addEventListener('click', () => {
  if (G.phase !== 'prep') return;
  const bonus = Math.ceil(G.countdown) * 3;
  G.gold += bonus;
  floatText(W / 2, 120, '提前出擊獎勵 +$' + bonus, '#7dffc9');
  startWave();
});
btnSpeed.addEventListener('click', () => {
  G.speed = G.speed === 1 ? 2 : 1;
  btnSpeed.textContent = G.speed + 'x';
  btnSpeed.classList.toggle('on', G.speed === 2);
});
btnPause.addEventListener('click', () => {
  G.paused = !G.paused;
  btnPause.textContent = G.paused ? '▶' : '⏸';
  btnPause.classList.toggle('on', G.paused);
});
btnMute.addEventListener('click', () => {
  muted = !muted;
  btnMute.textContent = muted ? '🔇' : '🔊';
});
btnEmp.addEventListener('click', castEmp);
document.querySelectorAll('.mapBtn').forEach(btn => {
  btn.addEventListener('click', () => {
    ac();
    newGame(parseInt(btn.getAttribute('data-map'), 10));
  });
});
btnRestart.addEventListener('click', () => {
  overlayEnd.classList.add('hidden');
  G.phase = 'menu';
  overlayStart.classList.remove('hidden');
});

// ---------- 主循環 ----------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (G.phase === 'prep' || G.phase === 'wave') {
    if (!G.paused) {
      // 2x 加速：跑兩個子步長確保穩定
      const steps = G.speed;
      for (let i = 0; i < steps; i++) update(dt);
    }
    draw();
  } else if (G.bgCanvas) {
    draw();
  }
}
requestAnimationFrame(loop);
