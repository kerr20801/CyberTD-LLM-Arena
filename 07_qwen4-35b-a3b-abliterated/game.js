'use strict';
/* ============================================================
 * Cyber Defense TD — 2.5D 資安機房塔防
 * 傳統 script（非 ES module）；雙擊 index.html 即可玩。
 * 效能原則：Lock 1x DPR、背景預烘焙、發光用預烘貼圖/雙層描邊，
 * 全程不使用 ctx.shadowBlur。
 * ============================================================ */

// ---------- 常數 ----------
var TILE = 48, COLS = 20, ROWS = 12;
var W = COLS * TILE, H = ROWS * TILE;           // 960 x 576
var cv = document.getElementById('game');
var ctx = cv.getContext('2d');
cv.width = W; cv.height = H;                     // DPR 鎖定 1x

function $(id) { return document.getElementById(id); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rnd(a, b) { return a + Math.random() * (b - a); }
function dist(x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); }

// ---------- 塔設定 ----------
var TOWERS = {
  firewall: {
    name: '防火牆', color: '#4fc3f7', dark: '#1a5f80', cost: 70,
    range: [90, 105, 120], slow: [0.35, 0.45, 0.55], dps: [4, 7, 11],
    up: [60, 110], desc: '範圍減速＋持續傷害'
  },
  waf: {
    name: 'WAF 雷射', color: '#26f7e3', dark: '#0d7a70', cost: 90,
    range: [130, 150, 175], rate: [4, 5.5, 7], dmg: [8, 13, 20],
    crit: [0.25, 0.30, 0.35], critMul: 2.2, up: [80, 140], desc: '高射速單體點射'
  },
  edr: {
    name: 'EDR 飛彈', color: '#ff7043', dark: '#933816', cost: 120,
    range: [190, 215, 240], rate: [0.7, 0.85, 1.0], dmg: [28, 48, 78],
    aoe: [55, 65, 78], up: [100, 170], desc: '遠程範圍爆炸 AOE'
  },
  siem: {
    name: 'SIEM 雷達', color: '#b388ff', dark: '#5e35b1', cost: 80,
    range: [110, 135, 160], buff: [0.20, 0.30, 0.40],
    up: [70, 120], desc: '攻速光環＋反隱形'
  }
};
var TOWER_KEYS = ['firewall', 'waf', 'edr', 'siem'];

// ---------- 敵人設定 ----------
var ENEMIES = {
  crawler: { hp: 30,  spd: 70, gold: 4,   armor: 0, r: 10, leak: 1 },
  heavy:   { hp: 160, spd: 38, gold: 10,  armor: 3, r: 14, leak: 2 },
  stealth: { hp: 60,  spd: 55, gold: 8,   armor: 1, r: 11, leak: 1, stealth: true },
  boss5:   { hp: 900, spd: 30, gold: 60,  armor: 5, r: 22, leak: 5, boss: true },
  boss10:  { hp: 2600, spd: 26, gold: 150, armor: 8, r: 26, leak: 10, boss: true }
};

// ---------- 地圖（航點以格子座標表示；軸對齊線段） ----------
var MAPS = [
  {
    name: 'S 型機房通道',
    paths: [
      [[-1, 2], [16, 2], [16, 5], [3, 5], [3, 9], [20, 9]]
    ],
    deco: [[1, 0], [2, 0], [5, 0], [6, 0], [12, 7], [13, 7], [17, 11], [0, 11], [8, 3], [9, 10]]
  },
  {
    name: '雙入口匯流機房',
    paths: [
      [[-1, 2], [10, 2], [10, 6], [15, 6], [15, 9], [20, 9]],
      [[-1, 10], [6, 10], [6, 6], [10, 6], [15, 6], [15, 9], [20, 9]]
    ],
    deco: [[2, 5], [3, 5], [13, 1], [14, 1], [17, 4], [8, 8], [12, 11], [18, 11], [0, 6]]
  }
];

