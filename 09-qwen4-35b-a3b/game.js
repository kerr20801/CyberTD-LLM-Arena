/* ============================================================
   Cyber Defense TD — 2.5D 資安機房塔防
   傳統 script（非 ES module），雙擊 index.html 即可玩
   效能原則：鎖定 1x DPR、無 shadowBlur、發光採預烘焙貼圖＋雙層描邊
   ============================================================ */
(function () {
'use strict';

/* ================= DOM ================= */
var cv = document.getElementById('game');
var ctx = cv.getContext('2d');
function $(id) { return document.getElementById(id); }

var uiGold = $('ui-gold'), uiLives = $('ui-lives'), uiWave = $('ui-wave'), uiMap = $('ui-map');
var btnS1 = $('btn-speed1'), btnS2 = $('btn-speed2'), btnPause = $('btn-pause'), btnMute = $('btn-mute');
var empBtn = $('emp-btn'), empCdEl = $('emp-cd'), nextBtn = $('next-wave-btn');
var buildMenu = $('build-menu'), towerMenu = $('tower-menu');
var tmName = $('tm-name'), tmInfo = $('tm-info'), tmUp = $('tm-upgrade'), tmSell = $('tm-sell');
var overlay = $('overlay'), ovTitle = $('ov-title'), ovSub = $('ov-sub');
var ovMaps = $('ov-maps'), ovRetry = $('ov-retry');
var mapBtns = [$('map-btn-0'), $('map-btn-1')];
var buildBtns = buildMenu.querySelectorAll('.build-btn');

/* ================= 常數 ================= */
var TILE = 40, COLS = 24, ROWS = 15, W = COLS * TILE, H = ROWS * TILE;
var TAU = Math.PI * 2;
var EMP_CD = 45;

/* ================= 工具 ================= */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
function rgba(hex, a) {
  var n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function seededRand(seed) {
  return function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
}
function rotTo(cur, want, dt, sp) {
  var d = ((want - cur + Math.PI) % TAU + TAU) % TAU - Math.PI;
  var m = sp * dt;
  if (Math.abs(d) <= m) return want;
  return cur + (d > 0 ? 1 : -1) * m;
}

/* ---- 預烘焙發光貼圖（取代 shadowBlur，效能友好）---- */
var glowCache = {};
function glowTex(hex) {
  var c = glowCache[hex];
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, rgba(hex, 0.85));
    gr.addColorStop(0.4, rgba(hex, 0.35));
    gr.addColorStop(1, rgba(hex, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glowCache[hex] = c;
  }
  return c;
}
function drawGlow(hex, x, y, r, alpha) {
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.drawImage(glowTex(hex), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

/* ================= 地圖 ================= */
var MAPS = [
  { name: '地圖一・S 型機房通道', decorSeed: 7,
    wps: [[[-1, 2], [21, 2], [21, 6], [2, 6], [2, 11], [24, 11]]] },
  { name: '地圖二・雙入口匯流機房', decorSeed: 13,
    wps: [
      [[-1, 2], [8, 2], [8, 7], [14, 7], [14, 12], [24, 12]],
      [[-1, 12], [14, 12], [24, 12]]
    ] }
];

function makePath(wps) {
  var pts = wps.map(function (p) { return { x: (p[0] + 0.5) * TILE, y: (p[1] + 0.5) * TILE }; });
  var cum = [0];
  for (var i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + dist(pts[i].x, pts[i].y, pts[i - 1].x, pts[i - 1].y));
  }
  return { pts: pts, cum: cum, total: cum[cum.length - 1] };
}

function posAt(path, d) {
  var pts = path.pts, cum = path.cum;
  if (d <= 0) {
    return { x: pts[0].x, y: pts[0].y, a: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) };
  }
  for (var i = 1; i < pts.length; i++) {
    if (d <= cum[i]) {
      var t = (d - cum[i - 1]) / (cum[i] - cum[i - 1]);
      var A = pts[i - 1], B = pts[i];
      return { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t,
               a: Math.atan2(B.y - A.y, B.x - A.x) };
    }
  }
  var L = pts[pts.length - 2], R = pts[pts.length - 1];
  return { x: R.x, y: R.y, a: Math.atan2(R.y - L.y, R.x - L.x) };
}

function pathTiles(wps) {
  var out = [];
  for (var i = 0; i < wps.length - 1; i++) {
    var c = wps[i][0], r = wps[i][1];
    var c1 = wps[i + 1][0], r1 = wps[i + 1][1];
    var dc = Math.sign(c1 - c), dr = Math.sign(r1 - r);
    out.push(c + ',' + r);
    var guard = 0;
    while ((c !== c1 || r !== r1) && guard++ < 100) { c += dc; r += dr; out.push(c + ',' + r); }
  }
  return out;
}

/* ================= 塔設定 ================= */
var TOWERS = {
  firewall: { key: 'firewall', name: '防火牆塔', color: '#6fd6ff', cost: 80,
    range: 95, dps: 8, slow: 0.42, desc: '範圍減速＋持續低傷害' },
  waf: { key: 'waf', name: 'WAF 雷射塔', color: '#22e9e0', cost: 120,
    range: 140, rate: 5.5, dmg: 9, crit: 0.25, critMul: 2.6, desc: '高射速單體點射・高暴擊' },
  edr: { key: 'edr', name: 'EDR 飛彈塔', color: '#ff7a45', cost: 160,
    range: 180, rate: 0.7, dmg: 46, aoe: 62, desc: '遠程範圍爆炸 AOE・清怪潮' },
  siem: { key: 'siem', name: 'SIEM 雷達塔', color: '#b06cff', cost: 100,
    range: 135, buff: 0.35, desc: '強化周围塔攻速＋反隱形' }
};
function upCost(tw) { return Math.round(tw.cfg.cost * (tw.lv === 1 ? 0.7 : 1.15)); }
function sellVal(tw) { return Math.round(tw.invested * 0.7); }

/* ================= 敵人設定 ================= */
var ETYPES = {
  crawler: { hp: 42,  spd: 85, gold: 6,   r: 10, armor: 0, leak: 1 },
  ransom:  { hp: 280, spd: 38, gold: 16,  r: 15, armor: 5, leak: 2 },
  stealth: { hp: 95,  spd: 68, gold: 12,  r: 11, armor: 1, leak: 1, stealth: true },
  boss:    { hp: 2600, spd: 26, gold: 120, r: 24, armor: 8, leak: 5, boss: true }
};

/* ================= 全域狀態 ================= */
var G = {
  mapIdx: 0, paths: [], blocked: new Set(), decor: [], bg: null,
  towers: [], enemies: [], shots: [], beams: [], parts: [], texts: [], occ: {},
  gold: 0, lives: 20, wave: 0,
  state: 'menu',            // menu | build | wave | over | win
  speed: 1, paused: false, muted: false,
  time: 0, countdown: 0, waveT: 0, spawnQ: [],
  empCd: 0, empFlash: 0,
  buildAt: null, selTower: null, hover: null, banner: null
};

/* ================= 音效（Web Audio 合成） ================= */
var AC = null, noiseBuf = null;
function ensureAudio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(f, dur, type, vol, f2) {
  if (G.muted || !AC) return;
  var t = AC.currentTime;
  var o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(AC.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noiseHit(dur, vol) {
  if (G.muted || !AC) return;
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, Math.floor(AC.sampleRate * 0.5), AC.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  var t = AC.currentTime;
  var s = AC.createBufferSource(); s.buffer = noiseBuf;
  var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  var g = AC.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(AC.destination);
  s.start(t); s.stop(t + dur);
}
var sfxGate = {};
function sfx(name) {
  var now = performance.now();
  var gaps = { shoot: 70, boom: 90, kill: 60, build: 0, sell: 0, wave: 0,
               emp: 0, deny: 150, leak: 250, win: 0, lose: 0 };
  var gap = gaps[name] != null ? gaps[name] : 80;
  if (sfxGate[name] && now - sfxGate[name] < gap) return;
  sfxGate[name] = now;
  switch (name) {
    case 'shoot': tone(950, 0.06, 'square', 0.035, 320); break;
    case 'boom':  noiseHit(0.35, 0.22); tone(120, 0.3, 'sawtooth', 0.14, 40); break;
    case 'kill':  tone(480, 0.12, 'triangle', 0.07, 900); break;
    case 'build': tone(420, 0.09, 'triangle', 0.12, 640); tone(660, 0.14, 'triangle', 0.09, 990); break;
    case 'sell':  tone(660, 0.09, 'triangle', 0.1, 330); tone(330, 0.12, 'triangle', 0.08, 220); break;
    case 'up':    tone(520, 0.08, 'square', 0.08, 780); tone(780, 0.12, 'square', 0.07, 1180); break;
    case 'wave':  tone(196, 0.25, 'sawtooth', 0.1, 392); tone(392, 0.3, 'sawtooth', 0.08, 196); break;
    case 'emp':   tone(1400, 0.5, 'sine', 0.16, 90); noiseHit(0.4, 0.15); break;
    case 'deny':  tone(180, 0.12, 'square', 0.08, 120); break;
    case 'leak':  tone(300, 0.3, 'sawtooth', 0.14, 80); break;
    case 'win':   tone(523, 0.16, 'triangle', 0.12); tone(659, 0.16, 'triangle', 0.12); tone(784, 0.4, 'triangle', 0.14); break;
    case 'lose':  tone(392, 0.3, 'sawtooth', 0.12, 200); tone(200, 0.6, 'sawtooth', 0.12, 60); break;
  }
}

/* ================= 載入地圖 ================= */
function loadMap(i) {
  var M = MAPS[i];
  G.mapIdx = i;
  G.paths = M.wps.map(makePath);
  var set = new Set();
  M.wps.forEach(function (w) { pathTiles(w).forEach(function (k) { set.add(k); }); });
  G.blocked = set;
  G.occ = {}; G.towers = []; G.enemies = []; G.shots = [];
  G.beams = []; G.parts = []; G.texts = [];
  G.decor = [];
  var rnd = seededRand(M.decorSeed), guard = 0;
  while (G.decor.length < 6 && guard++ < 300) {
    var c = 1 + Math.floor(rnd() * (COLS - 2));
    var r = 1 + Math.floor(rnd() * (ROWS - 2));
    var k = c + ',' + r;
    if (set.has(k)) continue;
    var dup = false;
    for (var j = 0; j < G.decor.length; j++) {
      if (Math.abs(G.decor[j].c - c) + Math.abs(G.decor[j].r - r) < 2) { dup = true; break; }
    }
    if (dup) continue;
    G.decor.push({ c: c, r: r, style: Math.floor(rnd() * 3) });
    set.add(k);
  }
  G.bg = renderBG();
  uiMap.textContent = M.name;
}

/* ---- 背景（預繪製，含地板/通道/機櫃/進出口）---- */
function renderBG() {
  var c = document.createElement('canvas');
  c.width = W; c.height = H;
  var g = c.getContext('2d');

  var grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0e1a30');
  grad.addColorStop(1, '#0a1424');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // 地板磁磚
  for (var r = 0; r < ROWS; r++) {
    for (var cc = 0; cc < COLS; cc++) {
      if (G.blocked.has(cc + ',' + r)) continue;
      g.fillStyle = (cc + r) % 2 ? '#152438' : '#182a44';
      g.fillRect(cc * TILE + 1, r * TILE + 1, TILE - 2, TILE - 2);
      g.fillStyle = 'rgba(140,190,255,0.05)';
      g.fillRect(cc * TILE + 1, r * TILE + 1, TILE - 2, 2);
    }
  }

  // 通道
  G.paths.forEach(function (path) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    var trace = function () {
      g.beginPath();
      path.pts.forEach(function (p, i) { i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); });
      g.stroke();
    };
    g.strokeStyle = '#0a1120'; g.lineWidth = TILE * 0.8; trace();
    g.strokeStyle = '#132239'; g.lineWidth = TILE * 0.64; trace();
    g.strokeStyle = 'rgba(64,220,255,0.08)'; g.lineWidth = TILE * 0.64; trace();
    g.strokeStyle = 'rgba(64,220,255,0.3)'; g.lineWidth = 2;
    g.setLineDash([10, 12]); trace(); g.setLineDash([]);
  });

  // 裝飾機櫃
  G.decor.forEach(function (d) { drawServerBG(g, d); });

  // 入口 / 核心
  var seen = {};
  G.paths.forEach(function (path) {
    var p0 = path.pts[0], pN = path.pts[path.pts.length - 1];
    var ex = clamp(p0.x, 14, W - 14), ey = clamp(p0.y, 14, H - 14);
    if (!seen['in' + ex + ',' + ey]) { seen['in' + ex + ',' + ey] = 1; drawPortalBG(g, ex, ey, '#ff5d5d'); }
    var xx = clamp(pN.x, 14, W - 14), yy = clamp(pN.y, 14, H - 14);
    if (!seen['out' + xx + ',' + yy]) { seen['out' + xx + ',' + yy] = 1; drawCoreBG(g, xx, yy); }
  });
  return c;
}

function drawServerBG(g, d) {
  var x = d.c * TILE, y = d.r * TILE;
  // 側面厚度
  g.fillStyle = '#0c1526';
  g.fillRect(x + 6, y + 8, 28, 30);
  // 正面
  var grad = g.createLinearGradient(0, y + 2, 0, y + 34);
  grad.addColorStop(0, '#2a3d5e'); grad.addColorStop(1, '#1a2a46');
  g.fillStyle = grad;
  g.fillRect(x + 6, y + 2, 28, 30);
  g.strokeStyle = '#3d5c8e'; g.lineWidth = 1;
  g.strokeRect(x + 6.5, y + 2.5, 27, 29);
  // 機架層
  var led = ['#39e07a', '#ffb84d', '#4dc3ff'][d.style];
  for (var i = 0; i < 3; i++) {
    g.fillStyle = '#12203a';
    g.fillRect(x + 9, y + 6 + i * 9, 22, 6);
    g.fillStyle = led;
    g.fillRect(x + 11, y + 8 + i * 9, 3, 2);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(x + 17, y + 8 + i * 9, 12, 1);
  }
}

function drawPortalBG(g, x, y, color) {
  g.drawImage(glowTex(color), x - 26, y - 26, 52, 52);
  g.fillStyle = '#060a12';
  g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill();
  g.strokeStyle = color; g.lineWidth = 2.5;
  g.beginPath(); g.arc(x, y, 12, 0, TAU); g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - 4, y - 5); g.lineTo(x + 5, y); g.lineTo(x - 4, y + 5);
  g.closePath(); g.fill();
}

function drawCoreBG(g, x, y) {
  g.drawImage(glowTex('#39e07a'), x - 26, y - 26, 52, 52);
  g.fillStyle = '#0a1a12';
  g.beginPath(); g.arc(x, y, 13, 0, TAU); g.fill();
  g.strokeStyle = '#39e07a'; g.lineWidth = 2;
  g.beginPath(); g.arc(x, y, 13, 0, TAU); g.stroke();
  // 核心水晶
  g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
  var gr = g.createLinearGradient(-6, -6, 6, 6);
  gr.addColorStop(0, '#b8ffd8'); gr.addColorStop(1, '#1f9c55');
  g.fillStyle = gr; g.fillRect(-5, -5, 10, 10);
  g.restore();
}

/* ================= 敵人 ================= */
function Enemy(type, pathIdx) {
  var t = ETYPES[type];
  var scale = 1 + (G.wave - 1) * 0.22;
  this.type = type; this.t = t;
  this.path = G.paths[pathIdx % G.paths.length];
  this.d = 0;
  this.hp = t.hp * scale; this.maxhp = this.hp;
  this.gold = t.gold;
  this.slowT = 0; this.slowAmt = 0;
  this.freezeT = 0; this.flash = 0;
  this.dead = false; this.leaked = false;
  this.revealed = !t.stealth;
  this.x = this.path.pts[0].x; this.y = this.path.pts[0].y; this.a = 0;
  this.seed = Math.random() * 10;
}
Enemy.prototype.hit = function (dmg, pierce) {
  if (this.dead) return;
  if (!pierce) dmg = Math.max(1, dmg - this.t.armor);
  this.hp -= dmg;
  this.flash = 1;
  if (this.hp <= 0) killEnemy(this);
};
Enemy.prototype.update = function (dt) {
  if (this.flash > 0) this.flash -= dt * 5;
  if (this.freezeT > 0) {
    this.freezeT -= dt;
  } else {
    var sp = this.t.spd;
    if (this.slowT > 0) { this.slowT -= dt; sp *= (1 - this.slowAmt); }
    else this.slowAmt = 0;
    this.d += sp * dt;
  }
  if (this.d >= this.path.total) {
    this.leaked = true;
    G.lives -= this.t.leak || 1;
    addText(clamp(this.x, 30, W - 30), clamp(this.y, 30, H - 30), '-' + (this.t.leak || 1) + ' ❤', '#ff6a6a');
    sfx('leak');
    if (G.lives <= 0) { G.lives = 0; gameOver(); }
    return;
  }
  var p = posAt(this.path, this.d);
  this.x = p.x; this.y = p.y; this.a = p.a;
};

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true;
  G.gold += e.gold;
  addText(e.x, e.y - e.t.r - 8, '+$' + e.gold, '#ffd76a');
  spawnBurst(e.x, e.y, e.t.boss ? '#b06cff' : '#8ef07a', e.t.boss ? 26 : 10, 130, e.t.boss ? 4 : 2.5, 0.5);
  if (e.t.boss) G.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, g: 0, life: 0.4, max: 0.4, color: '#c99aff', size: 42, glow: true });
  sfx('kill');
}

