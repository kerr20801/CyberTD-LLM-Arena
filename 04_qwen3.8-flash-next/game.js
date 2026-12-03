/* =====================================================================
   Cyber Defense TD — 2.5D 俯視角資安機房塔防
   傳統 <script src="game.js">，無 ES module，雙擊 index.html 即可遊玩
   效能策略：DPR 鎖 1x、背景預烘焙、發光貼圖預烘焙、雙層描邊光暈，
             粒子/子彈/敵人一律不使用 ctx.shadowBlur
   ===================================================================== */
(function () {
'use strict';

/* --------------------------------------------------------------------
   0. DOM
   -------------------------------------------------------------------- */
function $(id) { return document.getElementById(id); }

const dom = {
  canvas:      $('gameCanvas'),
  gold:        $('goldValue'),
  lives:       $('livesValue'),
  wave:        $('waveValue'),
  timer:       $('waveTimer'),
  fps:         $('fpsValue'),
  toast:       $('toast'),
  panel:       $('panel'),
  panelTitle:  $('panelTitle'),
  panelStats:  $('panelStats'),
  buildBtns:   $('buildBtns'),
  towerBtns:   $('towerBtns'),
  btnUpgrade:  $('btnUpgrade'),
  btnSell:     $('btnSell'),
  btnClosePanel: $('btnClosePanel'),
  mapSelect:   $('mapSelect'),
  mapTitle:    $('mapTitle'),
  btnMap1:     $('btnMap1'),
  btnMap2:     $('btnMap2'),
  result:      $('result'),
  resultTitle: $('resultTitle'),
  resultDesc:  $('resultDesc'),
  btnRestart:  $('btnRestart'),
  btnNextWave: $('btnNextWave'),
  btnSpeed1:   $('btnSpeed1'),
  btnSpeed2:   $('btnSpeed2'),
  btnPause:    $('btnPause'),
  btnMute:     $('btnMute'),
  btnEmp:      $('btnEmp'),
  empBarFill:  $('empBarFill'),
  empText:     $('empText')
};

const buildBtn  = [ $('bt0'), $('bt1'), $('bt2'), $('bt3') ];
const buildCost = [ $('cost0'), $('cost1'), $('cost2'), $('cost3') ];

const cv  = dom.canvas;
const ctx = cv.getContext('2d', { alpha: false });

/* --------------------------------------------------------------------
   1. 畫布 / 常數（DPR 鎖 1x）
   -------------------------------------------------------------------- */
const CELL = 32, GW = 31, GH = 19;
const CW = GW * CELL, CH = GH * CELL;
const TAU = Math.PI * 2;
const DPR = 1;

cv.width  = CW * DPR;
cv.height = CH * DPR;
cv.style.width  = (CW * DPR) + 'px';
cv.style.height = (CH * DPR) + 'px';
ctx.imageSmoothingEnabled = true;

const MAX_PARTICLES = 320;
const MAX_FLOATERS  = 40;

/* --------------------------------------------------------------------
   2. Web Audio 簡易合成音效
   -------------------------------------------------------------------- */
let actx = null, master = null, noiseBuf = null, muted = false;
const sfxCd = {};

function initAudio() {
  if (actx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { actx = new AC(); } catch (e) { return; }
  master = actx.createGain();
  master.gain.value = 0.22;
  master.connect(actx.destination);
  const len = Math.floor(actx.sampleRate * 0.5);
  noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}

function tone(freq, dur, type, vol, glideTo) {
  if (!actx) return;
  const t = actx.currentTime;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

function noiseHit(dur, vol, cutoff, q) {
  if (!actx) return;
  const t = actx.currentTime;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(cutoff, t); f.Q.value = q || 1;
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t); s.stop(t + dur + 0.05);
}

const SFX = {
  zap:     function () { tone(880, 0.07, 'square', 0.045, 430); },
  launch:  function () { tone(190, 0.16, 'sawtooth', 0.06, 90); },
  boom:    function () { noiseHit(0.26, 0.15, 900, 0.7); tone(90, 0.24, 'sine', 0.07, 45); },
  scan:    function () { tone(1200, 0.05, 'sine', 0.03, 1500); },
  death:   function () { tone(420, 0.11, 'triangle', 0.05, 170); },
  build:   function () { tone(520, 0.08, 'square', 0.05, 780); },
  upgrade: function () { tone(660, 0.12, 'triangle', 0.06, 990); },
  sell:    function () { tone(300, 0.12, 'square', 0.05, 180); },
  emp:     function () { noiseHit(0.45, 0.16, 2400, 0.8); tone(1400, 0.5, 'sine', 0.05, 120); },
  wave:    function () { tone(330, 0.15, 'square', 0.05, 330); tone(495, 0.2, 'square', 0.04, 495); },
  leak:    function () { tone(160, 0.3, 'sawtooth', 0.07, 80); },
  win:     function () { tone(523, 0.2, 'triangle', 0.06, 523); tone(784, 0.3, 'triangle', 0.05, 784); },
  lose:    function () { tone(300, 0.35, 'sawtooth', 0.06, 120); },
  ui:      function () { tone(700, 0.05, 'square', 0.025, 700); }
};

function sfx(name, minGap) {
  if (muted || !actx) return;
  if (sfxCd[name] > 0) return;
  sfxCd[name] = minGap || 0.08;
  if (SFX[name]) SFX[name]();
}

/* --------------------------------------------------------------------
   3. 預烘焙發光貼圖（取代 shadowBlur）
   -------------------------------------------------------------------- */
function bakeGlow(rgb, radius) {
  const c = document.createElement('canvas');
  const s = radius * 2;
  c.width = s; c.height = s;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gr.addColorStop(0,   'rgba(' + rgb + ',0.95)');
  gr.addColorStop(0.35, 'rgba(' + rgb + ',0.45)');
  gr.addColorStop(1,   'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  return c;
}

const GLOW = {
  fire:  bakeGlow('121,230,255', 44),
  waf:   bakeGlow('63,240,208', 40),
  edr:   bakeGlow('255,138,92', 44),
  siem:  bakeGlow('178,141,255', 44),
  boom:  bakeGlow('255,177,77', 54),
  emp:   bakeGlow('190,225,255', 80)
};

function drawGlow(sprite, x, y, alpha) {
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(sprite, x - sprite.width / 2, y - sprite.height / 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/* --------------------------------------------------------------------
   4. 防禦塔 / 敵人定義
   -------------------------------------------------------------------- */
const TOWER_DEFS = [
  {
    name: '防火牆塔', tag: '冰藍 · 減速光環 + 持續傷害',
    color: '#79e6ff', mid: '#2f6f92', dark: '#1b4459', outline: '#0a1016', glow: 'fire',
    cost: 60, up: [45, 70],
    lv: [
      { dps: 4,  slow: 0.45, range: 85 },
      { dps: 8,  slow: 0.55, range: 95 },
      { dps: 12, slow: 0.65, range: 105 }
    ]
  },
  {
    name: 'WAF 雷射塔', tag: '青色 · 高射速點射 / 高暴擊',
    color: '#3ff0d0', mid: '#227a69', dark: '#124433', outline: '#0a1016', glow: 'waf',
    cost: 80, up: [60, 90],
    lv: [
      { dmg: 18, rate: 1.7, range: 135, crit: 0.22, cmul: 2.5 },
      { dmg: 24, rate: 2.1, range: 145, crit: 0.26, cmul: 3.0 },
      { dmg: 32, rate: 2.5, range: 155, crit: 0.30, cmul: 3.5 }
    ]
  },
  {
    name: 'EDR 飛彈塔', tag: '橘紅 · 遠程 AOE 爆炸',
    color: '#ff7a45', mid: '#8a3d27', dark: '#5a2b1e', outline: '#0a1016', glow: 'edr',
    cost: 110, up: [80, 120],
    lv: [
      { dmg: 24, rate: 0.9, range: 180, splash: 48 },
      { dmg: 32, rate: 1.1, range: 195, splash: 54 },
      { dmg: 42, rate: 1.3, range: 210, splash: 60 }
    ]
  },
  {
    name: 'SIEM 雷達塔', tag: '紫色 · 攻速光環 + 反隐形',
    color: '#b28dff', mid: '#4a3774', dark: '#332552', outline: '#0a1016', glow: 'siem',
    cost: 90, up: [65, 100],
    lv: [
      { buff: 0.20, range: 125, dmg: 4, rate: 1.0 },
      { buff: 0.30, range: 145, dmg: 6, rate: 1.2 },
      { buff: 0.40, range: 165, dmg: 8, rate: 1.4 }
    ]
  }
];

const ENEMY_DEFS = {
  crawler:    { kind: 'crawler',    name: '爬蟲小兵',        hp: 30,  armor: 0, speed: 78, gold: 7,  dmgLives: 1, r: 11, color: '#8ef07f', dark: '#3f7a45', bar: '#8ef07f' },
  ransomware: { kind: 'ransomware', name: '勒索病毒重裝兵',  hp: 128, armor: 4, speed: 45, gold: 15, dmgLives: 1, r: 16, color: '#e0575c', dark: '#6d2b30', bar: '#ff7b7b' },
  stealth:    { kind: 'stealth',    name: '0-Day 隱形怪',    hp: 50,  armor: 2, speed: 66, gold: 14, dmgLives: 1, r: 12, color: '#c4a3ff', dark: '#6b5395', bar: '#c4a3ff', stealth: true },
  boss:       { kind: 'boss',       name: 'APT 魔王',        hp: 400, armor: 8, speed: 34, gold: 90, dmgLives: 3, r: 22, color: '#ff6b4a', dark: '#7a2f22', bar: '#ffd166', boss: true }
};

const WAVES = [
  [['crawler', 8, 0.8]],
  [['crawler', 10, 0.7]],
  [['crawler', 8, 0.6], ['ransomware', 3, 1.5]],
  [['ransomware', 4, 1.4], ['crawler', 7, 0.5], ['stealth', 3, 1.1]],
  [['boss', 1, 1, 380], ['crawler', 8, 0.5], ['stealth', 3, 1.2]],
  [['ransomware', 6, 1.3], ['stealth', 4, 1.0]],
  [['crawler', 12, 0.45], ['stealth', 5, 1.0], ['ransomware', 4, 1.4]],
  [['stealth', 6, 1.0], ['ransomware', 6, 1.2]],
  [['ransomware', 8, 1.1], ['stealth', 5, 0.9], ['crawler', 9, 0.45]],
  [['boss', 1, 1, 780], ['ransomware', 7, 1.1], ['stealth', 6, 0.9], ['crawler', 10, 0.4]]
];

/* --------------------------------------------------------------------
   5. 地圖
   -------------------------------------------------------------------- */
const MAPS = [
  {
    name: '地圖一 · 經典 S 型機房通道',
    routes: [ [[0,3],[12,3],[12,9],[4,9],[4,15],[20,15],[20,11],[26,11],[26,4],[30,4]] ]
  },
  {
    name: '地圖二 · 雙入口匯流機房',
    routes: [
      [[0,4],[10,4],[10,11],[17,11],[24,11],[24,6],[30,6]],
      [[0,15],[12,15],[12,11],[17,11],[24,11],[24,6],[30,6]]
    ]
  }
];

function key(cx, cy) { return cx + ',' + cy; }

function buildMap(idx) {
  const map = { idx: idx, name: MAPS[idx].name, routes: [], path: new Set(), decor: new Set() };
  for (const r of MAPS[idx].routes) {
    const pts = [];
    for (let i = 0; i < r.length; i++) pts.push({ cx: r[i][0], cy: r[i][1], x: r[i][0] * CELL + CELL / 2, y: r[i][1] * CELL + CELL / 2 });
    for (let i = 0; i < r.length - 1; i++) {
      let cx = r[i][0], cy = r[i][1];
      const nx = r[i + 1][0], ny = r[i + 1][1];
      map.path.add(key(cx, cy));
      while (cx !== nx || cy !== ny) {
        if (cx !== nx) cx += (nx > cx ? 1 : -1);
        if (cy !== ny) cy += (ny > cy ? 1 : -1);
        map.path.add(key(cx, cy));
      }
    }
    let len = 0;
    for (let i = 0; i < pts.length - 1; i++) len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    map.routes.push({ pts: pts, len: len });
  }
  // 烘焙用裝飾：機架櫃（不可蓋塔）
  let seed = 1337 + idx * 977;
  const rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let cy = 0; cy < GH; cy++) {
    for (let cx = 0; cx < GW; cx++) {
      if (map.path.has(key(cx, cy))) continue;
      const near = [[1,0],[-1,0],[0,1],[0,-1]].some(function (d) { return map.path.has(key(cx + d[0], cy + d[1])); });
      if (near && rnd() < 0.28) map.decor.add(key(cx, cy));
    }
  }
  return map;
}

/* ---- 靜態背景烘焙（只算一次） ---- */
function rrPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

function strokePoly(c, pts) {
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
  c.stroke();
}

function bakeBackground(map) {
  const c = document.createElement('canvas');
  c.width = CW; c.height = CH;
  const g = c.getContext('2d');

  g.fillStyle = '#0f1720'; g.fillRect(0, 0, CW, CH);

  // 地板格 + 倒角
  for (let cy = 0; cy < GH; cy++) {
    for (let cx = 0; cx < GW; cx++) {
      const x = cx * CELL, y = cy * CELL;
      if (map.path.has(key(cx, cy))) continue;
      g.fillStyle = ((cx + cy) % 2 === 0) ? '#121b23' : '#131e26';
      g.fillRect(x, y, CELL, CELL);
      g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x + 0.5, y + CELL - 0.5); g.lineTo(x + 0.5, y + 0.5); g.lineTo(x + CELL - 0.5, y + 0.5);
      g.stroke();
    }
  }

  // 通道
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const r of map.routes) {
    g.strokeStyle = '#1b2731'; g.lineWidth = CELL * 1.15; strokePoly(g, r.pts);
    g.strokeStyle = '#223140'; g.lineWidth = CELL * 0.85; strokePoly(g, r.pts);
  }
  for (const r of map.routes) {
    g.setLineDash([7, 9]); g.strokeStyle = 'rgba(120,170,205,0.20)'; g.lineWidth = 2; strokePoly(g, r.pts);
    g.setLineDash([]);
  }

  // 機架櫃
  for (const k of map.decor) {
    const p = k.split(',');
    const cx = +p[0], cy = +p[1];
    const x = cx * CELL + CELL / 2, y = cy * CELL + CELL - 6;
    const w = CELL - 10, hh = 16;
    rrPath(g, x - w / 2, y - hh, w, hh, 3);
    g.fillStyle = '#1a2630'; g.fill(); g.strokeStyle = '#090f14'; g.lineWidth = 1.5; g.stroke();
    g.beginPath(); g.ellipse(x, y - hh, w / 2, 3.5, 0, 0, TAU);
    g.fillStyle = '#243139'; g.fill(); g.strokeStyle = '#090f14'; g.stroke();
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#8ef07f', '#ffcf5a', '#79e6ff'][i];
      g.fillRect(x - w / 2 + 3 + i * 5, y - hh + 4, 3, 3);
    }
    g.strokeStyle = 'rgba(140,180,210,0.18)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x - w / 2 + 2, y - hh + 10); g.lineTo(x + w / 2 - 2, y - hh + 10); g.stroke();
  }

  // 入口 / 出口
  for (const r of map.routes) {
    const p = r.pts[0];
    g.beginPath(); g.arc(p.x, p.y, 13, 0, TAU);
    g.fillStyle = '#173244'; g.fill();
    g.strokeStyle = '#4d8fb0'; g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = 'rgba(121,230,255,0.55)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(p.x, p.y, 9, 0, TAU); g.stroke();
    g.fillStyle = '#7fb6d8'; g.font = 'bold 10px system-ui'; g.textAlign = 'center';
    g.fillText('入口', p.x, p.y - 16);
  }
  const ex = map.routes[0].pts[map.routes[0].pts.length - 1];
  g.beginPath(); rrPath(g, ex.x - 14, ex.y - 14, 28, 28, 6);
  g.fillStyle = '#2b2113'; g.fill(); g.strokeStyle = '#ffcf5a'; g.lineWidth = 2.2; g.stroke();
  g.fillStyle = '#ffcf5a'; g.font = 'bold 10px system-ui'; g.textAlign = 'center';
  g.fillText('出口', ex.x, ex.y + 4);

  return c;
}

/* --------------------------------------------------------------------
   6. 狀態
   -------------------------------------------------------------------- */
const S = {
  map: null, bg: null,
  gold: 300, lives: 25, livesMax: 25,
  wave: 0, phase: 'menu', prep: 0, waveElapsed: 0, events: [], hpMul: 1,
  enemies: [], towers: [], bullets: [],
  fx: { beams: [], rings: [], parts: [], floats: [] },
  speed: 1, paused: false,
  empCd: 0, empMax: 25, empFlash: 0,
  sel: null, hover: null, toastT: 0,
  time: 0, frame: 0, fps: 60
};

const EMP_DMG = 40, EMP_FREEZE = 3;

/* --------------------------------------------------------------------
   7. 小工具
   -------------------------------------------------------------------- */
function d2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lv(tIdx, level) { return TOWER_DEFS[tIdx].lv[clamp(level, 1, 3) - 1]; }
function invested(t) {
  const d = TOWER_DEFS[t.type];
  let v = d.cost;
  for (let i = 1; i < t.level; i++) v += d.up[i - 1];
  return v;
}
function upCost(t) { return t.level >= 3 ? 0 : TOWER_DEFS[t.type].up[t.level - 1]; }

function toast(msg) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove('hidden');
  S.toastT = 2.6;
}

function addFloat(x, y, text, color) {
  if (S.fx.floats.length >= MAX_FLOATERS) return;
  S.fx.floats.push({ x: x, y: y, vy: -22, life: 0.9, max: 0.9, text: text, color: color });
}
function addPart(x, y, vx, vy, life, size, color, kind) {
  if (S.fx.parts.length >= MAX_PARTICLES) return;
  S.fx.parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size, color: color, kind: kind || 'spark' });
}
function addRing(x, y, r, rv, life, color, w) {
  S.fx.rings.push({ x: x, y: y, r: r, rv: rv, life: life, max: life, color: color, w: w });
}
function addBeam(x1, y1, x2, y2, life, color, w, glowSprite) {
  if (S.fx.beams.length > 200) S.fx.beams.shift();
  S.fx.beams.push({ x1: x1, y1: y1, x2: x2, y2: y2, life: life, max: life, color: color, w: w, glow: glowSprite });
}