// ============================================================
//  音頻（Web Audio 簡易合成；延遲建立、可靜音）
// ============================================================
var AC = null, masterGain = null, muted = false;
var lastSfx = {};
function ensureAudio() {
  if (!AC) {
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      AC = new Ctor();
      masterGain = AC.createGain();
      masterGain.gain.value = 0.45;
      masterGain.connect(AC.destination);
    } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(type, f0, f1, dur, vol, delay) {
  if (!AC || muted) return;
  var t0 = AC.currentTime + (delay || 0);
  var o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(masterGain);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
var noiseBuf = null;
function noise(dur, vol, freq) {
  if (!AC || muted) return;
  if (!noiseBuf) {
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.5, AC.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  var t0 = AC.currentTime;
  var s = AC.createBufferSource(); s.buffer = noiseBuf;
  var f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 500;
  var g = AC.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(masterGain);
  s.start(t0); s.stop(t0 + dur);
}
function sfxThrottled(name, ms, fn) {
  var now = performance.now();
  if (lastSfx[name] && now - lastSfx[name] < ms) return;
  lastSfx[name] = now;
  fn();
}
function sfx(name) {
  if (!AC || muted) return;
  switch (name) {
    case 'laser':  sfxThrottled('laser', 50, function () { tone('square', 950, 320, 0.06, 0.10); }); break;
    case 'missile':tone('sawtooth', 220, 70, 0.18, 0.12); break;
    case 'boom':   noise(0.3, 0.35, 420); tone('sine', 120, 40, 0.25, 0.25); break;
    case 'die':    sfxThrottled('die', 60, function () { tone('square', 320, 60, 0.12, 0.10); }); break;
    case 'build':  tone('sine', 500, 500, 0.07, 0.18); tone('sine', 750, 750, 0.09, 0.18, 0.08); break;
    case 'up':     tone('sine', 420, 900, 0.18, 0.2); break;
    case 'sell':   tone('sine', 650, 220, 0.18, 0.18); break;
    case 'emp':    tone('sawtooth', 1300, 55, 0.6, 0.3); noise(0.5, 0.3, 700); break;
    case 'wave':   tone('square', 440, 440, 0.12, 0.14); tone('square', 555, 555, 0.14, 0.14, 0.14); break;
    case 'boss':   tone('sawtooth', 90, 55, 0.7, 0.3); tone('sawtooth', 92, 57, 0.7, 0.3, 0.05); break;
    case 'leak':   tone('square', 110, 70, 0.3, 0.25); break;
    case 'coin':   sfxThrottled('coin', 80, function () { tone('sine', 880, 1320, 0.07, 0.08); }); break;
  }
}

// ============================================================
//  預烘焙發光貼圖（取代 shadowBlur；快且不吃 GPU）
// ============================================================
var glowCache = {};
function getGlow(color) {
  if (glowCache[color]) return glowCache[color];
  var s = 64, c = document.createElement('canvas');
  c.width = s; c.height = s;
  var g = c.getContext('2d');
  var grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 1;
  g.fillStyle = grad;
  // 用徑向漸層做出「中心實色→透明」，顏色帶 alpha 由外層 globalAlpha 控制
  grad.addColorStop(0, hexA(color, 0.9));
  grad.addColorStop(0.4, hexA(color, 0.35));
  grad.addColorStop(1, hexA(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  glowCache[color] = c;
  return c;
}
function drawGlow(x, y, r, color, alpha) {
  var img = getGlow(color);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function hexA(hex, a) {
  // #rrggbb -> rgba(r,g,b,a)
  var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

// ============================================================
//  遊戲狀態
// ============================================================
var G = null;          // 目前局面（null = 在開始畫面）
var uiMap = 0;         // 開始畫面選的地圖
var mouse = { x: -99, y: -99, c: -1, r: -1 };

function tileCenter(c, r) { return { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE }; }

function pathPointsTile(map) {
  // 格標航點 -> 像素航點（每條路徑一個陣列）
  return map.paths.map(function (p) {
    return p.map(function (t) { return { x: (t[0] + 0.5) * TILE, y: (t[1] + 0.5) * TILE }; });
  });
}

function computeBlocked(map) {
  // 路径佔用格（不可建塔）＋装饰格
  var blocked = {};
  map.paths.forEach(function (p) {
    for (var i = 0; i < p.length - 1; i++) {
      var a = p[i], b = p[i + 1];
      var dc = Math.sign(b[0] - a[0]), dr = Math.sign(b[1] - a[1]);
      var c = a[0], r = a[1];
      blocked[c + ',' + r] = true;
      while (c !== b[0] || r !== b[1]) {
        c += dc; r += dr;
        blocked[c + ',' + r] = true;
      }
    }
  });
  (map.deco || []).forEach(function (d) { blocked[d[0] + ',' + d[1]] = true; });
  return blocked;
}

// ---------- 背景預烘焙（地面＋路徑＋機房裝飾，只畫一次） ----------
function buildBackground(map) {
  var c = document.createElement('canvas');
  c.width = W; c.height = H;
  var g = c.getContext('2d');

  // 地板
  var grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0c1424');
  grad.addColorStop(1, '#0a101c');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // 防静电地板格線＋鎖孔斑點
  g.strokeStyle = 'rgba(70, 110, 170, 0.14)';
  g.lineWidth = 1;
  for (var i = 0; i <= COLS; i++) {
    g.beginPath(); g.moveTo(i * TILE + 0.5, 0); g.lineTo(i * TILE + 0.5, H); g.stroke();
  }
  for (var j = 0; j <= ROWS; j++) {
    g.beginPath(); g.moveTo(0, j * TILE + 0.5); g.lineTo(W, j * TILE + 0.5); g.stroke();
  }
  g.fillStyle = 'rgba(90, 130, 190, 0.10)';
  for (var cc = 0; cc < COLS; cc++) {
    for (var rr = 0; rr < ROWS; rr++) {
      if ((cc + rr) % 2 === 0) {
        g.beginPath();
        g.arc((cc + 0.5) * TILE, (rr + 0.5) * TILE, 1.4, 0, 7);
        g.fill();
      }
    }
  }

  // 路徑：外層光暈邊（雙層描邊，不用 shadowBlur）-> 暗槽 -> 內芯
  map.paths.forEach(function (p) {
    var pts = p.map(function (t) { return [(t[0] + 0.5) * TILE, (t[1] + 0.5) * TILE]; });
    function stroke(w, style) {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (var k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
      g.lineWidth = w; g.strokeStyle = style;
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.stroke();
    }
    stroke(TILE * 0.92, 'rgba(38, 247, 227, 0.10)');   // 外暈
    stroke(TILE * 0.80, '#16283e');                     // 槽體
    stroke(TILE * 0.66, '#1d3450');                     // 內面
    stroke(TILE * 0.66, 'rgba(120, 200, 255, 0.05)');
  });

  // 路徑邊條（虛線電纜感）
  g.setLineDash([6, 10]);
  map.paths.forEach(function (p) {
    g.beginPath();
    g.moveTo((p[0][0] + 0.5) * TILE, (p[0][1] + 0.5) * TILE);
    for (var k = 1; k < p.length; k++) g.lineTo((p[k][0] + 0.5) * TILE, (p[k][1] + 0.5) * TILE);
    g.lineWidth = TILE * 0.80;
    g.strokeStyle = 'rgba(38, 247, 227, 0.05)';
    g.lineJoin = 'round';
    g.stroke();
  });
  g.setLineDash([]);

  // 機機櫃裝飾（2.5D 立體机柜）
  (map.deco || []).forEach(function (d) {
    drawRack(g, (d[0] + 0.5) * TILE, (d[1] + 0.5) * TILE);
  });

  // 入口 / 出口標記
  map.paths.forEach(function (p) {
    var s = p[0], e = p[p.length - 1];
    drawPad(g, (s[0] + 0.5) * TILE, (s[1] + 0.5) * TILE, '#ff5252', 'IN');
    drawPad(g, (e[0] + 0.5) * TILE, (e[1] + 0.5) * TILE, '#35d084', 'OUT');
  });

  return c;
}

function drawRack(g, x, y) {
  // 阴影
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.beginPath(); g.ellipse(x, y + 14, 17, 6, 0, 0, 7); g.fill();
  // 机柜側面（厚度）
  g.fillStyle = '#141c2c';
  g.fillRect(x - 15, y - 12, 30, 26);
  // 机柜頂面
  g.fillStyle = '#232f47';
  g.beginPath();
  g.moveTo(x - 15, y - 12); g.lineTo(x + 15, y - 12);
  g.lineTo(x + 12, y - 17); g.lineTo(x - 12, y - 17);
  g.closePath(); g.fill();
  // 正面面板＋指示燈
  g.fillStyle = '#1a2438';
  g.fillRect(x - 13, y - 10, 26, 22);
  for (var i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? 'rgba(53, 208, 132, 0.8)' : 'rgba(64, 156, 255, 0.8)';
    g.fillRect(x - 10, y - 7 + i * 5, 3, 2);
    g.fillStyle = 'rgba(255, 213, 79, 0.5)';
    g.fillRect(x - 5, y - 7 + i * 5, 2, 2);
  }
  g.strokeStyle = 'rgba(120, 170, 240, 0.25)';
  g.lineWidth = 1;
  g.strokeRect(x - 15.5, y - 12.5, 31, 27);
}

function drawPad(g, x, y, color, label) {
  g.fillStyle = hexA(color, 0.16);
  g.beginPath(); g.ellipse(x, y, 20, 12, 0, 0, 7); g.fill();
  g.strokeStyle = hexA(color, 0.7);
  g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, y, 20, 12, 0, 0, 7); g.stroke();
  g.fillStyle = hexA(color, 0.9);
  g.font = 'bold 10px monospace';
  g.textAlign = 'center';
  g.fillText(label, x, y + 3);
}

// ============================================================
//  實體
// ============================================================
var ENEMY_ID = 1;
function makeEnemy(type, hpMul) {
  var b = ENEMIES[type];
  var map = G.map;
  var pathIdx = G.paths.length > 1 ? (ENEMY_ID % G.paths.length) : 0;
  var pts = G.paths[pathIdx];
  var e = {
    id: ENEMY_ID++, type: type,
    hp: Math.round(b.hp * hpMul), maxhp: Math.round(b.hp * hpMul),
    spd: b.spd, gold: b.gold, armor: b.armor, r: b.r, leak: b.leak,
    stealth: !!b.stealth, boss: !!b.boss,
    x: pts[0].x, y: pts[0].y, seg: 0, dist: 0,
    slowT: 0, slowAmt: 0, freeze: 0, flash: 0,
    revealed: !b.stealth, angle: 0, wob: Math.random() * 7
  };
  return e;
}

function makeTower(type, c, r) {
  var p = tileCenter(c, r);
  return {
    type: type, c: c, r: r, x: p.x, y: p.y, lv: 1,
    invested: TOWERS[type].cost,
    cd: 0, angle: -Math.PI / 2, spin: 0, pulse: 0, recoil: 0,
    rateMul: 1
  };
}

function towerStat(t, key) { return TOWERS[t.type][key][t.lv - 1]; }
function towerRange(t) { return towerStat(t, 'range'); }

// ============================================================
//  波次
// ============================================================
function waveQueue(n) {
  // 回傳 [{type, t}] 依時間排序的出怪清單
  var q = [], t = 0;
  function add(type, count, gap, delay) {
    if (delay) t = Math.max(t, delay);
    for (var i = 0; i < count; i++) { q.push({ type: type, t: t }); t += gap; }
    t += 1.2;
  }
  switch (n) {
    case 1: add('crawler', 8, 0.9); break;
    case 2: add('crawler', 14, 0.7); break;
    case 3: add('crawler', 10, 0.6); add('heavy', 4, 1.4); break;
    case 4: add('stealth', 6, 1.0); add('crawler', 12, 0.5); break;
    case 5: add('heavy', 6, 1.0); add('boss5', 1, 2, 2); add('crawler', 8, 0.5); break;
    case 6: add('crawler', 16, 0.45); add('stealth', 6, 0.9); break;
    case 7: add('heavy', 10, 0.9); add('stealth', 8, 0.8); break;
    case 8: add('crawler', 18, 0.4); add('heavy', 8, 0.9); add('stealth', 6, 0.7); break;
    case 9: add('heavy', 14, 0.7); add('stealth', 10, 0.6); break;
    case 10:
      add('crawler', 16, 0.35); add('heavy', 10, 0.7);
      add('stealth', 8, 0.6); add('boss10', 1, 2, 3);
      break;
  }
  q.sort(function (a, b) { return a.t - b.t; });
  return q;
}

function startWave() {
  G.wave++;
  G.phase = 'wave';
  G.spawnQueue = waveQueue(G.wave);
  G.spawnT = 0;
  G.hpMul = 1 + 0.13 * (G.wave - 1);
  sfx(G.wave === 5 || G.wave === 10 ? 'boss' : 'wave');
  if (G.wave === 5 || G.wave === 10) {
    addFloat(W / 2, H / 2 - 60, '⚠ APT 魔王來襲 ⚠', '#ff5252', 2.2, 22);
  }
  syncHud(true);
}

function startInter(sec) {
  G.phase = 'inter';
  G.interT = sec;
  syncHud(true);
}

// ============================================================
//  战斗邏輯
// ============================================================
function damageEnemy(e, dmg, opts) {
  if (e.dead) return;
  opts = opts || {};
  var real = Math.max(1, Math.round(dmg) - (opts.pierceArmor ? 0 : e.armor));
  e.hp -= real;
  e.flash = 0.08;
  if (e.hp <= 0) {
    e.dead = true;
    G.gold += e.gold;
    addFloat(e.x, e.y - e.r - 6, '+' + e.gold, '#ffd54f', 0.8, 12);
    burst(e.x, e.y, e.boss ? '#ff5252' : '#9fc3ef', e.boss ? 26 : 8);
    sfx('die'); sfx('coin');
    if (e.boss) { G.shake = 0.35; }
  } else if (opts.crit) {
    addFloat(e.x + rnd(-6, 6), e.y - e.r - 4, real + '!', '#ffeb3b', 0.5, 12);
  }
}

function explode(x, y, radius, dmg) {
  G.shake = Math.max(G.shake, 0.18);
  sfx('boom');
  // 光效：預烘貼圖＋擴張環（不使用 shadowBlur）
  G.fx.push({ kind: 'flash', x: x, y: y, r: radius * 1.4, color: '#ffab40', t: 0, dur: 0.25 });
  G.fx.push({ kind: 'ring', x: x, y: y, r0: 6, r1: radius, color: '#ff7043', t: 0, dur: 0.3 });
  burst(x, y, '#ffcc80', 14);
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (!e.dead && dist(x, y, e.x, e.y) <= radius + e.r) {
      damageEnemy(e, dmg, { pierceArmor: true });   // 爆炸半穿甲
    }
  }
}

function burst(x, y, color, n) {
  if (G.parts.length > 260) return;      // 粒子上限，保護效能
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2, s = rnd(30, 130);
    G.parts.push({
      x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
      t: 0, dur: rnd(0.25, 0.55), color: color, r: rnd(1.5, 3.5)
    });
  }
}

function addFloat(x, y, text, color, dur, size) {
  G.floats.push({ x: x, y: y, text: text, color: color, t: 0, dur: dur || 1, size: size || 13 });
}

function targetable(e) { return !e.dead && (e.revealed || !e.stealth); }

function findTarget(t) {
  var best = null, range = towerRange(t);
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (!targetable(e)) continue;
    if (dist(t.x, t.y, e.x, e.y) > range + e.r) continue;
    if (!best || e.dist > best.dist) best = e;
  }
  return best;
}

function updateTowers(dt) {
  // SIEM 光環：重算每座塔的攻速倍率＋隱形怪照明
  var siems = [];
  for (var i = 0; i < G.towers.length; i++) {
    if (G.towers[i].type === 'siem') siems.push(G.towers[i]);
  }
  for (i = 0; i < G.towers.length; i++) {
    var t = G.towers[i];
    t.rateMul = 1;
    if (t.type === 'siem') continue;
    for (var k = 0; k < siems.length; k++) {
      var s = siems[k];
      if (dist(s.x, s.y, t.x, t.y) <= towerRange(s)) {
        t.rateMul = Math.max(t.rateMul, 1 + towerStat(s, 'buff'));
      }
    }
  }
  // 隱形怪是否被照亮
  for (i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (!e.stealth) continue;
    e.revealed = false;
    for (k = 0; k < siems.length; k++) {
      if (dist(siems[k].x, siems[k].y, e.x, e.y) <= towerRange(siems[k])) { e.revealed = true; break; }
    }
  }

  for (i = 0; i < G.towers.length; i++) {
    var tw = G.towers[i];
    tw.pulse += dt;
    tw.recoil = Math.max(0, tw.recoil - dt * 6);
    if (tw.type === 'firewall') {
      // 光環：減速＋灼傷（灼傷不吃護甲，較直覺）
      var rng = towerRange(tw), dps = towerStat(tw, 'dps');
      for (var j = 0; j < G.enemies.length; j++) {
        var en = G.enemies[j];
        if (en.dead) continue;
        if (dist(tw.x, tw.y, en.x, en.y) <= rng + en.r) {
          en.slowT = 0.15;
          en.slowAmt = Math.max(en.slowAmt, towerStat(tw, 'slow'));
          damageEnemy(en, dps * dt, { pierceArmor: true });
        }
      }
      continue;
    }
    if (tw.type === 'siem') { tw.spin += dt * 2.2; continue; }

    tw.cd -= dt * tw.rateMul;
    var target = findTarget(tw);
    if (target) {
      var want = Math.atan2(target.y - tw.y, target.x - tw.x);
      tw.angle = rotateTo(tw.angle, want, dt * 10);
      if (tw.cd <= 0 && Math.abs(angDiff(tw.angle, want)) < 0.35) {
        tw.cd = 1 / towerStat(tw, 'rate');
        if (tw.type === 'waf') fireWaf(tw, target);
        else if (tw.type === 'edr') fireMissile(tw, target);
      }
    } else {
      tw.spin += dt * 0.6;
    }
  }
}

function rotateTo(cur, want, step) {
  var d = angDiff(cur, want);
  if (Math.abs(d) <= step) return want;
  return cur + Math.sign(d) * step;
}
function angDiff(a, b) {
  var d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function fireWaf(tw, e) {
  var dmg = towerStat(tw, 'dmg');
  var crit = Math.random() < towerStat(tw, 'crit');
  if (crit) dmg *= TOWERS.waf.critMul;
  var mx = tw.x + Math.cos(tw.angle) * 16, my = tw.y - 8 + Math.sin(tw.angle) * 16;
  G.beams.push({ x1: mx, y1: my, x2: e.x, y2: e.y, t: 0, dur: 0.07, crit: crit });
  G.fx.push({ kind: 'flash', x: mx, y: my, r: 10, color: '#26f7e3', t: 0, dur: 0.08 });
  tw.recoil = 1;
  damageEnemy(e, dmg, { crit: crit });
  sfx('laser');
}

function fireMissile(tw, e) {
  G.shots.push({
    x: tw.x, y: tw.y - 10, target: e, tx: e.x, ty: e.y,
    spd: 240, dmg: towerStat(tw, 'dmg'), aoe: towerStat(tw, 'aoe'),
    angle: tw.angle
  });
  tw.recoil = 1;
  sfx('missile');
}

function fireEmp() {
  if (!G || G.phase === 'over' || G.phase === 'win') return;
  if (G.empCd > 0) return;
  G.empCd = 60;
  sfx('emp');
  G.shake = 0.4;
  G.fx.push({ kind: 'emp', x: W / 2, y: H / 2, t: 0, dur: 0.8 });
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (e.dead) continue;
    e.freeze = 3;
    damageEnemy(e, 120 + G.wave * 8, { pierceArmor: true });
  }
  addFloat(W / 2, H / 2, 'EMP 全網冷凍！', '#d1b3ff', 1.4, 20);
}

// ============================================================
//  更新
// ============================================================
function update(dt) {
  if (!G || G.paused || G.phase === 'over' || G.phase === 'win') return;
  G.time += dt;
  G.shake = Math.max(0, G.shake - dt);
  if (G.empCd > 0) G.empCd = Math.max(0, G.empCd - dt);

  // 波次調度
  if (G.phase === 'inter') {
    G.interT -= dt;
    if (G.interT <= 0) startWave();
  } else if (G.phase === 'wave') {
    G.spawnT += dt;
    while (G.spawnQueue.length && G.spawnQueue[0].t <= G.spawnT) {
      var item = G.spawnQueue.shift();
      G.enemies.push(makeEnemy(item.type, G.hpMul));
    }
    if (!G.spawnQueue.length && !G.enemies.length) {
      // 波次完成
      var bonus = 20 + G.wave * 5;
      G.gold += bonus;
      addFloat(W / 2, 70, '波次獎勵 +' + bonus, '#ffd54f', 1.4, 15);
      if (G.wave >= 10) { endGame(true); return; }
      startInter(12);
    }
  }

  // 敵人
  for (var i = 0; i < G.enemies.length; i++) {
    var e = G.enemies[i];
    if (e.dead) continue;
    if (e.flash > 0) e.flash -= dt;
    if (e.slowT > 0) { e.slowT -= dt; if (e.slowT <= 0) e.slowAmt = 0; }
    if (e.freeze > 0) e.freeze -= dt;

    var spd = e.spd * (1 - e.slowAmt) * (e.freeze > 0 ? 0 : 1);
    var pts = G.paths[e.pathOf];
    if (!pts) { pts = G.paths[0]; }
    var wp = pts[e.seg + 1];
    if (!wp) { // 達終點
      e.dead = true; e.leaked = true;
      G.lives -= e.leak;
      sfx('leak');
      G.shake = Math.max(G.shake, 0.15);
      addFloat(W - 40, (pts[pts.length - 1].y), '-' + e.leak + ' ❤', '#ff5252', 1.2, 15);
      if (G.lives <= 0) { G.lives = 0; endGame(false); return; }
      continue;
    }
    var dx = wp.x - e.x, dy = wp.y - e.y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    e.angle = Math.atan2(dy, dx);
    var mv = Math.min(spd * dt, d);
    e.x += dx / d * mv; e.y += dy / d * mv;
    e.dist += mv;
    e.wob += dt * 8;
    if (d <= mv + 0.5) { e.seg++; }
  }
  G.enemies = G.enemies.filter(function (e) { return !e.dead; });

  updateTowers(dt);

  // 飛彈
  for (i = 0; i < G.shots.length; i++) {
    var s = G.shots[i];
    if (s.target && !s.target.dead) { s.tx = s.target.x; s.ty = s.target.y; }
    var ddx = s.tx - s.x, ddy = s.ty - s.y;
    var dd = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
    s.angle = Math.atan2(ddy, ddx);
    var step = s.spd * dt;
    if (dd <= step) {
      s.done = true;
      explode(s.tx, s.ty, s.aoe, s.dmg);
    } else {
      s.x += ddx / dd * step; s.y += ddy / dd * step;
    }
  }
  G.shots = G.shots.filter(function (s) { return !s.done; });

  // 光束/特效/粒子/浮字
  G.beams = G.beams.filter(function (b) { b.t += dt; return b.t < b.dur; });
  G.fx = G.fx.filter(function (f) { f.t += dt; return f.t < f.dur; });
  for (i = 0; i < G.parts.length; i++) {
    var p = G.parts[i];
    p.t += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 160 * dt;
  }
  G.parts = G.parts.filter(function (p) { return p.t < p.dur; });
  for (i = 0; i < G.floats.length; i++) {
    var f = G.floats[i];
    f.t += dt; f.y -= 22 * dt;
  }
  G.floats = G.floats.filter(function (f) { return f.t < f.dur; });
}

// 敵人被指派路徑：在 makeEnemy 用 ENEMY_ID 決定，這裡補記 pathOf
var _origMake = makeEnemy;
makeEnemy = function (type, hpMul) {
  var e = _origMake(type, hpMul);
  e.pathOf = G.paths.length > 1 ? (e.id % G.paths.length) : 0;
  var pts = G.paths[e.pathOf];
  e.x = pts[0].x; e.y = pts[0].y;
  return e;
};

// ============================================================
//  渲染
// ============================================================
function draw() {
  ctx.clearRect(0, 0, W, H);
  if (!G) {
    ctx.fillStyle = '#0a101c';
    ctx.fillRect(0, 0, W, H);
    return;
  }
  ctx.save();
  if (G.shake > 0) {
    ctx.translate(rnd(-1, 1) * G.shake * 8, rnd(-1, 1) * G.shake * 8);
  }
  ctx.drawImage(G.bg, 0, 0);

  // 建塔模式：可建格提示
  if (G.pendingTile || G.buildOpen) {
    for (var c = 0; c < COLS; c++) {
      for (var r = 0; r < ROWS; r++) {
        if (G.blocked[c + ',' + r]) continue;
        var occupied = towerAt(c, r);
        if (occupied) continue;
        ctx.fillStyle = 'rgba(53, 208, 132, 0.10)';
        ctx.fillRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4);
      }
    }
  }
  if (G.buildOpen && mouse.c >= 0) {
    var ok = !G.blocked[mouse.c + ',' + mouse.r] && !towerAt(mouse.c, mouse.r);
    ctx.strokeStyle = ok ? 'rgba(53,208,132,0.9)' : 'rgba(255,82,82,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(mouse.c * TILE + 2, mouse.r * TILE + 2, TILE - 4, TILE - 4);
  }

  // 選取/待建的範圍圈
  var showRange = null;
  if (G.sel) showRange = { x: G.sel.x, y: G.sel.y, r: towerRange(G.sel), color: TOWERS[G.sel.type].color };
  if (showRange) {
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = hexA(showRange.color, 0.65);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(showRange.x, showRange.y, showRange.r, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = hexA(showRange.color, 0.05);
    ctx.beginPath(); ctx.arc(showRange.x, showRange.y, showRange.r, 0, 7); ctx.fill();
  }

  // 2.5D 深度排序：塔與敌人依 y 由小到大畫
  var order = [];
  for (var i = 0; i < G.towers.length; i++) order.push({ y: G.towers[i].y, kind: 'tower', o: G.towers[i] });
  for (i = 0; i < G.enemies.length; i++) order.push({ y: G.enemies[i].y, kind: 'enemy', o: G.enemies[i] });
  order.sort(function (a, b) { return a.y - b.y; });
  for (i = 0; i < order.length; i++) {
    if (order[i].kind === 'tower') drawTower(order[i].o);
    else drawEnemy(order[i].o);
  }

  drawShots();
  drawBeams();
  drawFx();
  drawFloats();
  ctx.restore();
}

function towerAt(c, r) {
  for (var i = 0; i < G.towers.length; i++) {
    if (G.towers[i].c === c && G.towers[i].r === r) return G.towers[i];
  }
  return null;
}

// ---------- 塔绘制（底座陰影＋圓柱厚度＋旋轉砲管） ----------
function drawTower(t) {
  var cfg = TOWERS[t.type];
  var x = t.x, y = t.y;

  // 地面陰影
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath(); ctx.ellipse(x, y + 11, 19, 7, 0, 0, 7); ctx.fill();

  // 圓柱側面（厚度）
  ctx.fillStyle = cfg.dark;
  ctx.beginPath();
  ctx.ellipse(x, y + 5, 16, 8, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillRect(x - 16, y - 3, 32, 8);
  ctx.beginPath(); ctx.ellipse(x, y + 5, 16, 8, 0, 0, Math.PI); ctx.fill();

  // 圓柱頂面
  ctx.fillStyle = '#2a3a55';
  ctx.beginPath(); ctx.ellipse(x, y - 3, 16, 8, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = hexA(cfg.color, 0.8);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 等級指示（前方小點）
  for (var l = 0; l < t.lv; l++) {
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.arc(x - 6 + l * 6, y + 9, 2, 0, 7); ctx.fill();
  }

  if (t.type === 'firewall') {
    drawFirewall(t, x, y);
  } else if (t.type === 'waf') {
    drawWaf(t, x, y);
  } else if (t.type === 'edr') {
    drawEdr(t, x, y);
  } else {
    drawSiem(t, x, y);
  }

  // SIEM 光环線（連接到被強化的塔，淡淡一條）
  if (t.type === 'siem') {
    var rng = towerRange(t);
    ctx.strokeStyle = hexA(cfg.color, 0.10 + 0.04 * Math.sin(t.pulse * 3));
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y - 3, rng, 0, 7); ctx.stroke();
  }
}

function drawFirewall(t, x, y) {
  var cfg = TOWERS.firewall;
  // 冰藍核心水晶
  ctx.fillStyle = cfg.color;
  ctx.beginPath();
  ctx.moveTo(x, y - 20); ctx.lineTo(x + 7, y - 8); ctx.lineTo(x, y - 2); ctx.lineTo(x - 7, y - 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e1f5fe'; ctx.lineWidth = 1; ctx.stroke();
  // 高亮面
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - 20); ctx.lineTo(x + 7, y - 8); ctx.lineTo(x, y - 2);
  ctx.closePath(); ctx.fill();
  // 旋轉冰環（雙層描邊光暈）
  var pr = 12 + 2 * Math.sin(t.pulse * 4);
  ctx.strokeStyle = hexA(cfg.color, 0.5);
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x, y - 3, pr + 5, (pr + 5) * 0.5, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = hexA('#e1f5fe', 0.75);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x, y - 3, pr + 5, (pr + 5) * 0.5, 0, 0, 7); ctx.stroke();
  // 預烘光暈（低透明度）
  drawGlow(x, y - 10, 22, cfg.color, 0.20 + 0.06 * Math.sin(t.pulse * 4));
}

function drawWaf(t, x, y) {
  var cfg = TOWERS.waf;
  var rec = t.recoil * 3;
  ctx.save();
  ctx.translate(x, y - 8);
  ctx.rotate(t.angle);
  // 砲座
  ctx.fillStyle = '#31517a';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = hexA(cfg.color, 0.9); ctx.lineWidth = 1.5; ctx.stroke();
  // 砲管（雙層：外殼＋能量芯）
  ctx.fillStyle = '#3d6396';
  ctx.fillRect(2 - rec, -3, 16, 6);
  ctx.fillStyle = cfg.color;
  ctx.fillRect(4 - rec, -1.5, 13, 3);
  ctx.fillStyle = '#e0fffb';
  ctx.fillRect(15 - rec, -1, 3, 2);
  ctx.restore();
  // 槍口光暈
  if (t.recoil > 0.4) {
    var mx = x + Math.cos(t.angle) * 20, my = y - 8 + Math.sin(t.angle) * 20;
    drawGlow(mx, my, 12, cfg.color, t.recoil * 0.8);
  }
  drawGlow(x, y - 8, 14, cfg.color, 0.16);
}

function drawEdr(t, x, y) {
  var cfg = TOWERS.edr;
  ctx.save();
  ctx.translate(x, y - 9);
  ctx.rotate(t.angle);
  // 發射箱
  ctx.fillStyle = '#4a3327';
  ctx.fillRect(-9, -8, 18, 16);
  ctx.strokeStyle = hexA(cfg.color, 0.85);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-9, -8, 18, 16);
  // 飛彈管（2x2）
  for (var i = 0; i < 4; i++) {
    var px = -4 + (i % 2) * 8, py = -4 + Math.floor(i / 2) * 8;
    ctx.fillStyle = '#2a1c14';
    ctx.beginPath(); ctx.arc(px, py - t.recoil * 2, 3, 0, 7); ctx.fill();
    ctx.fillStyle = cfg.color;
    ctx.beginPath(); ctx.arc(px, py - t.recoil * 2, 1.4, 0, 7); ctx.fill();
  }
  ctx.restore();
  drawGlow(x, y - 9, 16, cfg.color, 0.14);
}

function drawSiem(t, x, y) {
  var cfg = TOWERS.siem;
  // 雷达基座
  ctx.fillStyle = '#3a2f55';
  ctx.beginPath(); ctx.ellipse(x, y - 5, 10, 5, 0, 0, 7); ctx.fill();
  // 旋轉盤面
  ctx.save();
  ctx.translate(x, y - 12);
  ctx.rotate(t.spin);
  ctx.strokeStyle = cfg.color;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.stroke();
  // 掃描臂（雙層描邊光暈）
  ctx.strokeStyle = hexA(cfg.color, 0.85);
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, 0); ctx.stroke();
  ctx.strokeStyle = 'rgba(240,230,255,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, 0); ctx.stroke();
  ctx.restore();
  // 掃描扇形（預烘光暈替代）
  drawGlow(x, y - 12, 15, cfg.color, 0.22);
}

// ---------- 敌人绘制 ----------
function drawEnemy(e) {
  var x = e.x, y = e.y;
  // 陰影
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, y + e.r * 0.55, e.r * 0.95, e.r * 0.38, 0, 0, 7); ctx.fill();

  var alpha = 1;
  if (e.stealth && !e.revealed) {
    alpha = 0.16 + 0.07 * Math.sin(G.time * 6 + e.wob);
  }
  ctx.globalAlpha = alpha;

  ctx.save();
  ctx.translate(x, y - 4);
  if (e.type === 'crawler') drawCrawler(e);
  else if (e.type === 'heavy') drawHeavy(e);
  else if (e.type === 'stealth') drawStealth(e);
  else drawBoss(e);
  ctx.restore();

  // 受擊閃白
  if (e.flash > 0) {
    ctx.globalAlpha = alpha * Math.min(1, e.flash * 9);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y - 4, e.r + 2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;

  //  freezes 冰凍提示
  if (e.freeze > 0) {
    ctx.strokeStyle = 'rgba(160, 220, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y - 4, e.r + 4, 0, 7); ctx.stroke();
    drawGlow(x, y - 4, e.r + 8, '#a0dcff', 0.25);
  }
  // 緩速標記
  if (e.slowAmt > 0 && e.freeze <= 0) {
    ctx.fillStyle = 'rgba(79, 195, 247, 0.8)';
    ctx.beginPath(); ctx.arc(x + e.r * 0.7, y - e.r - 2, 2.2, 0, 7); ctx.fill();
  }

  // 血條
  var bw = Math.max(20, e.r * 2.2);
  var pct = clamp(e.hp / e.maxhp, 0, 1);
  var bx = x - bw / 2, by = y - e.r - 12;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
  ctx.fillStyle = pct > 0.5 ? '#35d084' : (pct > 0.25 ? '#ffd54f' : '#ff5252');
  ctx.fillRect(bx, by, bw * pct, 3);
  if (e.boss) {
    ctx.strokeStyle = 'rgba(255,82,82,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 1.5, by - 1.5, bw + 3, 6);
  }
}

function drawCrawler(e) {
  // 爬蟲小兵：綠色甲蟲＋六腳動畫
  var wig = Math.sin(e.wob) * 0.25;
  ctx.strokeStyle = '#1b5e20';
  ctx.lineWidth = 2;
  for (var s = -1; s <= 1; s += 2) {
    for (var i = 0; i < 3; i++) {
      var lx = -5 + i * 5;
      var la = Math.sin(e.wob + i * 2 + (s > 0 ? 1.5 : 0)) * 3;
      ctx.beginPath();
      ctx.moveTo(lx, s * 3);
      ctx.lineTo(lx + la, s * (e.r + 2));
      ctx.stroke();
    }
  }
  ctx.rotate(e.angle + Math.PI / 2);
  // 身体
  ctx.fillStyle = '#43a047';
  ctx.beginPath(); ctx.ellipse(0, 0, e.r * 0.75, e.r, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#2e7d32';
  ctx.beginPath(); ctx.ellipse(0, e.r * 0.35, e.r * 0.55, e.r * 0.5, 0, 0, 7); ctx.fill();
  // 鏡面高光
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-e.r * 0.25, -e.r * 0.3, e.r * 0.2, e.r * 0.35, 0.4, 0, 7); ctx.fill();
  // 復眼
  ctx.fillStyle = '#ffca28';
  ctx.beginPath(); ctx.arc(-3, -e.r * 0.55, 2, 0, 7); ctx.arc(3, -e.r * 0.55, 2, 0, 7); ctx.fill();
}

function drawHeavy(e) {
  // 勒索病毒重裝兵：暗紅裝甲方塊＋鎖頭
  ctx.rotate(Math.sin(e.wob * 0.5) * 0.06);
  var r = e.r;
  // 裝甲本體
  ctx.fillStyle = '#8e2a2a';
  roundRect(ctx, -r, -r, r * 2, r * 2, 4); ctx.fill();
  ctx.fillStyle = '#b73636';
  roundRect(ctx, -r + 2, -r + 2, r * 2 - 4, r * 2 - 8, 3); ctx.fill();
  // 裝甲鉚釘
  ctx.fillStyle = '#5d1a1a';
  for (var i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(-r + 4 + (i % 2) * (r * 2 - 8), -r + 4 + Math.floor(i / 2) * (r * 2 - 12), 1.8, 0, 7);
    ctx.fill();
  }
  // 锁頭（勒索意象）
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, -2, 4, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#ffd54f';
  ctx.fillRect(-5, -2, 10, 8);
  ctx.fillStyle = '#8e2a2a';
  ctx.beginPath(); ctx.arc(0, 1.5, 1.6, 0, 7); ctx.fill();
  // 高光
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(-r + 2, -r + 2, r * 2 - 4, 4);
}

function drawStealth(e) {
  // 0-Day 隱形怪：紫色水母/幽靈
  var r = e.r;
  var pul = 1 + Math.sin(e.wob * 1.4) * 0.08;
  ctx.fillStyle = e.revealed ? '#9575cd' : '#7e57c2';
  ctx.beginPath();
  ctx.arc(0, -2, r * pul, Math.PI, 0);
  ctx.lineTo(r * pul, 4);
  // 波浪底邊
  for (var i = 3; i >= -3; i--) {
    ctx.quadraticCurveTo(i * (r / 3) + r / 6, 4 + (i % 2 ? 3 : -1), (i - 1) * (r / 3), 4);
  }
  ctx.closePath(); ctx.fill();
  // 觸手
  ctx.strokeStyle = hexA('#b39ddb', 0.8);
  ctx.lineWidth = 1.5;
  for (i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 4, 4);
    ctx.quadraticCurveTo(i * 4 + Math.sin(e.wob + i) * 3, 9, i * 4 + Math.sin(e.wob * 1.3 + i) * 4, 13);
    ctx.stroke();
  }
  // 眼
  ctx.fillStyle = e.revealed ? '#ffffff' : 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.arc(-3, -4, 1.8, 0, 7); ctx.arc(3, -4, 1.8, 0, 7); ctx.fill();
  if (e.revealed) drawGlow(0, -2, r + 8, '#b388ff', 0.3);
}

function drawBoss(e) {
  var r = e.r;
  var pul = 1 + Math.sin(e.wob) * 0.05;
  // 光暈（預烘貼圖）
  drawGlow(0, 0, r + 16, '#ff5252', 0.3);
  // 不規則身軀（尖刺團塊）
  ctx.fillStyle = '#4a1440';
  ctx.beginPath();
  for (var i = 0; i <= 10; i++) {
    var a = (i / 10) * Math.PI * 2;
    var spike = (i % 2 === 0) ? r * 1.25 * pul : r * 0.85;
    var px = Math.cos(a + e.wob * 0.15) * spike;
    var py = Math.sin(a + e.wob * 0.15) * spike;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ff5252';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 核心
  ctx.fillStyle = '#ff1744';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.45 * pul, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.12, r * 0.16, 0, 7); ctx.fill();
  // 「APT」字樣
  ctx.fillStyle = '#ffdde1';
  ctx.font = 'bold ' + Math.round(r * 0.5) + 'px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('APT', 0, r * 0.9);
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---------- 飛彈 / 光束 / 特效 / 浮字 ----------
function drawShots() {
  for (var i = 0; i < G.shots.length; i++) {
    var s = G.shots[i];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    // 尾焰（預烘貼圖）
    drawGlow(-8, 0, 8, '#ffab40', 0.8);
    // 彈体
    ctx.fillStyle = '#eceff1';
    ctx.beginPath();
    ctx.moveTo(7, 0); ctx.lineTo(-4, -3); ctx.lineTo(-2, 0); ctx.lineTo(-4, 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7043';
    ctx.fillRect(-4, -1.2, 4, 2.4);
    ctx.restore();
  }
}

function drawBeams() {
  for (var i = 0; i < G.beams.length; i++) {
    var b = G.beams[i];
    var a = 1 - b.t / b.dur;
    // 雙層描邊光暈（外暈＋白芯）
    ctx.strokeStyle = hexA(b.crit ? '#ffeb3b' : '#26f7e3', 0.30 * a);
    ctx.lineWidth = b.crit ? 6 : 4;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * a) + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  }
}

function drawFx() {
  for (var i = 0; i < G.fx.length; i++) {
    var f = G.fx[i];
    var k = f.t / f.dur;
    if (f.kind === 'flash') {
      drawGlow(f.x, f.y, f.r * (0.6 + k * 0.7), f.color, (1 - k) * 0.9);
    } else if (f.kind === 'ring') {
      ctx.strokeStyle = hexA(f.color, (1 - k) * 0.9);
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, lerp(f.r0, f.r1, k), 0, 7); ctx.stroke();
    } else if (f.kind === 'emp') {
      // 全場 EMP：雙擴張環＋藍白閃
      var rr = k * W * 0.75;
      ctx.strokeStyle = 'rgba(209, 179, 255,' + (1 - k) * 0.8 + ')';
      ctx.lineWidth = 5 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (1 - k) * 0.5 + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(f.x, f.y, rr * 0.86, 0, 7); ctx.stroke();
      if (k < 0.25) {
        ctx.fillStyle = 'rgba(190, 170, 255,' + (0.25 - k) * 1.2 + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }
  }
  // 粒子（小光點，預烘貼圖）
  for (i = 0; i < G.parts.length; i++) {
    var p = G.parts[i];
    var a = 1 - p.t / p.dur;
    drawGlow(p.x, p.y, p.r * 2.2, p.color, a * 0.8);
  }
}

function drawFloats() {
  ctx.textAlign = 'center';
  for (var i = 0; i < G.floats.length; i++) {
    var f = G.floats[i];
    var a = 1 - f.t / f.dur;
    ctx.globalAlpha = a;
    ctx.font = 'bold ' + f.size + 'px "Microsoft JhengHei", sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

// ============================================================
//  UI 同步
// ============================================================
var hudCache = {};
function setText(id, s) {
  if (hudCache[id] === s) return;
  hudCache[id] = s;
  $(id).textContent = s;
}
function syncHud(force) {
  if (!G) return;
  if (force) hudCache = {};
  setText('gold', String(Math.floor(G.gold)));
  setText('lives', String(G.lives));
  setText('wave', G.wave + '/10');
  // 提前出兵按钮
  var be = $('btnEarly');
  if (G.phase === 'inter' && G.wave < 10) {
    be.classList.remove('hidden');
    var bonus = Math.ceil(G.interT) * 2;
    setText('btnEarly', '▶ 提前出兵 (+' + bonus + '💰)  ' + Math.ceil(G.interT) + 's');
  } else {
    be.classList.add('hidden');
  }
  // EMP
  var btn = $('btnEmp'), cd = $('empCd');
  if (G.empCd > 0) {
    btn.classList.add('cool'); btn.classList.remove('ready');
    setText('empCd', Math.ceil(G.empCd) + '');
  } else {
    btn.classList.remove('cool'); btn.classList.add('ready');
    setText('empCd', '');
  }
}

function openBuildMenu(c, r, px, py) {
  closeMenus();
  G.buildOpen = true;
  G.pendingTile = { c: c, r: r };
  var m = $('buildMenu');
  TOWER_KEYS.forEach(function (k) {
    var cfg = TOWERS[k];
    var b = $('bm' + cap(k));
    b.textContent = cfg.name + '  $' + cfg.cost + '（' + cfg.desc + '）';
    b.classList.toggle('poor', G.gold < cfg.cost);
    b.onclick = function () { buildTower(k, c, r); };
  });
  placePanel(m, px, py);
  m.classList.remove('hidden');
}
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function openTowerPanel(t, px, py) {
  closeMenus();
  G.sel = t;
  var cfg = TOWERS[t.type];
  $('tpName').textContent = cfg.name + '  Lv' + t.lv;
  var lines = [];
  if (t.type === 'firewall') {
    lines.push('減速 ' + Math.round(towerStat(t, 'slow') * 100) + '%', '灼傷 ' + towerStat(t, 'dps') + '/秒', '範圍 ' + towerRange(t));
  } else if (t.type === 'waf') {
    lines.push('伤害 ' + towerStat(t, 'dmg'), '射速 ' + towerStat(t, 'rate') + '/秒', '暴擊 ' + Math.round(towerStat(t, 'crit') * 100) + '% ×' + cfg.critMul, '範圍 ' + towerRange(t));
  } else if (t.type === 'edr') {
    lines.push('爆炸 ' + towerStat(t, 'dmg') + '（半穿甲）', '範圍 ' + towerStat(t, 'aoe'), '射速 ' + towerStat(t, 'rate') + '/秒');
  } else {
    lines.push('攻速光環 +' + Math.round(towerStat(t, 'buff') * 100) + '%', '照明範圍 ' + towerRange(t), '（反隱形）');
  }
  $('tpStats').innerHTML = lines.join('<br>');
  var up = $('btnUpgrade');
  if (t.lv >= 3) {
    up.textContent = '已滿級 Lv3';
    up.classList.add('poor');
    up.onclick = null;
  } else {
    var cost = cfg.up[t.lv - 1];
    up.textContent = '⬆ 升級 Lv' + (t.lv + 1) + '  ($' + cost + ')';
    up.classList.toggle('poor', G.gold < cost);
    up.onclick = function () {
      if (G.gold < cost) { addFloat(t.x, t.y - 26, '金幣不足', '#ff5252', 0.9); return; }
      G.gold -= cost; t.lv++; t.invested += cost;
      sfx('up');
      addFloat(t.x, t.y - 26, 'LEVEL UP!', '#ffd54f', 0.9, 14);
      openTowerPanel(t, px, py);   // 重新整理面板
    };
  }
  var sell = $('btnSell');
  var refund = Math.round(t.invested * 0.7);
  sell.textContent = '💰 出售  (+$' + refund + ')';
  sell.onclick = function () {
    G.gold += refund;
    G.towers = G.towers.filter(function (x) { return x !== t; });
    G.sel = null;
    sfx('sell');
    addFloat(t.x, t.y - 20, '+' + refund, '#ffd54f', 0.9);
    closeMenus();
  };
  var m = $('towerPanel');
  placePanel(m, px, py);
  m.classList.remove('hidden');
}

function placePanel(m, px, py) {
  m.style.left = clamp(px, 4, W - 196) + 'px';
  m.style.top = clamp(py, 40, H - 220) + 'px';
}

function closeMenus() {
  $('buildMenu').classList.add('hidden');
  $('towerPanel').classList.add('hidden');
  if (G) { G.buildOpen = false; G.pendingTile = null; G.sel = null; }
}

function buildTower(type, c, r) {
  var cfg = TOWERS[type];
  if (G.gold < cfg.cost) {
    addFloat((c + 0.5) * TILE, (r + 0.5) * TILE, '金幣不足', '#ff5252', 0.9);
    return;
  }
  G.gold -= cfg.cost;
  G.towers.push(makeTower(type, c, r));
  sfx('build');
  addFloat((c + 0.5) * TILE, r * TILE, cfg.name + ' 部署', cfg.color, 1, 13);
  closeMenus();
}

// ============================================================
//  流程控制
// ============================================================
function initGame(mapIdx) {
  var map = MAPS[mapIdx];
  G = {
    map: map, mapIdx: mapIdx,
    bg: buildBackground(map),
    paths: pathPointsTile(map),
    blocked: computeBlocked(map),
    towers: [], enemies: [], shots: [], beams: [], parts: [], floats: [], fx: [],
    gold: 260, lives: 20,
    wave: 0, phase: 'inter', interT: 6,
    spawnQueue: [], spawnT: 0, hpMul: 1,
    speed: 1, paused: false,
    empCd: 0,
    sel: null, buildOpen: false, pendingTile: null,
    time: 0, shake: 0
  };
  hudCache = {};
  syncHud(true);
  setSpeedBtns();
  addFloat(W / 2, H / 2, '準備防禦！第一波 6 秒後抵達', '#26f7e3', 2.5, 18);
}

function endGame(win) {
  G.phase = win ? 'win' : 'over';
  $('endTitle').textContent = win ? '防衛成功！' : '機房淪陷…';
  $('endTitle').style.color = win ? '#26f7e3' : '#ff5252';
  $('endDesc').textContent = win
    ? '你在 ' + MAPS[G.mapIdx].name + ' 抵擋了全部 10 波攻擊，APT 已被擊退。'
    : '病毒攻破防線於 ' + MAPS[G.mapIdx].name +'（撐到第 ' + G.wave + ' 波）。調整塔的配置再試一次！';
  $('screenEnd').classList.remove('hidden');
  closeMenus();
}

function setSpeedBtns() {
  $('btnSpeed1').classList.toggle('on', G && G.speed === 1 && !G.paused);
  $('btnSpeed2').classList.toggle('on', G && G.speed === 2 && !G.paused);
  $('btnPause').classList.toggle('on', G && G.paused);
  $('btnPause').textContent = (G && G.paused) ? '▶ 繼續' : '⏸ 暫停';
}

// ============================================================
//  輸入
// ============================================================
cv.addEventListener('mousemove', function (ev) {
  var rect = cv.getBoundingClientRect();
  mouse.x = (ev.clientX - rect.left) * (W / rect.width);
  mouse.y = (ev.clientY - rect.top) * (H / rect.height);
  mouse.c = Math.floor(mouse.x / TILE);
  mouse.r = Math.floor(mouse.y / TILE);
});

cv.addEventListener('click', function (ev) {
  ensureAudio();
  if (!G || G.phase === 'over' || G.phase === 'win') return;
  var c = mouse.c, r = mouse.r;
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
  var rect = cv.getBoundingClientRect();
  var px = (ev.clientX - rect.left) * (W / rect.width);
  var py = (ev.clientY - rect.top) * (H / rect.height);

  var t = towerAt(c, r);
  if (t) { openTowerPanel(t, px + 14, py - 10); return; }
  if (!G.blocked[c + ',' + r]) { openBuildMenu(c, r, px + 14, py - 10); return; }
  closeMenus();
});

document.addEventListener('keydown', function (ev) {
  if (!G) return;
  if (ev.key === ' ') { G.paused = !G.paused; setSpeedBtns(); ev.preventDefault(); }
  if (ev.key === '1') { G.speed = 1; G.paused = false; setSpeedBtns(); }
  if (ev.key === '2') { G.speed = 2; G.paused = false; setSpeedBtns(); }
});

$('btnSpeed1').onclick = function () { if (G) { G.speed = 1; G.paused = false; setSpeedBtns(); } ensureAudio(); };
$('btnSpeed2').onclick = function () { if (G) { G.speed = 2; G.paused = false; setSpeedBtns(); } ensureAudio(); };
$('btnPause').onclick = function () { if (G) { G.paused = !G.paused; setSpeedBtns(); } ensureAudio(); };
$('btnMute').onclick = function () {
  ensureAudio();
  muted = !muted;
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.45;
  $('btnMute').textContent = muted ? '🔇' : '🔊';
};
$('btnEarly').onclick = function () {
  if (!G || G.phase !== 'inter') return;
  ensureAudio();
  var bonus = Math.ceil(G.interT) * 2;
  G.gold += bonus;
  addFloat(W / 2, 90, '提前出擊 +' + bonus + '💰', '#ffd54f', 1.3, 16);
  sfx('coin');
  startWave();
};
$('btnEmp').onclick = function () { ensureAudio(); fireEmp(); };
$('bmCancel').onclick = closeMenus;
$('btnCloseTp').onclick = closeMenus;

// 開始畫面
$('mapCard1').onclick = function () {
  uiMap = 0;
  $('mapCard1').classList.add('sel'); $('mapCard2').classList.remove('sel');
};
$('mapCard2').onclick = function () {
  uiMap = 1;
  $('mapCard2').classList.add('sel'); $('mapCard1').classList.remove('sel');
};
$('btnStart').onclick = function () {
  ensureAudio();
  $('screenStart').classList.add('hidden');
  $('screenEnd').classList.add('hidden');
  initGame(uiMap);
};
$('btnRetry').onclick = function () {
  $('screenEnd').classList.add('hidden');
  initGame(G ? G.mapIdx : uiMap);
};
$('btnMenu').onclick = function () {
  $('screenEnd').classList.add('hidden');
  $('screenStart').classList.remove('hidden');
  G = null;
};

// ============================================================
//  主循环（requestAnimationFrame；dt 上限避免跳幜大風暴）
// ============================================================
var lastTs = 0;
function frame(ts) {
  if (!lastTs) lastTs = ts;
  var dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  if (G && !G.paused) {
    // 2x 加速：跑兩次固定步長，模擬穩定
    var steps = G.speed;
    for (var i = 0; i < steps; i++) update(dt);
  }
  draw();
  syncHud(false);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- 除錯/自動化測試钩子（不影響遊玩） ----------
window.__CD = {
  start: initGame,
  build: function (type, c, r) { if (G) { G.gold += 9999; buildTower(type, c, r); G.gold -= 9999; } },
  emp: fireEmp,
  state: function () { return G; },
  frame: frame,
  wave: function () { if (G && G.phase === 'inter') startWave(); }
};