/* ================= 防禦塔 ================= */
function Tower(type, c, r) {
  this.type = type;
  this.cfg = TOWERS[type];
  this.lv = 1;
  this.c = c; this.r = r;
  this.x = (c + 0.5) * TILE;
  this.y = (r + 0.5) * TILE;
  this.cd = 0;
  this.angle = -Math.PI / 2;
  this.invested = this.cfg.cost;
  this.recoil = 0;
  this.spin = Math.random() * TAU;
  this.pulse = Math.random() * 6;
  this.buff = 1;
}
Tower.prototype.range = function () { return this.cfg.range * (1 + 0.1 * (this.lv - 1)); };
Tower.prototype.dmgMul = function () { return 1 + 0.6 * (this.lv - 1); };
Tower.prototype.rateMul = function () { return 1 + 0.18 * (this.lv - 1); };

Tower.prototype.update = function (dt) {
  var cfg = this.cfg;
  this.pulse += dt;
  this.recoil = Math.max(0, this.recoil - dt * 6);

  if (this.type === 'siem') { this.spin += dt * 2; return; }

  if (this.type === 'firewall') {
    var rng = this.range(), slowAmt = cfg.slow + 0.06 * (this.lv - 1);
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.dead || e.leaked) continue;
      if (e.t.stealth && !e.revealed) continue;
      if (dist(e.x, e.y, this.x, this.y) > rng) continue;
      e.hp -= cfg.dps * this.dmgMul() * dt;
      e.flash = Math.max(e.flash, 0.25);
      if (e.hp <= 0) killEnemy(e);
      else {
        e.slowT = 0.35;
        if (slowAmt > e.slowAmt) e.slowAmt = slowAmt;
        if (Math.random() < dt * 2.5) {
          spawnPart(e.x + (Math.random() * 16 - 8), e.y + (Math.random() * 10 - 5), '#bfeaff', 0.5, 16, 1.8, 0);
        }
      }
    }
    return;
  }

  // waf / edr
  this.cd -= dt;
  if (this.cd > 0) return;
  var rate = cfg.rate * this.rateMul() * this.buff;
  var tgt = findTarget(this, this.range());
  if (!tgt) { this.cd = 0.06; return; }
  this.angle = rotTo(this.angle, Math.atan2(tgt.y - this.y, tgt.x - this.x), dt, 14);
  this.cd = 1 / rate;
  this.recoil = 1;

  if (this.type === 'waf') {
    var dmg = cfg.dmg * this.dmgMul();
    var crit = Math.random() < cfg.crit + 0.05 * (this.lv - 1);
    if (crit) dmg *= cfg.critMul;
    tgt.hit(dmg);
    var mx = this.x + Math.cos(this.angle) * 20;
    var my = this.y - 10 + Math.sin(this.angle) * 20;
    G.beams.push({ x1: mx, y1: my, x2: tgt.x, y2: tgt.y, t: 0.09, max: 0.09, color: cfg.color, crit: crit });
    spawnBurst(tgt.x, tgt.y, cfg.color, crit ? 8 : 4, 90, 2, 0.3);
    if (crit) addText(tgt.x, tgt.y - 18, '暴擊!' + Math.round(dmg), '#ffffff');
    sfx('shoot');
  } else { // edr
    G.shots.push({ x: this.x, y: this.y - 14, tgt: tgt, tx: tgt.x, ty: tgt.y,
                   spd: 300, dmg: cfg.dmg * this.dmgMul(), aoe: cfg.aoe + 6 * (this.lv - 1),
                   a: this.angle, done: false });
    sfx('shoot');
  }
};