/* --------------------------------------------------------------------
   8. 遊戲流程
   -------------------------------------------------------------------- */
function startGame(idx) {
  S.map = buildMap(idx);
  S.bg = bakeBackground(S.map);
  S.gold = 300; S.lives = S.livesMax; S.wave = 0;
  S.phase = 'prep'; S.prep = 15; S.waveElapsed = 0; S.events = [];
  S.enemies = []; S.towers = []; S.bullets = [];
  S.fx = { beams: [], rings: [], parts: [], floats: [] };
  S.empCd = 0; S.empFlash = 0; S.sel = null; S.paused = false; S.speed = 1;
  S.hpMul = 1;
  dom.mapSelect.classList.add('hidden');
  dom.result.classList.add('hidden');
  dom.panel.classList.add('hidden');
  dom.btnSpeed1.classList.add('active');
  dom.btnSpeed2.classList.remove('active');
  dom.btnPause.classList.remove('active');
  toast('第 1 波即將抵達 · 先蓋塔！點擊空地選塔');
  syncHud(); refreshPanel();
}

function buildWaveEvents(n) {
  const groups = WAVES[n - 1];
  const evs = [];
  let t = 0;
  const nRoutes = S.map.routes.length;
  for (const g of groups) {
    for (let i = 0; i < g[1]; i++) {
      evs.push({ t: t, type: g[0], hp: g[3], route: nRoutes > 1 ? (i % nRoutes) : 0 });
      t += g[2];
    }
    t += 0.5;
  }
  evs.sort(function (a, b) { return a.t - b.t; });
  return evs;
}