function findTarget(tw, range) {
  var best = null, bd = -1;
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (e.dead || e.leaked) continue;
    if (e.t.stealth && !e.revealed) continue;
    var dx = e.x - tw.x, dy = e.y - tw.y;
    if (dx * dx + dy * dy > range * range) continue;
    if (e.d > bd) { bd = e.d; best = e; }
  }
  return best;
}

/* ---- 飛彈 ---- */
function updateMissile(m, dt) {
  if (m.tgt && !m.tgt.dead && !m.tgt.leaked) { m.tx = m.tgt.x; m.ty = m.tgt.y; }
  var d = dist(m.x, m.y, m.tx, m.ty);
  var step = m.spd * dt;
  if (d <= step || d < 5) { m.done = true; explode(m.tx, m.ty, m.dmg, m.aoe); return; }
  m.a = Math.atan2(m.ty - m.y, m.tx - m.x);
  m.x += Math.cos(m.a) * step;
  m.y += Math.sin(m.a) * step;
  if (Math.random() < dt * 30) {
    spawnPart(m.x - Math.cos(m.a) * 7, m.y - Math.sin(m.a) * 7, '#ffab6b', 0.25, 14, 2, 0);
  }
}

function explode(x, y, dmg, aoe) {
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (e.dead || e.leaked) continue;
    if (e.t.stealth && !e.revealed) continue;
    var d = dist(x, y, e.x, e.y);
    if (d <= aoe + e.t.r) {
      var f = 1 - 0.5 * (d / (aoe + e.t.r));
      e.hit(dmg * f);
    }
  }
  spawnBurst(x, y, '#ff9a4d', 16, 150, 3, 0.5);
  spawnBurst(x, y, '#ffd76a', 10, 90, 2, 0.35);
  G.parts.push({ x: x, y: y, vx: 0, vy: 0, g: 0, life: 0.25, max: 0.25, color: '#ffb060', size: aoe * 0.55, glow: true });
  sfx('boom');
}

/* ---- 粒子 / 文字 ---- */
function spawnPart(x, y, color, life, spd, size, g) {
  var a = Math.random() * TAU, v = spd * (0.3 + Math.random() * 0.7);
  G.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: g || 0,
                 life: life * (0.6 + Math.random() * 0.6), max: life, color: color, size: size });
}
function spawnBurst(x, y, color, n, spd, size, life) {
  for (var i = 0; i < n; i++) spawnPart(x, y, color, life, spd, size, 60);
}
function addText(x, y, txt, color) {
  G.texts.push({ x: x, y: y, txt: txt, t: 1, color: color });
}

/* ================= 波次 ================= */
function waveDef(n) {
  var g = [];
  g.push({ type: 'crawler', count: 5 + n * 2, gap: Math.max(0.35, 0.8 - n * 0.04), delay: 0.5 });
  if (n >= 2) g.push({ type: 'ransom', count: Math.floor(n * 0.8) + 1, gap: 2.0, delay: 3 });
  if (n >= 3) g.push({ type: 'stealth', count: 1 + Math.floor(n * 0.9), gap: 1.2, delay: 5 });
  if (n === 5) g.push({ type: 'boss', count: 1, gap: 1, delay: 8 });
  if (n === 10) g.push({ type: 'boss', count: 2, gap: 10, delay: 6 });
  return g;
}

function startWave() {
  G.wave++;
  G.state = 'wave';
  G.waveT = 0;
  var q = [];
  var defs = waveDef(G.wave);
  for (var gi = 0; gi < defs.length; gi++) {
    var g = defs[gi];
    for (var i = 0; i < g.count; i++) {
      q.push({ type: g.type, t: g.delay + i * g.gap, path: i % G.paths.length });
    }
  }
  q.sort(function (a, b) { return a.t - b.t; });
  G.spawnQ = q;
  G.banner = { txt: '⚠ 第 ' + G.wave + ' 波來襲！', t: 2 };
  if (G.wave === 5 || G.wave === 10) G.banner.txt += ' APT 魔王降臨';
  sfx('wave');
}

function nextBonus() { return 25 + G.wave * 5; }

function waveCleared() {
  var bonus = 20 + G.wave * 5;
  G.gold += bonus;
  addText(W / 2, H / 2, '波次清除 +$' + bonus, '#ffd76a');
  if (G.wave >= 10) victory();
  else { G.state = 'build'; G.countdown = 14; }
}

/* ================= EMP 大招 ================= */
function fireEMP() {
  if (G.state !== 'wave' && G.state !== 'build') return;
  if (G.empCd > 0) { sfx('deny'); return; }
  if (!G.enemies.length) {
    addText(W / 2, H / 2 - 40, '目前沒有目標', '#9db6d9');
    sfx('deny');
    return;
  }
  G.empCd = EMP_CD;
  G.empFlash = 0.5;
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    e.freezeT = 3;
    e.revealed = true;   // EMP 現形隱形怪
    e.hit(70, true);     // 忽略護甲
  }
  sfx('emp');
}

/* ================= 遊戲流程 ================= */
function startGame(i) {
  loadMap(i);
  G.gold = 260; G.lives = 20; G.wave = 0;
  G.state = 'build'; G.countdown = 8;
  G.empCd = 0; G.empFlash = 0;
  G.speed = 1; G.paused = false;
  G.spawnQ = []; G.banner = null;
  closeMenus();
  syncSpeedBtns();
  btnPause.textContent = '⏸ 暫停';
  overlay.classList.add('hidden');
  sfx('wave');
}

function showOverlay(title, sub, retry) {
  ovTitle.textContent = title;
  ovSub.textContent = sub;
  ovRetry.classList.toggle('hidden', !retry);
  overlay.classList.remove('hidden');
}
function gameOver() {
  if (G.state === 'over') return;
  G.state = 'over';
  showOverlay('💀 伺服核心遭攻陷', '撐到第 ' + G.wave + ' 波。機房淪陷，重組防線再戰！', true);
  sfx('lose');
}
function victory() {
  G.state = 'win';
  showOverlay('🛡 防禦成功！', '成功抵擋全部 10 波攻擊，機房安全無虞。', true);
  sfx('win');
}