function startWave(bonus) {
  if (S.phase !== 'prep') return;
  if (bonus > 0) {
    S.gold += bonus;
    addFloat(CW / 2, CH / 2, '提前出兵 +' + bonus, '#ffcf5a');
  }
  S.wave++;
  S.hpMul = 1 + 0.04 * (S.wave - 1);
  S.phase = 'wave';
  S.waveElapsed = 0;
  S.events = buildWaveEvents(S.wave);
  toast('第 ' + S.wave + ' 波入侵開始');
  sfx('wave', 0.2);
}

function completeWave() {
  const bonus = 25 + S.wave * 6;
  S.gold += bonus;
  if (S.wave >= 10) {
    S.phase = 'over';
    dom.resultTitle.textContent = '防禦成功';
    dom.resultDesc.textContent = '機房守住了！剩餘安全等級 ' + S.lives + ' / ' + S.livesMax + '，剩餘金幣 ' + S.gold + '。';
    dom.result.classList.remove('hidden');
    sfx('win', 0.2);
    return;
  }
  S.phase = 'prep';
  S.prep = 10;
  toast('第 ' + S.wave + ' 波清除 · 獎勵 +' + bonus + ' 金幣');
}

function gameOver() {
  S.phase = 'over';
  dom.resultTitle.textContent = '機房淪陷';
  dom.resultDesc.textContent = '撐到第 ' + S.wave + ' 波，安全等級歸零。再試一次，試著把 SIEM 放在轉角coverage。';
  dom.result.classList.remove('hidden');
  sfx('lose', 0.2);
}

/* ---- 經濟 ---- */
function buildTower(tIdx, cellKey) {
  const cost = TOWER_DEFS[tIdx].cost;
  if (S.gold < cost) return;
  const p = cellKey.split(',');
  const cx = +p[0], cy = +p[1];
  const t = {
    type: tIdx, level: 1, cell: cellKey,
    x: cx * CELL + CELL / 2, y: cy * CELL + CELL - 8,
    angle: -Math.PI / 2, cd: 0, buff: 0, pulse: 0, sweep: Math.random() * TAU,
    muzzle: 0
  };
  S.gold -= cost;
  S.towers.push(t);
  sfx('build', 0.05);
  addRing(t.x, t.y - 10, 6, 40, 0.5, TOWER_DEFS[tIdx].color, 2);
  S.sel = { mode: 'tower', tower: t };
  refreshPanel(); syncHud();
}

function upgradeTower(t) {
  const c = upCost(t);
  if (t.level >= 3 || S.gold < c) return;
  S.gold -= c; t.level++;
  sfx('upgrade', 0.05);
  addRing(t.x, t.y - 12, 8, 55, 0.6, TOWER_DEFS[t.type].color, 2.5);
  addFloat(t.x, t.y - 30, 'Lv' + t.level, '#8ef07f');
  refreshPanel(); syncHud();
}

function sellTower(t) {
  const refund = Math.round(invested(t) * 0.7);
  S.gold += refund;
  S.towers.splice(S.towers.indexOf(t), 1);
  addFloat(t.x, t.y - 24, '+' + refund, '#ffcf5a');
  sfx('sell', 0.05);
  S.sel = null;
  dom.panel.classList.add('hidden');
  syncHud();
}

/* ---- 傷害 ---- */
function hurt(e, raw, pierce) {
  if (!e.alive) return 0;
  let d = pierce ? raw : Math.max(raw * 0.35, raw - e.armor);
  e.hp -= d; e.flash = 0.14;
  if (e.hp <= 0) kill(e);
  return d;
}

function kill(e) {
  if (!e.alive) return;
  e.alive = false;
  S.gold += e.gold;
  addFloat(e.x, e.y - e.r * 1.6, '+' + e.gold, '#ffcf5a');
  for (let i = 0; i < (e.def.boss ? 18 : 8); i++) {
    const a = Math.random() * TAU, sp = 40 + Math.random() * 110;
    addPart(e.x, e.y - e.r, Math.cos(a) * sp, Math.sin(a) * sp - 20, 0.45 + Math.random() * 0.3, e.def.boss ? 3 : 2, e.def.color, 'spark');
  }
  addRing(e.x, e.y - e.r, 4, 90, 0.4, e.def.color, 2);
  sfx('death', 0.05);
}

function leak(e) {
  e.alive = false;
  S.lives -= e.def.dmgLives;
  toast('threat 突破邊界：-' + e.def.dmgLives + ' 安全等級');
  addFloat(e.x, e.y - e.r, '-' + e.def.dmgLives, '#ff7b7b');
  sfx('leak', 0.25);
  if (S.lives <= 0) { S.lives = 0; gameOver(); }
}

/* ---- EMP 大招 ---- */
function castEmp() {
  if (S.empCd > 0 || S.phase === 'menu' || S.phase === 'over') return;
  let hits = 0;
  for (const e of S.enemies) {
    if (!e.alive) continue;
    e.freeze = EMP_FREEZE;
    e.revealT = 3;                       // 隱形怪也被照出
    hurt(e, EMP_DMG, true);
    hits++;
  }
  S.empCd = S.empMax;
  S.empFlash = 0.45;
  addRing(CW / 2, CH / 2, 10, 620, 0.7, '#bfe7ff', 3);
  addRing(CW / 2, CH / 2, 4, 430, 0.5, '#8ef07f', 2);
  toast('EMP 施放！全場定身 3 秒（' + hits + ' 個目標）');
  sfx('emp', 0.2);
}

/* --------------------------------------------------------------------
   9. 模擬
   -------------------------------------------------------------------- */
function targetFor(t, R) {
  let best = null, bestProg = -1;
  const r2 = R * R;
  for (const e of S.enemies) {
    if (!e.alive) continue;
    if (e.stealth && !e.revealed) continue;
    if (d2(e.x, e.y, t.x, t.y) > r2) continue;
    if (e.prog > bestProg) { bestProg = e.prog; best = e; }
  }
  return best;
}

function rotateToward(t, ang, dt) {
  let diff = ang - t.angle;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  const step = 7 * dt;
  if (diff > step) diff = step; else if (diff < -step) diff = -step;
  t.angle += diff;
}

function updateTowers(dt) {
  // 先處理 SIEM 光環與反隐形
  for (const t of S.towers) t.buff = 0;
  for (const t of S.towers) {
    if (t.type !== 3) continue;
    const L = lv(3, t.level), r2 = L.range * L.range;
    for (const o of S.towers) if (o !== t && d2(o.x, o.y, t.x, t.y) <= r2) o.buff = Math.max(o.buff, L.buff);
    for (const e of S.enemies) if (e.alive && e.stealth && d2(e.x, e.y, t.x, t.y) <= r2) e.revealT = 1.2;
  }

  for (const t of S.towers) {
    const d = TOWER_DEFS[t.type], L = lv(t.type, t.level);
    t.pulse = Math.max(0, t.pulse - dt);
    t.muzzle = Math.max(0, t.muzzle - dt);
    t.sweep = (t.sweep + dt * 1.5) % TAU;

    if (t.type === 0) {
      const r2 = L.range * L.range;
      let touched = false;
      for (const e of S.enemies) {
        if (!e.alive || d2(e.x, e.y, t.x, t.y) > r2) continue;
        touched = true;
        if (e.stealth && !e.revealed) continue;
        if (e.slow < L.slow) e.slow = L.slow;
        if (L.dps > 0) hurt(e, L.dps * dt, false);
      }
      if (touched) {
        const tgt = targetFor(t, L.range);
        if (tgt) rotateToward(t, Math.atan2(tgt.y - t.y, tgt.x - t.x), dt);
      }
      if (L.dps > 0 && !t.pulse) t.pulse = 0.3;
      continue;
    }

    t.cd -= dt * (1 + t.buff);
    const tgt = targetFor(t, L.range);
    if (!tgt) continue;
    rotateToward(t, Math.atan2(tgt.y - t.y, tgt.x - t.x), dt);
    if (t.cd > 0) continue;
    t.cd = 1 / (L.rate * (1 + t.buff));
    t.pulse = 0.25; t.muzzle = 0.12;

    const mx = t.x + Math.cos(t.angle) * 16, my = t.y - 14 + Math.sin(t.angle) * 14;

    if (t.type === 1) {                       // WAF 雷射
      let dmg = L.dmg;
      const crit = Math.random() < L.crit;
      if (crit) dmg *= L.cmul;
      hurt(tgt, dmg, false);
      addBeam(mx, my, tgt.x, tgt.y - tgt.r * 1.1, 0.14, d.color, crit ? 3 : 2, GLOW.waf);
      for (let i = 0; i < 3; i++) {
        const a = t.angle + (Math.random() - 0.5) * 1.2;
        addPart(tgt.x, tgt.y - tgt.r, Math.cos(a) * 60, Math.sin(a) * 60 - 25, 0.3, 1.6, d.color, 'spark');
      }
      if (crit) addFloat(tgt.x, tgt.y - tgt.r * 2, 'CRIT', '#3ff0d0');
      sfx('zap', 0.06);
    } else if (t.type === 2) {                // EDR 飛彈
      const a = t.angle;
      S.bullets.push({
        x: mx, y: my, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240 * 0.8,
        speed: 240, target: tgt, dmg: L.dmg, splash: L.splash, life: 3.2, angle: a,
        color: d.color, glow: GLOW.edr, from: t
      });
      sfx('launch', 0.1);
    } else {                                  // SIEM 掃描
      hurt(tgt, L.dmg, false);
      addBeam(mx, my, tgt.x, tgt.y - tgt.r, 0.12, d.color, 1.8, GLOW.siem);
      sfx('scan', 0.14);
    }
  }
}

function explode(x, y, dmg, splash, color) {
  const r2 = splash * splash;
  for (const e of S.enemies) {
    if (!e.alive) continue;
    const dd = d2(e.x, e.y, x, y);
    if (dd > r2) continue;
    const f = 1 - Math.sqrt(dd) / splash * 0.5;
    hurt(e, dmg * f, false);
  }
  addRing(x, y, 6, splash * 2.2, 0.4, color, 3);
  drawGlowNow(GLOW.boom, x, y, 0.55);
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * TAU, sp = 60 + Math.random() * 120;
    addPart(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 30, 0.35 + Math.random() * 0.25, 2, color, 'spark');
  }
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * TAU, sp = 25 + Math.random() * 40;
    addPart(x, y - 6, Math.cos(a) * sp, Math.sin(a) * sp - 35, 0.55, 4, 'rgba(120,130,140,0.5)', 'smoke');
  }
  sfx('boom', 0.12);
}

/* drawGlowNow：sim 階段先排隊，由 render 統一繪製（避免邏輯/繪圖順序錯亂） */
function drawGlowNow(sprite, x, y, alpha) { S.glowQueue.push({ s: sprite, x: x, y: y, a: alpha }); }
S.glowQueue = [];