/* ================= 主更新 ================= */
function update(dt) {
  G.time += dt;
  if (G.empFlash > 0) G.empFlash -= dt;
  if (G.empCd > 0) G.empCd -= dt;
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }

  if (G.state === 'build') {
    G.countdown -= dt;
    if (G.countdown <= 0) startWave();
  } else if (G.state === 'wave') {
    G.waveT += dt;
    while (G.spawnQ.length && G.spawnQ[0].t <= G.waveT) {
      var s = G.spawnQ.shift();
      G.enemies.push(new Enemy(s.type, s.path));
    }
    if (!G.spawnQ.length && !G.enemies.length) waveCleared();
  }

  // SIEM 反隱形
  var siems = [];
  for (var i = 0; i < G.towers.length; i++) if (G.towers[i].type === 'siem') siems.push(G.towers[i]);
  for (var j = 0; j < G.enemies.length; j++) {
    var e = G.enemies[j];
    if (!e.t.stealth) continue;
    e.revealed = G.empFlash > 0;
    if (!e.revealed) {
      for (var k = 0; k < siems.length; k++) {
        if (dist(e.x, e.y, siems[k].x, siems[k].y) <= siems[k].range()) { e.revealed = true; break; }
      }
    }
  }

  // SIEM 攻速光環
  for (var a = 0; a < G.towers.length; a++) G.towers[a].buff = 1;
  for (var b = 0; b < siems.length; b++) {
    var s2 = siems[b];
    var amt = s2.cfg.buff + 0.12 * (s2.lv - 1);
    for (var c = 0; c < G.towers.length; c++) {
      var t2 = G.towers[c];
      if (t2 !== s2 && dist(t2.x, t2.y, s2.x, s2.y) <= s2.range()) {
        t2.buff = Math.min(1.8, t2.buff + amt);
      }
    }
  }

  for (var ti = 0; ti < G.towers.length; ti++) G.towers[ti].update(dt);
  for (var ei = 0; ei < G.enemies.length; ei++) G.enemies[ei].update(dt);
  G.enemies = G.enemies.filter(function (e) { return !e.dead && !e.leaked; });

  for (var mi = 0; mi < G.shots.length; mi++) updateMissile(G.shots[mi], dt);
  G.shots = G.shots.filter(function (m) { return !m.done; });

  for (var bi = 0; bi < G.beams.length; bi++) G.beams[bi].t -= dt;
  G.beams = G.beams.filter(function (b) { return b.t > 0; });

  for (var pi = 0; pi < G.parts.length; pi++) {
    var p = G.parts[pi];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
  }
  G.parts = G.parts.filter(function (p) { return p.life > 0; });

  for (var xi = 0; xi < G.texts.length; xi++) { G.texts[xi].t -= dt; G.texts[xi].y -= 24 * dt; }
  G.texts = G.texts.filter(function (t) { return t.t > 0; });
}

/* ================= 繪製：敵人 ================= */
function drawShadow(x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
}

function drawEnemy(e) {
  var r = e.t.r, x = e.x, y = e.y;
  var bob = Math.sin(G.time * 8 + e.seed) * 2;
  drawShadow(x, y + r * 0.75, r * 0.95, r * 0.38);

  ctx.save();
  ctx.translate(x, y + (e.type === 'ransom' ? Math.abs(bob) * -0.5 : bob * 0.4));
  if (e.type === 'stealth' && !e.revealed) ctx.globalAlpha = 0.15;

  if (e.type === 'crawler') drawCrawler(e);
  else if (e.type === 'ransom') drawRansom(e);
  else if (e.type === 'stealth') drawStealth(e);
  else drawBoss(e);

  ctx.restore();

  if (e.freezeT > 0) {
    drawGlow('#8fd9ff', x, y, r * 2.2, 0.55);
    ctx.fillStyle = 'rgba(140,210,255,0.35)';
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(200,240,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, TAU); ctx.stroke();
  } else if (e.slowT > 0) {
    drawGlow('#6fd6ff', x, y, r * 1.7, 0.22);
  }
  if (e.flash > 0) drawGlow('#ffffff', x, y, r * 2.4, Math.min(1, e.flash) * 0.9);

  if (!(e.t.stealth && !e.revealed) && (e.hp < e.maxhp || e.t.boss)) drawHp(e);
}