function updateBullets(dt) {
  for (const b of S.bullets) {
    if (b.dead) continue;
    b.life -= dt;
    if (b.life <= 0) { b.dead = true; continue; }
    const tgt = b.target;
    if (tgt && tgt.alive) {
      const a = Math.atan2(tgt.y - tgt.r - b.y, tgt.x - b.x);
      let diff = a - b.angle;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      b.angle += clamp(diff, -3.2 * dt, 3.2 * dt);
    }
    b.vx = Math.cos(b.angle) * b.speed;
    b.vy = Math.sin(b.angle) * b.speed * 0.85;
    b.x += b.vx * dt; b.y += b.vy * dt;
    addPart(b.x, b.y, -b.vx * 0.05, -b.vy * 0.05, 0.28, 2, b.color, 'spark');

    if (tgt && tgt.alive && d2(b.x, b.y, tgt.x, tgt.y - tgt.r) < 140) {
      b.dead = true;
      explode(b.x, b.y, b.dmg, b.splash, b.color);
    } else if (b.x < 4 || b.x > CW - 4 || b.y < 4 || b.y > CH - 4) {
      b.dead = true;
      explode(b.x, b.y, b.dmg, b.splash, b.color);
    }
  }
  S.bullets = S.bullets.filter(function (b) { return !b.dead; });
}

function updateEnemies(dt) {
  for (const e of S.enemies) {
    if (!e.alive) continue;
    e.flash = Math.max(0, e.flash - dt);
    e.revealT = Math.max(0, e.revealT - dt);
    e.revealed = !e.stealth || e.revealT > 0;
    if (e.freeze > 0) { e.freeze -= dt; continue; }

    const pts = e.route.pts;
    const nx = pts[e.wp + 1];
    if (!nx) { leak(e); continue; }
    const sp = e.speed * (1 - e.slow);
    let dx = nx.x - e.x, dy = nx.y - e.y;
    const dist = Math.hypot(dx, dy);
    const step = sp * dt;
    if (dist <= step) { e.x = nx.x; e.y = nx.y; e.prog += dist; e.wp++; }
    else {
      e.x += dx / dist * step; e.y += dy / dist * step; e.prog += step;
      e.dir = Math.atan2(dy, dx);
    }
    e.phase += dt * (1.5 + sp * 0.03);
  }
  S.enemies = S.enemies.filter(function (e) { return e.alive; });
}

function updateFx(dt) {
  for (const b of S.fx.beams) b.life -= dt;
  S.fx.beams = S.fx.beams.filter(function (b) { return b.life > 0; });
  for (const r of S.fx.rings) { r.life -= dt; r.r += r.rv * dt; }
  S.fx.rings = S.fx.rings.filter(function (r) { return r.life > 0; });
  for (const p of S.fx.parts) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += (p.kind === 'smoke' ? -18 : 130) * dt;
    p.vx *= 0.94; p.vy *= 0.94;
  }
  S.fx.parts = S.fx.parts.filter(function (p) { return p.life > 0; });
  for (const f of S.fx.floats) { f.life -= dt; f.y += f.vy * dt; }
  S.fx.floats = S.fx.floats.filter(function (f) { return f.life > 0; });
  if (S.empFlash > 0) S.empFlash -= dt;
  if (S.toastT > 0) {
    S.toastT -= dt;
    if (S.toastT <= 0) dom.toast.classList.add('hidden');
  }
  for (const k in sfxCd) if (sfxCd[k] > 0) sfxCd[k] -= dt;
  if (S.empCd > 0) S.empCd = Math.max(0, S.empCd - dt);
}

function sim(dt) {
  if (S.phase === 'menu' || S.phase === 'over') { updateFx(dt); return; }
  S.time += dt;
  if (S.phase === 'prep') {
    S.prep -= dt;
    if (S.prep <= 0) startWave(0);
  } else if (S.phase === 'wave') {
    S.waveElapsed += dt;
    while (S.events.length && S.events[0].t <= S.waveElapsed) {
      spawn(S.events[0]);
      S.events.shift();
    }
    if (!S.events.length && !S.enemies.length) completeWave();
  }
  for (const e of S.enemies) e.slow = 0;
  updateTowers(dt);
  updateEnemies(dt);
  updateBullets(dt);
  updateFx(dt);
}

function spawn(ev, elapsed) {
  const d = ENEMY_DEFS[ev.type];
  const route = S.map.routes[ev.route || 0];
  const hp = ev.hp ? ev.hp * S.hpMul : d.hp * S.hpMul;
  const e = {
    def: d, kind: d.kind, color: d.color, dark: d.dark, bar: d.bar,
    hp: hp, maxhp: hp, armor: d.armor, speed: d.speed, gold: d.gold, r: d.r,
    stealth: !!d.stealth, boss: !!d.boss,
    x: route.pts[0].x, y: route.pts[0].y, wp: 0, prog: 0, dir: 0, route: route,
    phase: Math.random() * TAU, flash: 0.1, slow: 0, freeze: 0,
    revealT: 0, revealed: !d.stealth, alive: true
  };
  S.enemies.push(e);
  addRing(e.x, e.y, 5, 60, 0.4, '#79e6ff', 2);
}

/* --------------------------------------------------------------------
   10. 繪圖
   -------------------------------------------------------------------- */
const drawList = [];

function drawGround() {
  ctx.drawImage(S.bg, 0, 0);
  if (!S.map) return;

  // 防火牆光環 + SIEM 掃描扇形（雙層描邊，不用 shadowBlur）
  for (const t of S.towers) {
    const d = TOWER_DEFS[t.type], L = lv(t.type, t.level);
    if (t.type === 0) {
      ctx.beginPath(); ctx.arc(t.x, t.y - 8, L.range, 0, TAU);
      ctx.fillStyle = 'rgba(121,230,255,0.055)'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(121,230,255,0.28)'; ctx.stroke();
      ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(180,240,255,0.35)'; ctx.stroke();
    } else if (t.type === 3) {
      ctx.save();
      ctx.translate(t.x, t.y - 6);
      ctx.rotate(t.sweep);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L.range, -0.22, 0.22); ctx.closePath();
      ctx.fillStyle = 'rgba(178,141,255,0.10)'; ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(178,141,255,0.35)'; ctx.stroke();
      ctx.restore();
      ctx.beginPath(); ctx.arc(t.x, t.y - 6, L.range, 0, TAU);
      ctx.lineWidth = 1; ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(178,141,255,0.22)'; ctx.stroke(); ctx.setLineDash([]);
    }
  }
}

function drawShadows() {
  ctx.fillStyle = 'rgba(5,9,13,0.42)';
  for (const t of S.towers) {
    const r = 13 + t.level;
    ctx.beginPath(); ctx.ellipse(t.x, t.y + 3, r * 1.25, r * 0.55, 0, 0, TAU); ctx.fill();
  }
  for (const e of S.enemies) {
    ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * 1.15, e.r * 0.52, 0, 0, TAU); ctx.fill();
  }
}

function drawPedestal(t) {
  const d = TOWER_DEFS[t.type];
  const r = 13 + t.level, h = 12 + t.level * 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(t.x - r, t.y - h);
  ctx.lineTo(t.x - r, t.y);
  ctx.ellipse(t.x, t.y, r, r * 0.5, 0, Math.PI, 0, true);
  ctx.lineTo(t.x + r, t.y - h);
  ctx.closePath();
  ctx.fillStyle = d.dark; ctx.fill();
  ctx.strokeStyle = d.outline; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(t.x, t.y - h, r, r * 0.5, 0, 0, TAU);
  ctx.fillStyle = d.mid; ctx.fill(); ctx.stroke();
  return { x: t.x, y: t.y - h };
}

function drawLevelPips(t) {
  const d = TOWER_DEFS[t.type];
  for (let i = 0; i < t.level; i++) {
    ctx.beginPath(); ctx.arc(t.x - (t.level - 1) * 4 + i * 8, t.y - 2, 2.4, 0, TAU);
    ctx.fillStyle = d.color; ctx.fill();
    ctx.strokeStyle = d.outline; ctx.lineWidth = 1; ctx.stroke();
  }
}

function drawTower(t) {
  const d = TOWER_DEFS[t.type], L = lv(t.type, t.level);
  const top = drawPedestal(t);
  const a = t.angle;
  const white = !!S.sel && S.sel.mode === 'tower' && S.sel.tower === t;

  ctx.save();
  ctx.translate(top.x, top.y);
  ctx.rotate(a);

  if (t.type === 0) {                       // 防火牆：六角板 + brick 紋
    const w = 14 + t.level * 3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI / 2 + i * TAU / 6;
      const px = Math.cos(ang) * w * 0.55, py = Math.sin(ang) * w * 0.45;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = d.mid; ctx.fill();
    ctx.strokeStyle = d.outline; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < t.level + 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-w * 0.4, -3 + i * 4); ctx.lineTo(w * 0.4, -3 + i * 4);
      ctx.strokeStyle = 'rgba(200,240,255,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU);
    ctx.fillStyle = d.color; ctx.fill();
    ctx.strokeStyle = d.outline; ctx.lineWidth = 1.4; ctx.stroke();
  } else if (t.type === 1) {                // WAF：細長砲管 + 鏡片
    const len = 18 + t.level * 4;
    rrPath(ctx, 0, -3, len, 6, 2);
    ctx.fillStyle = d.mid; ctx.fill();
    ctx.strokeStyle = d.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(len, 0, 3.4, 0, TAU);
    ctx.fillStyle = d.color; ctx.fill(); ctx.strokeStyle = d.outline; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -4.5); ctx.lineTo(len - 4, -4.5);
    ctx.strokeStyle = 'rgba(120,255,225,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    if (t.muzzle > 0) drawGlow(GLOW.waf, len, 0, t.muzzle * 6);
  } else if (t.type === 2) {                // EDR：發射軌
    const len = 16 + t.level * 3;
    rrPath(ctx, 0, -6, len, 12, 3);
    ctx.fillStyle = d.mid; ctx.fill();
    ctx.strokeStyle = d.outline; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < 2; i++) {
      rrPath(ctx, 2, -5 + i * 4.5, len - 2, 4, 1.5);
      ctx.fillStyle = d.dark; ctx.fill();
      ctx.strokeStyle = d.outline; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(len, -3 + i * 4.5, 2, 0, TAU);
      ctx.fillStyle = d.color; ctx.fill();
    }
    if (t.muzzle > 0) drawGlow(GLOW.edr, len, 0, t.muzzle * 5);
  } else {                                  // SIEM：旋轉雷達天線
    const R = 14 + t.level * 3;
    ctx.beginPath();
    ctx.moveTo(-R * 0.1, 0);
    ctx.arc(0, 0, R, -0.7, 0.7);
    ctx.closePath();
    ctx.fillStyle = d.mid; ctx.fill();
    ctx.strokeStyle = d.outline; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R, 0);
    ctx.strokeStyle = d.color; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU);
    ctx.fillStyle = d.color; ctx.fill(); ctx.strokeStyle = d.outline; ctx.lineWidth = 1.2; ctx.stroke();
    if (t.pulse > 0) drawGlow(GLOW.siem, 0, 0, t.pulse * 4);
  }
  ctx.restore();

  drawLevelPips(t);
  if (white) {
    ctx.beginPath(); ctx.arc(top.x, top.y, 16, 0, TAU);
    ctx.lineWidth = 2; ctx.setLineDash([3, 4]); ctx.strokeStyle = '#ffffff'; ctx.stroke(); ctx.setLineDash([]);
  }
}

function bar(e) {
  const w = e.boss ? 34 : e.r * 2.1, h = e.boss ? 5 : 4;
  const y = e.y - e.r * 2.2 - 8;
  ctx.fillStyle = 'rgba(8,12,16,0.75)';
  ctx.fillRect(e.x - w / 2 - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = e.bar;
  ctx.fillRect(e.x - w / 2, y, w * clamp(e.hp / e.maxhp, 0, 1), h);
  if (e.boss) {
    ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166'; ctx.fillText('APT BOSS', e.x, y - 4);
  }
}

function drawEnemy(e) {
  const hidden = e.stealth && !e.revealed;
  const white = e.flash > 0;
  const c = white ? '#ffffff' : e.color;
  const c2 = white ? '#ffffff' : e.dark;
  const h = e.r * (e.boss ? 1.55 : 1.3);
  const bx = e.x, by = e.y - h;

  ctx.save();
  if (hidden) ctx.globalAlpha = 0.28;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  if (e.kind === 'crawler') {
    ctx.strokeStyle = c2; ctx.lineWidth = 2.2;
    for (let i = 0; i < 3; i++) {
      const base = (i - 1) * e.r * 0.5, sw = Math.sin(e.phase + i * 1.1) * 3;
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.moveTo(bx + base * 0.45, by + e.r * 0.15);
        ctx.lineTo(bx + base, e.y - 1 + sw * 0.3 * s);
        ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.ellipse(bx, by, e.r, e.r * 0.68, 0, 0, TAU);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx, by, e.r * 0.72, e.r * 0.45, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
    const a = e.dir;
    const hx = bx + Math.cos(a) * e.r * 0.78, hy = by + Math.sin(a) * e.r * 0.5;
    ctx.beginPath(); ctx.arc(hx, hy, e.r * 0.42, 0, TAU);
    ctx.fillStyle = c2; ctx.fill(); ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 1.6; ctx.stroke();
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + Math.cos(a + s * 0.6) * 7, hy + Math.sin(a + s * 0.6) * 7);
      ctx.strokeStyle = c2; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 3, hy + Math.sin(a) * 2, 1.8, 0, TAU);
    ctx.fillStyle = '#e9fff4'; ctx.fill();
  } else if (e.kind === 'ransomware') {
    ctx.strokeStyle = c2; ctx.lineWidth = 4;
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(bx + s * e.r * 0.4, by + e.r * 0.35);
      ctx.lineTo(bx + s * e.r * 0.55 + Math.sin(e.phase + (s > 0 ? 0 : 1.6)) * 3, e.y - 1);
      ctx.stroke();
    }
    rrPath(ctx, bx - e.r * 0.85, by - e.r * 0.65, e.r * 1.7, e.r * 1.25, 4);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx, by - e.r * 0.6, e.r * 0.85, e.r * 0.3, 0, 0, TAU);
    ctx.fillStyle = c2; ctx.fill(); ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffcf5a';
    rrPath(ctx, bx - 4.5, by - 1, 9, 8, 2); ctx.fill();
    ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(bx, by - 3, 3.2, Math.PI, 0);
    ctx.strokeStyle = '#ffcf5a'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + e.r * 0.7, by - e.r * 0.3);
    ctx.lineTo(bx + e.r * 1.0, by - e.r * 0.5);
    ctx.strokeStyle = 'rgba(255,120,120,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  } else if (e.kind === 'stealth') {
    ctx.beginPath();
    ctx.moveTo(bx - e.r * 0.55, by + e.r * 0.25);
    ctx.lineTo(bx, e.y - 2);
    ctx.lineTo(bx + e.r * 0.55, by + e.r * 0.25);
    ctx.closePath();
    ctx.fillStyle = c; ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI / 2 + i * TAU / 6 + Math.sin(e.phase * 0.5) * 0.08;
      const px = bx + Math.cos(ang) * e.r * 0.75, py = by + Math.sin(ang) * e.r * 0.62;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = hidden ? 'rgba(196,163,255,0.25)' : c; ctx.fill();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = hidden ? 'rgba(200,170,255,0.6)' : c2; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(bx, by, 3, 0, TAU);
    ctx.fillStyle = '#ffe8ff'; ctx.fill();
    if (!hidden) {
      ctx.beginPath(); ctx.arc(bx, by, e.r * 1.15, 0, TAU);
      ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(178,141,255,0.6)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
    }
  } else {                                  // APT BOSS
    ctx.strokeStyle = c2; ctx.lineWidth = 4.5;
    for (let i = 0; i < 4; i++) {
      const sx = (i - 1.5) * e.r * 0.55, sw = Math.sin(e.phase + i * 1.3) * 4;
      ctx.beginPath();
      ctx.moveTo(bx + sx * 0.5, by + e.r * 0.45);
      ctx.lineTo(bx + sx, e.y - 1 + sw * 0.3);
      ctx.stroke();
    }
    rrPath(ctx, bx - e.r * 0.95, by - e.r * 0.7, e.r * 1.9, e.r * 1.4, 7);
    ctx.fillStyle = c; ctx.fill();
    ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 2.6; ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(bx - e.r * 0.85, by - e.r * 0.4 + i * e.r * 0.42);
      ctx.lineTo(bx + e.r * 0.85, by - e.r * 0.4 + i * e.r * 0.42);
      ctx.strokeStyle = 'rgba(255,220,180,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(bx + i * e.r * 0.35, by - e.r * 0.7);
      ctx.lineTo(bx + i * e.r * 0.45, by - e.r * 1.25);
      ctx.strokeStyle = c2; ctx.lineWidth = 2.4; ctx.stroke();
    }
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.arc(bx + i * 5, by - e.r * 0.15, 2.6, 0, TAU);
      ctx.fillStyle = '#ffe27a'; ctx.fill();
    }
    drawGlow(GLOW.boom, bx, by, 0.25);
  }

  if (e.freeze > 0) {
    ctx.beginPath(); ctx.ellipse(bx, by, e.r * 1.2, e.r * 0.9, 0, 0, TAU);
    ctx.fillStyle = 'rgba(121,230,255,0.28)'; ctx.fill();
    ctx.strokeStyle = '#bfe7ff'; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (e.slow > 0) {
    ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * 1.1, e.r * 0.5, 0, 0, TAU);
    ctx.strokeStyle = 'rgba(121,230,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  }

  ctx.restore();
  if (!hidden) bar(e);
}