function drawCrawler(e) {
  ctx.rotate(e.a);
  var t = G.time * 10 + e.seed;
  // 腳
  ctx.strokeStyle = '#2f6b22'; ctx.lineWidth = 2;
  for (var i = 0; i < 3; i++) {
    var px = -6 + i * 6, sw = Math.sin(t + i * 2) * 2.5;
    ctx.beginPath(); ctx.moveTo(px, -4); ctx.lineTo(px - 2 + sw, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px, 4); ctx.lineTo(px - 2 - sw, 9); ctx.stroke();
  }
  // 身體
  ctx.fillStyle = '#79c850';
  ctx.beginPath(); ctx.ellipse(0, 0, 9, 6, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#3f7d2c'; ctx.lineWidth = 1.5; ctx.stroke();
  // 節肢紋
  ctx.fillStyle = '#5aa53a';
  ctx.beginPath(); ctx.ellipse(-3, 0, 3, 4.5, 0, 0, TAU); ctx.fill();
  // 頭 + 紅眼
  ctx.fillStyle = '#2e4a1f';
  ctx.beginPath(); ctx.arc(8, 0, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff5d5d';
  ctx.fillRect(8.5, -2.5, 2, 1.6);
  ctx.fillRect(8.5, 0.9, 2, 1.6);
}

function drawRansom(e) {
  // 重裝機甲本体
  var grad = ctx.createLinearGradient(0, -16, 0, 12);
  grad.addColorStop(0, '#a83a4e'); grad.addColorStop(1, '#5f1f30');
  ctx.fillStyle = grad;
  rr(-12, -16, 24, 26, 6); ctx.fill();
  ctx.strokeStyle = '#3a1020'; ctx.lineWidth = 2; ctx.stroke();
  // 裝甲板
  ctx.fillStyle = '#5b6470';
  rr(-13, -8, 26, 9, 3); ctx.fill();
  ctx.strokeStyle = '#2c333d'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#8b95a3';
  ctx.beginPath(); ctx.arc(-9, -3.5, 1.5, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(9, -3.5, 1.5, 0, TAU); ctx.fill();
  // 獨眼
  ctx.fillStyle = '#ffdf6a';
  ctx.beginPath(); ctx.arc(0, -12, 3.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c22a2a';
  ctx.beginPath(); ctx.arc(0, -12, 1.8, 0, TAU); ctx.fill();
  // 金色鎖頭（勒索象徵）
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 4, 3.5, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  rr(-4.5, 4, 9, 7, 2); ctx.fill();
  ctx.fillStyle = '#8a6a1f';
  ctx.fillRect(-0.8, 6, 1.6, 3);
}

function drawStealth(e) {
  var w = Math.sin(G.time * 5 + e.seed) * 1.5;
  // 幽靈輪廓
  ctx.fillStyle = e.revealed ? 'rgba(126,240,212,0.85)' : 'rgba(126,240,212,0.5)';
  ctx.beginPath();
  ctx.arc(0, -2, 9, Math.PI, 0);
  ctx.lineTo(9, 6 + w);
  ctx.lineTo(5, 3 + w); ctx.lineTo(2, 7 + w);
  ctx.lineTo(-2, 3 + w); ctx.lineTo(-5, 7 - w);
  ctx.lineTo(-9, 3 - w);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = e.revealed ? '#2fae8f' : 'rgba(47,174,143,0.5)';
  ctx.lineWidth = 1.5; ctx.stroke();
  // 發光眼
  drawGlow('#c8fff0', -3.5, -3, 5, 0.8);
  drawGlow('#c8fff0', 3.5, -3, 5, 0.8);
  ctx.fillStyle = '#083a30';
  ctx.beginPath(); ctx.arc(-3.5, -3, 1.6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(3.5, -3, 1.6, 0, TAU); ctx.fill();
}

function drawBoss(e) {
  // 旋轉尖刺
  ctx.save();
  ctx.rotate(G.time * 0.8);
  ctx.fillStyle = '#3a1f5d';
  for (var i = 0; i < 8; i++) {
    ctx.rotate(TAU / 8);
    ctx.beginPath();
    ctx.moveTo(16, -6); ctx.lineTo(29, 0); ctx.lineTo(16, 6);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // 本體
  var g = ctx.createRadialGradient(-6, -8, 4, 0, 0, 22);
  g.addColorStop(0, '#8a5cf0'); g.addColorStop(1, '#241243');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b06cff'; ctx.lineWidth = 2; ctx.stroke();
  // bolts
  ctx.fillStyle = '#5b3fa8';
  for (var b = 0; b < 6; b++) {
    var a = b / 6 * TAU + 0.5;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 15, Math.sin(a) * 15, 2, 0, TAU); ctx.fill();
  }
  // 巨眼
  ctx.fillStyle = '#f5eeff';
  ctx.beginPath(); ctx.ellipse(0, 0, 10, 7, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e03232';
  ctx.beginPath(); ctx.arc(Math.cos(G.time) * 2, Math.sin(G.time * 1.3) * 1.5, 4.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a0505';
  ctx.beginPath(); ctx.arc(Math.cos(G.time) * 2, Math.sin(G.time * 1.3) * 1.5, 2, 0, TAU); ctx.fill();
}

function drawHp(e) {
  var w = e.t.r * 2.2;
  var pct = clamp(e.hp / e.maxhp, 0, 1);
  var x = e.x - w / 2, y = e.y - e.t.r - 13;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 1, y - 1, w + 2, 5);
  ctx.fillStyle = pct > 0.5 ? '#6cf06c' : (pct > 0.25 ? '#ffc14d' : '#ff5d5d');
  ctx.fillRect(x, y, w * pct, 3);
}

/* ================= 繪製：防禦塔 ================= */
function drawTowerBase(tw) {
  var x = tw.x, y = tw.y;
  // 側面厚度（2.5D）
  ctx.fillStyle = '#16233c';
  rr(x - 16, y - 4, 32, 16, 5); ctx.fill();
  // 上表面
  var g = ctx.createLinearGradient(0, y - 14, 0, y + 4);
  g.addColorStop(0, '#33507e'); g.addColorStop(1, '#22375c');
  ctx.fillStyle = g;
  rr(x - 16, y - 12, 32, 14, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(120,180,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  // 等級指示
  for (var i = 0; i < tw.lv; i++) {
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(x - 12 + i * 6, y + 5, 4, 3);
  }
}

function drawTower(tw) {
  drawShadow(tw.x, tw.y + 11, 17, 7);
  drawTowerBase(tw);
  if (tw.type === 'firewall') drawFirewall(tw);
  else if (tw.type === 'waf') drawWaf(tw);
  else if (tw.type === 'edr') drawEdr(tw);
  else drawSiem(tw);
}

function drawFirewall(tw) {
  var x = tw.x, y = tw.y;
  var p = (Math.sin(tw.pulse * 3) + 1) / 2;
  drawGlow('#6fd6ff', x, y - 16, 18 + 6 * p, 0.3 + 0.2 * p);
  // 冰藍水晶
  ctx.save();
  ctx.translate(x, y - 17);
  ctx.rotate(Math.PI / 4);
  var s = 7 + tw.lv * 1.5;
  var g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, '#e6fbff'); g.addColorStop(1, '#3fa9d8');
  ctx.fillStyle = g;
  ctx.fillRect(-s / 1.4, -s / 1.4, s * 1.4, s * 1.4);
  ctx.strokeStyle = '#bff0ff'; ctx.lineWidth = 1.2;
  ctx.strokeRect(-s / 1.4, -s / 1.4, s * 1.4, s * 1.4);
  ctx.restore();
  // 擴散減速波
  var rad = (tw.pulse * 32) % tw.range();
  ctx.strokeStyle = rgba('#6fd6ff', 0.3 * (1 - rad / tw.range()));
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.stroke();
}

function drawWaf(tw) {
  var x = tw.x, y = tw.y;
  ctx.save();
  ctx.translate(x, y - 10);
  ctx.rotate(tw.angle);
  var rec = -tw.recoil * 4;
  // 砲管
  ctx.fillStyle = '#0f2c40';
  rr(rec + 2, -3.5, 18, 7, 3); ctx.fill();
  ctx.strokeStyle = '#22e9e0'; ctx.lineWidth = 1;
  ctx.strokeRect(rec + 3, -2, 14, 4);
  ctx.fillStyle = '#22e9e0';
  ctx.fillRect(rec + 17, -2.5, 4, 5);
  // 炮座
  ctx.fillStyle = '#1b4a66';
  ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#22e9e0'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#9ffcf7';
  ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fill();
  ctx.restore();
  if (tw.recoil > 0.5) drawGlow('#22e9e0', x + Math.cos(tw.angle) * 22, y - 10 + Math.sin(tw.angle) * 22, 9, tw.recoil * 0.7);
}

function drawEdr(tw) {
  var x = tw.x, y = tw.y;
  ctx.save();
  ctx.translate(x, y - 13);
  ctx.rotate(tw.angle);
  var rec = -tw.recoil * 3;
  // 發射箱
  ctx.fillStyle = '#3a2a22';
  rr(rec - 11, -9, 22, 18, 4); ctx.fill();
  ctx.strokeStyle = '#ff7a45'; ctx.lineWidth = 1.2; ctx.stroke();
  // 飛彈巢管（2x2）
  var tubes = [[1, -4.5], [1, 4.5], [7, -4.5], [7, 4.5]];
  for (var i = 0; i < tubes.length; i++) {
    ctx.fillStyle = '#1a1210';
    ctx.beginPath(); ctx.arc(rec + tubes[i][0], tubes[i][1], 3, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ff7a45'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(rec + tubes[i][0], tubes[i][1], 3, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  if (tw.recoil > 0.5) drawGlow('#ff7a45', x + Math.cos(tw.angle) * 16, y - 13 + Math.sin(tw.angle) * 16, 10, tw.recoil * 0.8);
}

function drawSiem(tw) {
  var x = tw.x, y = tw.y;
  // 掃描扇形（雙層：低耗替代 shadowBlur）
  var a = tw.spin * 1.5;
  ctx.fillStyle = rgba('#b06cff', 0.07);
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.arc(x, y, tw.range(), a - 0.5, a);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = rgba('#b06cff', 0.45);
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(a) * tw.range(), y + Math.sin(a) * tw.range());
  ctx.stroke();
  // 桅杆
  ctx.fillStyle = '#2a1f4d';
  ctx.fillRect(x - 2.5, y - 18, 5, 12);
  // 旋轉天線盤
  ctx.save();
  ctx.translate(x, y - 20);
  ctx.rotate(tw.spin);
  ctx.fillStyle = '#5b3fa8';
  ctx.beginPath(); ctx.ellipse(0, 0, 12, 5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b06cff'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#e3d5ff';
  ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, TAU); ctx.fill();
  ctx.restore();
  drawGlow('#b06cff', x, y - 20, 12, 0.35);
}

/* ================= 繪製：特效 ================= */
function drawRange(x, y, range, color) {
  ctx.fillStyle = rgba(color, 0.07);
  ctx.beginPath(); ctx.arc(x, y, range, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(color, 0.55);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(x, y, range, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
}

function render() {
  ctx.drawImage(G.bg, 0, 0);

  // 選取塔射程
  if (G.selTower) drawRange(G.selTower.x, G.selTower.y, G.selTower.range(), G.selTower.cfg.color);

  // hover 格線
  if (G.hover && (G.state === 'build' || G.state === 'wave')) {
    var c = G.hover.c, r = G.hover.r;
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) {
      var ok = !G.blocked.has(c + ',' + r) && !G.occ[c + ',' + r];
      ctx.strokeStyle = ok ? 'rgba(120,255,160,0.85)' : 'rgba(255,90,90,0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4);
    }
  }

  // 实体（依 y 排序呈現 2.5D 前後遮擋）
  var ents = G.towers.concat(G.enemies);
  ents.sort(function (a, b) { return a.y - b.y; });
  for (var i = 0; i < ents.length; i++) {
    if (ents[i] instanceof Tower) drawTower(ents[i]);
    else drawEnemy(ents[i]);
  }

  // 飛彈
  for (var m = 0; m < G.shots.length; m++) {
    var s = G.shots[m];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.a);
    ctx.fillStyle = '#ff7a45';
    rr(-6, -2.5, 12, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(4, -1.8, 3, 3.6);
    ctx.restore();
    drawGlow('#ff7a45', s.x - Math.cos(s.a) * 8, s.y - Math.sin(s.a) * 8, 6, 0.5);
  }

  // 雷射光束（雙層描邊光暈）
  for (var b = 0; b < G.beams.length; b++) {
    var bm = G.beams[b], k = bm.t / bm.max;
    ctx.strokeStyle = rgba(bm.color, 0.35 * k);
    ctx.lineWidth = bm.crit ? 7 : 4;
    ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * k) + ')';
    ctx.lineWidth = bm.crit ? 2.5 : 1.4;
    ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
    drawGlow(bm.color, bm.x2, bm.y2, bm.crit ? 14 : 9, 0.6 * k);
  }

  // 粒子
  for (var p = 0; p < G.parts.length; p++) {
    var pt = G.parts[p], pk = clamp(pt.life / pt.max, 0, 1);
    if (pt.glow) drawGlow(pt.color, pt.x, pt.y, pt.size * (1.6 - pk * 0.6), pk);
    else {
      ctx.globalAlpha = pk;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * pk + 0.5, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // EMP 全場閃電
  if (G.empFlash > 0) {
    var ek = G.empFlash / 0.5;
    ctx.fillStyle = rgba('#7fd8ff', 0.32 * ek);
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = rgba('#aee6ff', 0.6 * ek);
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, (1 - ek) * Math.max(W, H) * 0.72, 0, TAU); ctx.stroke();
  }

  // float 文字
  ctx.font = 'bold 13px "Segoe UI","Microsoft JhengHei",sans-serif';
  ctx.textAlign = 'center';
  for (var t = 0; t < G.texts.length; t++) {
    var tx = G.texts[t];
    ctx.globalAlpha = clamp(tx.t, 0, 1);
    ctx.fillStyle = '#000';
    ctx.fillText(tx.txt, tx.x + 1, tx.y + 1);
    ctx.fillStyle = tx.color;
    ctx.fillText(tx.txt, tx.x, tx.y);
    ctx.globalAlpha = 1;
  }

  // 波次橫幅
  if (G.banner) {
    var bk = clamp(G.banner.t, 0, 1);
    ctx.globalAlpha = bk;
    ctx.font = 'bold 30px "Segoe UI","Microsoft JhengHei",sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, H / 2 - 34, W, 56);
    ctx.fillStyle = '#ffb84d';
    ctx.fillText(G.banner.txt, W / 2, H / 2 + 5);
    ctx.globalAlpha = 1;
  }

  if (G.paused && G.state !== 'menu' && G.state !== 'over' && G.state !== 'win') {
    ctx.fillStyle = 'rgba(5,10,20,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.font = 'bold 34px "Segoe UI","Microsoft JhengHei",sans-serif';
    ctx.fillStyle = '#7fd8ff';
    ctx.fillText('⏸ 已暫停', W / 2, H / 2);
  }
  ctx.textAlign = 'left';
}

/* ================= 選單互動 ================= */
function place(panel, px, py) {
  var sc = cv.getBoundingClientRect().width / W;
  panel.classList.remove('hidden');
  var pw = panel.offsetWidth || 178, ph = panel.offsetHeight || 150;
  panel.style.left = clamp(px * sc - pw / 2, 4, W * sc - pw - 4) + 'px';
  panel.style.top = clamp(py * sc - ph - 16, 4, H * sc - ph - 4) + 'px';
}
function closeMenus() {
  buildMenu.classList.add('hidden');
  towerMenu.classList.add('hidden');
  G.buildAt = null;
  G.selTower = null;
}

function openBuildMenu(c, r) {
  G.selTower = null;
  G.buildAt = { c: c, r: r };
  place(buildMenu, (c + 0.5) * TILE, r * TILE);
}

function openTowerMenu(tw) {
  G.buildAt = null;
  G.selTower = tw;
  refreshTowerMenu();
  place(towerMenu, tw.x, tw.y - 12);
}

function refreshTowerMenu() {
  var tw = G.selTower;
  if (!tw) return;
  tmName.textContent = tw.cfg.name + '　Lv.' + tw.lv;
  var info = tw.cfg.desc + '<br>射程 ' + Math.round(tw.range());
  if (tw.type === 'firewall') info += '　減速 ' + Math.round((tw.cfg.slow + 0.06 * (tw.lv - 1)) * 100) + '%';
  if (tw.type === 'waf') info += '　攻速 ' + (tw.cfg.rate * tw.rateMul()).toFixed(1) + '/秒';
  if (tw.type === 'edr') info += '　爆炸半徑 ' + Math.round(tw.cfg.aoe + 6 * (tw.lv - 1));
  if (tw.type === 'siem') info += '　攻速+' + Math.round((tw.cfg.buff + 0.12 * (tw.lv - 1)) * 100) + '%';
  tmInfo.innerHTML = info;
  if (tw.lv >= 3) { tmUp.textContent = '⭐ 已達最高等级'; tmUp.classList.add('off'); }
  else { tmUp.textContent = '⬆ 升級 $' + upCost(tw); tmUp.classList.toggle('off', G.gold < upCost(tw)); }
  tmSell.textContent = '💰 出售 +$' + sellVal(tw);
}

/* 建塔按鈕 */
for (var bi2 = 0; bi2 < buildBtns.length; bi2++) {
  (function (btn) {
    btn.addEventListener('click', function () {
      if (!G.buildAt) return;
      var type = btn.getAttribute('data-type');
      var cfg = TOWERS[type];
      if (G.gold < cfg.cost) { sfx('deny'); return; }
      var key = G.buildAt.c + ',' + G.buildAt.r;
      if (G.occ[key] || G.blocked.has(key)) { closeMenus(); return; }
      G.gold -= cfg.cost;
      var tw = new Tower(type, G.buildAt.c, G.buildAt.r);
      G.towers.push(tw);
      G.occ[key] = tw;
      spawnBurst(tw.x, tw.y, cfg.color, 12, 90, 2.5, 0.4);
      sfx('build');
      closeMenus();
    });
  })(buildBtns[bi2]);
}

tmUp.addEventListener('click', function () {
  var tw = G.selTower;
  if (!tw || tw.lv >= 3) return;
  var cost = upCost(tw);
  if (G.gold < cost) { sfx('deny'); return; }
  G.gold -= cost;
  tw.lv++;
  tw.invested += cost;
  spawnBurst(tw.x, tw.y - 10, '#ffd76a', 12, 80, 2.5, 0.4);
  sfx('up');
  refreshTowerMenu();
});
tmSell.addEventListener('click', function () {
  var tw = G.selTower;
  if (!tw) return;
  G.gold += sellVal(tw);
  delete G.occ[tw.c + ',' + tw.r];
  G.towers = G.towers.filter(function (t) { return t !== tw; });
  spawnBurst(tw.x, tw.y, '#ffb27d', 10, 70, 2, 0.4);
  sfx('sell');
  closeMenus();
});

/* Canvas 點擊 */
function canvasPos(ev) {
  var rect = cv.getBoundingClientRect();
  return { x: (ev.clientX - rect.left) * (W / rect.width),
           y: (ev.clientY - rect.top) * (H / rect.height) };
}
cv.addEventListener('mousemove', function (ev) {
  var p = canvasPos(ev);
  G.hover = { c: Math.floor(p.x / TILE), r: Math.floor(p.y / TILE) };
});
cv.addEventListener('mouseleave', function () { G.hover = null; });
cv.addEventListener('click', function (ev) {
  ensureAudio();
  if (G.state !== 'build' && G.state !== 'wave') return;
  var p = canvasPos(ev);
  var c = Math.floor(p.x / TILE), r = Math.floor(p.y / TILE);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) { closeMenus(); return; }
  var key = c + ',' + r;
  var tw = G.occ[key];
  if (tw) { openTowerMenu(tw); return; }
  if (!G.blocked.has(key)) { openBuildMenu(c, r); return; }
  closeMenus();
});

/* 大按鈕 / 頂部列 */
empBtn.addEventListener('click', function () { ensureAudio(); fireEMP(); });
nextBtn.addEventListener('click', function () {
  ensureAudio();
  if (G.state !== 'build') return;
  var bonus = nextBonus();
  G.gold += bonus;
  addText(W / 2, H / 2, '提前出兵 +$' + bonus, '#7dff9e');
  startWave();
});
function syncSpeedBtns() {
  btnS1.classList.toggle('active', G.speed === 1);
  btnS2.classList.toggle('active', G.speed === 2);
}
btnS1.addEventListener('click', function () { G.speed = 1; syncSpeedBtns(); });
btnS2.addEventListener('click', function () { G.speed = 2; syncSpeedBtns(); });
btnPause.addEventListener('click', function () {
  G.paused = !G.paused;
  btnPause.textContent = G.paused ? '▶ 繼續' : '⏸ 暫停';
  btnPause.classList.toggle('active', G.paused);
});
btnMute.addEventListener('click', function () {
  G.muted = !G.muted;
  btnMute.textContent = G.muted ? '🔇' : '🔊';
});
mapBtns[0].addEventListener('click', function () { ensureAudio(); startGame(0); });
mapBtns[1].addEventListener('click', function () { ensureAudio(); startGame(1); });
ovRetry.addEventListener('click', function () { ensureAudio(); startGame(G.mapIdx); });

/* 鍵盤快捷 */
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') closeMenus();
  else if (ev.key === ' ') { ev.preventDefault(); btnPause.click(); }
  else if (ev.key === '1') btnS1.click();
  else if (ev.key === '2') btnS2.click();
  else if (ev.key === 'e' || ev.key === 'E') fireEMP();
});

/* ================= UI 同步 ================= */
function uiSync() {
  uiGold.textContent = G.gold;
  uiLives.textContent = G.lives;
  uiWave.textContent = Math.min(G.wave, 10) + '/10';

  // EMP 冷卻
  var cdPct = clamp(G.empCd / EMP_CD, 0, 1) * 100;
  empCdEl.style.height = cdPct + '%';
  empBtn.classList.toggle('ready', G.empCd <= 0 && (G.state === 'wave' || G.state === 'build'));
  empBtn.classList.toggle('cooling', G.empCd > 0);

  // 提前出兵
  if (G.state === 'build') {
    nextBtn.classList.remove('hidden');
    nextBtn.textContent = '▶ 提前出兵 第' + (G.wave + 1) + '波　+$' + nextBonus() + '（' + Math.ceil(G.countdown) + 's 後自動出兵）';
  } else {
    nextBtn.classList.add('hidden');
  }

  // 建塔選單可購買狀態
  if (!buildMenu.classList.contains('hidden')) {
    for (var i = 0; i < buildBtns.length; i++) {
      var type = buildBtns[i].getAttribute('data-type');
      buildBtns[i].classList.toggle('off', G.gold < TOWERS[type].cost);
    }
  }
  if (!towerMenu.classList.contains('hidden')) refreshTowerMenu();
}

/* ================= 主迴圈 ================= */
var last = performance.now();
function frame(now) {
  var dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;
  var playing = (G.state === 'build' || G.state === 'wave') && !G.paused;
  if (playing) {
    var steps = G.speed;
    for (var i = 0; i < steps; i++) update(dt);
  }
  render();
  uiSync();
  requestAnimationFrame(frame);
}

/* ================= 啟動 ================= */
loadMap(0);
G.state = 'menu';
showOverlay('CYBER DEFENSE TD｜資安機房塔防', '選擇機房地圖，開始防禦', false);
requestAnimationFrame(frame);

})();