function drawFx() {
  // 光束：雙層描邊光暈
  for (const b of S.fx.beams) {
    const a = b.life / b.max;
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2);
    ctx.strokeStyle = 'rgba(10,16,22,0.7)'; ctx.lineWidth = b.w + 2.5; ctx.stroke();   // 外層暗描邊
    ctx.strokeStyle = b.color; ctx.lineWidth = b.w; ctx.stroke();                       // 內層亮描邊（雙層描邊光暈）
    if (b.glow && S.fx.beams.length < 60) { drawGlow(b.glow, b.x2, b.y2, a * 0.8); drawGlow(b.glow, b.x1, b.y1, a * 0.4); }
    ctx.globalAlpha = 1;
  }

  // 子彈
  for (const b of S.bullets) {
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    rrPath(ctx, -6, -2.5, 12, 5, 2);
    ctx.fillStyle = b.color; ctx.fill();
    ctx.strokeStyle = '#0b1218'; ctx.lineWidth = 1.4; ctx.stroke();
    rrPath(ctx, 4, -1.8, 4, 3.6, 1.5);
    ctx.fillStyle = '#ffe27a'; ctx.fill();
    ctx.restore();
    drawGlow(b.glow, b.x, b.y, 0.28);
  }

  // 粒子（純 fill，無 shadowBlur）
  for (const p of S.fx.parts) {
    const a = p.life / p.max;
    ctx.globalAlpha = p.kind === 'smoke' ? a * 0.5 : a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? (1.6 - a * 0.6) : 1), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const r of S.fx.rings) {
    const a = r.life / r.max;
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = r.color; ctx.lineWidth = r.w;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (S.empFlash > 0) drawGlow(GLOW.emp, CW / 2, CH / 2, S.empFlash * 1.2);
  for (const g of S.glowQueue) drawGlow(g.s, g.x, g.y, g.a);
  S.glowQueue.length = 0;

  ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center';
  for (const f of S.fx.floats) {
    ctx.globalAlpha = clamp(f.life / f.max, 0, 1);
    ctx.fillStyle = 'rgba(8,12,16,0.6)';
    ctx.fillText(f.text, f.x + 1, f.y + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawSelection() {
  if (S.hover) {
    const k = key(S.hover.cx, S.hover.cy);
    const ok = S.map && !S.map.path.has(k) && !S.map.decor.has(k);
    ctx.beginPath();
    ctx.rect(S.hover.cx * CELL + 2, S.hover.cy * CELL + 2, CELL - 4, CELL - 4);
    ctx.fillStyle = ok ? 'rgba(121,230,255,0.16)' : 'rgba(255,120,120,0.12)';
    ctx.fill();
    ctx.strokeStyle = ok ? 'rgba(121,230,255,0.55)' : 'rgba(255,120,120,0.4)';
    ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (S.sel && S.sel.mode === 'tower') {
    const t = S.sel.tower, L = lv(t.type, t.level), d = TOWER_DEFS[t.type];
    ctx.beginPath(); ctx.arc(t.x, t.y - 8, L.range, 0, TAU);
    ctx.setLineDash([5, 6]); ctx.strokeStyle = d.color; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(t.x, t.y - 8, L.range, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill();
  } else if (S.sel) {
    ctx.beginPath();
    ctx.rect(S.sel.cx * CELL + 2, S.sel.cy * CELL + 2, CELL - 4, CELL - 4);
    ctx.strokeStyle = '#c9f1ff'; ctx.lineWidth = 1.8; ctx.stroke();
  }
}

function render() {
  if (!S.bg) { ctx.fillStyle = '#0d1419'; ctx.fillRect(0, 0, CW, CH); return; }
  drawGround();
  drawShadows();

  drawList.length = 0;
  for (const t of S.towers) drawList.push(t);
  for (const e of S.enemies) drawList.push(e);
  drawList.sort(function (a, b) { return a.y - b.y; });
  for (const o of drawList) {
    if (o.def) drawEnemy(o); else drawTower(o);
  }

  drawFx();
  drawSelection();

  if (S.paused) {
    ctx.fillStyle = 'rgba(8,12,16,0.55)'; ctx.fillRect(0, 0, CW, CH);
    ctx.font = 'bold 22px system-ui'; ctx.textAlign = 'center';
    ctx.fillStyle = '#c9f1ff'; ctx.fillText('已暫停', CW / 2, 40);
  }
}

/* --------------------------------------------------------------------
   11. UI 同步
   -------------------------------------------------------------------- */
function syncHud() {
  dom.gold.textContent = S.gold;
  dom.lives.textContent = S.lives;
  dom.wave.textContent = S.wave + ' / 10';
  if (S.phase === 'menu') dom.timer.textContent = '選圖';
  else if (S.phase === 'prep') dom.timer.textContent = '倒數 ' + Math.max(0, Math.ceil(S.prep)) + 's';
  else if (S.phase === 'wave') dom.timer.textContent = '入侵中 ' + (S.enemies.length + S.events.length);
  else dom.timer.textContent = '結束';
  dom.fps.textContent = Math.round(S.fps);

  const ready = S.empCd <= 0;
  dom.btnEmp.disabled = !ready || S.phase === 'menu' || S.phase === 'over';
  dom.btnEmp.classList.toggle('ready', ready);
  dom.empBarFill.style.width = (100 - (S.empCd / S.empMax) * 100) + '%';
  dom.empText.textContent = ready ? '就緒（按 E）' : '冷卻 ' + S.empCd.toFixed(1) + 's';

  dom.btnNextWave.disabled = S.phase !== 'prep';
  dom.btnSpeed1.classList.toggle('active', S.speed === 1);
  dom.btnSpeed2.classList.toggle('active', S.speed === 2);
  dom.btnPause.classList.toggle('active', S.paused);
  dom.btnMute.textContent = muted ? '音效：關' : '音效：開';

  for (let i = 0; i < 4; i++) {
    buildCost[i].textContent = TOWER_DEFS[i].cost;
    buildBtn[i].disabled = S.gold < TOWER_DEFS[i].cost;
    buildBtn[i].classList.toggle('on', !buildBtn[i].disabled);
  }
}

function refreshPanel() {
  if (!S.sel) return;
  if (S.sel.mode === 'build') {
    dom.panelTitle.textContent = '空地 · 選擇防禦塔';
    let html = '點擊下方按鈕在此格建塔<br>';
    html += '<span class="hl">可建造格</span> · 點已建塔可升級/出售<br>';
    for (let i = 0; i < 4; i++) {
      const d = TOWER_DEFS[i];
      html += '<span class="' + (S.gold >= d.cost ? 'lv' : '') + '">' + d.name + ' ' + d.cost +
              '（' + d.tag + '）</span><br>';
    }
    dom.panelStats.innerHTML = html;
    dom.buildBtns.classList.remove('hidden');
    dom.towerBtns.classList.add('hidden');
  } else {
    const t = S.sel.tower, d = TOWER_DEFS[t.type], L = lv(t.type, t.level);
    const nx = t.level < 3 ? lv(t.type, t.level + 1) : null;
    let html = '<b>' + d.name + '</b> <span class="lv">Lv' + t.level + ' / 3</span><br>';
    if (t.type === 0) html += '減速 ' + Math.round(L.slow * 100) + '% · DPS ' + L.dps + ' · 射程 ' + L.range;
    else if (t.type === 1) html += '傷害 ' + L.dmg + ' · 射速 ' + L.rate + '/s · 暴擊 ' + Math.round(L.crit * 100) + '%（×' + L.cmul + '）<br>射程 ' + L.range;
    else if (t.type === 2) html += '傷害 ' + L.dmg + ' · 射速 ' + L.rate + '/s · 爆炸半徑 ' + L.splash + '<br>射程 ' + L.range;
    else html += '攻速光環 +' + Math.round(L.buff * 100) + '% · 反隐形 · 掃描 DPS ' + L.dmg + '<br>範圍 ' + L.range;
    if (t.buff > 0) html += '<br><span class="hl">受 SIEM 加成 +' + Math.round(t.buff * 100) + '%</span>';
    if (nx) {
      html += '<br>下一級：';
      if (t.type === 0) html += '減速 ' + Math.round(nx.slow * 100) + '% / DPS ' + nx.dps;
      else if (t.type === 1) html += '傷害 ' + nx.dmg + ' / 射速 ' + nx.rate;
      else if (t.type === 2) html += '傷害 ' + nx.dmg + ' / splash ' + nx.splash;
      else html += '光環 +' + Math.round(nx.buff * 100) + '%';
      html += ' <span class="hl">' + upCost(t) + ' 金幣</span>';
    } else {
      html += '<br><span class="lv">已滿級</span>';
    }
    html += '<br>出售 <span class="hl">' + Math.round(invested(t) * 0.7) + ' 金幣</span>';
    dom.panelTitle.textContent = '防禦塔';
    dom.panelStats.innerHTML = html;
    dom.buildBtns.classList.add('hidden');
    dom.towerBtns.classList.remove('hidden');
    dom.btnUpgrade.disabled = (t.level >= 3) || S.gold < upCost(t);
    dom.btnUpgrade.textContent = t.level >= 3 ? '已滿級' : '升級 ' + upCost(t);
  }
}

function openPanel(mx, my, mode, tower, cx, cy) {
  S.sel = tower ? { mode: 'tower', tower: tower } : { mode: 'build', cx: cx, cy: cy };
  dom.panel.classList.remove('hidden');
  refreshPanel();
  const pw = dom.panel.offsetWidth || 222, ph = dom.panel.offsetHeight || 150;
  dom.panel.style.left = clamp(mx + 14, 6, CW - pw - 6) + 'px';
  dom.panel.style.top = clamp(my - 20, 6, CH - ph - 6) + 'px';
}

/* --------------------------------------------------------------------
   12. 輸入
   -------------------------------------------------------------------- */
function canvasPos(ev) {
  const r = cv.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * (CW / r.width), y: (ev.clientY - r.top) * (CH / r.height) };
}

cv.addEventListener('mousemove', function (ev) {
  const p = canvasPos(ev);
  S.hover = { cx: Math.floor(p.x / CELL), cy: Math.floor(p.y / CELL) };
});

cv.addEventListener('mouseleave', function () { S.hover = null; });

cv.addEventListener('click', function (ev) {
  initAudio();
  const p = canvasPos(ev);
  const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
  if (cx < 0 || cy < 0 || cx >= GW || cy >= GH || !S.map) return;
  const k = key(cx, cy);
  if (S.map.path.has(k) || S.map.decor.has(k)) {
    toast('這裡是通道 / 機架區，無法建塔');
    return;
  }
  const t = S.towers.filter(function (o) { return o.cell === k; })[0];
  openPanel(p.x, p.y, t ? 'tower' : 'build', t, cx, cy);
  sfx('ui', 0.05);
});

for (let i = 0; i < 4; i++) {
  buildBtn[i].addEventListener('click', function () {
    initAudio();
    if (!S.sel || S.sel.mode !== 'build') return;
    buildTower(i, key(S.sel.cx, S.sel.cy));
  });
}

dom.btnUpgrade.addEventListener('click', function () {
  initAudio();
  if (S.sel && S.sel.mode === 'tower') upgradeTower(S.sel.tower);
});
dom.btnSell.addEventListener('click', function () {
  initAudio();
  if (S.sel && S.sel.mode === 'tower') sellTower(S.sel.tower);
});
dom.btnClosePanel.addEventListener('click', function () {
  S.sel = null; dom.panel.classList.add('hidden');
});

dom.btnNextWave.addEventListener('click', function () {
  initAudio();
  if (S.phase !== 'prep') return;
  const bonus = Math.max(5, Math.round(S.prep * 3));
  startWave(bonus);
});

dom.btnSpeed1.addEventListener('click', function () { initAudio(); S.speed = 1; syncHud(); });
dom.btnSpeed2.addEventListener('click', function () { initAudio(); S.speed = 2; syncHud(); });
dom.btnPause.addEventListener('click', function () { initAudio(); S.paused = !S.paused; syncHud(); });
dom.btnMute.addEventListener('click', function () {
  initAudio();
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.22;
  syncHud();
});
dom.btnEmp.addEventListener('click', function () { initAudio(); castEmp(); });

dom.btnMap1.addEventListener('click', function () { initAudio(); startGame(0); });
dom.btnMap2.addEventListener('click', function () { initAudio(); startGame(1); });
dom.btnRestart.addEventListener('click', function () { initAudio(); startGame(S.map ? S.map.idx : 0); });

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { S.sel = null; dom.panel.classList.add('hidden'); }
  else if (e.key === ' ') { if (S.phase === 'prep') { initAudio(); startWave(Math.max(5, Math.round(S.prep * 3))); } e.preventDefault(); }
  else if (e.key === 'e' || e.key === 'E') { initAudio(); castEmp(); }
  else if (e.key === 'p' || e.key === 'P') { S.paused = !S.paused; syncHud(); }
  else if (e.key === 'm' || e.key === 'M') { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.22; syncHud(); }
  else if (e.key === '1') { S.speed = 1; syncHud(); }
  else if (e.key === '2') { S.speed = 2; syncHud(); }
});

document.addEventListener('pointerdown', function () { initAudio(); }, { once: true });

/* --------------------------------------------------------------------
   13. 主迴圈（固定步進 + 1x/2x）
   -------------------------------------------------------------------- */
let last = performance.now(), acc = 0;
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  S.fps = S.fps * 0.9 + (1 / Math.max(dt, 0.0001)) * 0.1;
  S.frame++;

  if (!S.paused) {
    acc += dt * S.speed;
    const step = 1 / 60;
    let guard = 0;
    while (acc >= step && guard < 8) { sim(step); acc -= step; guard++; }
  }

  render();
  if (S.frame % 10 === 0) syncHud();
  requestAnimationFrame(frame);
}

/* 除錯 / 驗證用：把狀態掛到 window，不影響遊戲 */
if (typeof window !== 'undefined') window.GAME_STATE = S;

/* 開場：先烘焙地圖一當作背景 */
S.map = buildMap(0);
S.bg = bakeBackground(S.map);
dom.mapTitle.textContent = 'Cyber Defense TD · 選擇機房配置';
syncHud();
requestAnimationFrame(frame);

})();
