/* Cyber Defense TD — 2.5D 俯視角資安機房塔防
   純 Canvas 向量繪製，無 shadowBlur，1x DPR，預烘焙光暈貼圖 */
(function () {
'use strict';
var canvas = document.getElementById('gameCanvas');
var ctx = canvas.getContext('2d');
var W = canvas.width, H = canvas.height; // 960 x 600

var el = {};
['hud-gold','hud-wave','hud-lives','hud-kills','btn-speed','btn-pause','btn-mute','btn-restart',
 'wave-banner','toast','btn-build-firewall','btn-build-waf','btn-build-edr','btn-build-siem',
 'cost-firewall','cost-waf','cost-edr','cost-siem','btn-start','btn-warp','warp-gold','btn-emp','emp-cd',
 'tower-panel','tower-name','tower-level','btn-close','tower-stats','btn-upgrade','upgrade-cost','btn-sell','sell-value',
 'start-overlay','map-btn-1','map-btn-2','btn-play','end-overlay','end-title','end-sub','btn-again'
].forEach(function (id) { el[id] = document.getElementById(id); });

var AudioSys = {
  ctx: null, muted: false, lastPlay: {},
  ensure: function () {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone: function (freq, dur, type, vol, slideTo, delay) {
    if (this.muted || !this.ctx) return;
    var t0 = this.ctx.currentTime + (delay || 0);
    var o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  noise: function (dur, vol, freq) {
    if (this.muted || !this.ctx) return;
    var t0 = this.ctx.currentTime;
    var len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = this.ctx.createBufferSource(); src.buffer = buf;
    var f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 1200;
    var g = this.ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t0);
  },
  play: function (name) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    var now = performance.now();
    var minGap = (name === 'fire_waf' || name === 'fire_firewall') ? 70 : 30;
    if (this.lastPlay[name] && now - this.lastPlay[name] < minGap) return;
    this.lastPlay[name] = now;
    var self = this;
    switch (name) {
      case 'click': self.tone(700, 0.05, 'square', 0.06); break;
      case 'place': self.tone(320, 0.09, 'triangle', 0.16, 520); self.noise(0.08, 0.08, 900); break;
      case 'upgrade': self.tone(440, 0.09, 'square', 0.11, 660); self.tone(660, 0.12, 'square', 0.11, 990, 0.08); break;
      case 'sell': self.tone(520, 0.1, 'triangle', 0.12, 240); break;
      case 'fire_waf': self.tone(1150, 0.06, 'square', 0.05, 700); break;
      case 'fire_firewall': self.tone(300, 0.07, 'sine', 0.07, 420); break;
      case 'fire_edr': self.tone(180, 0.22, 'sawtooth', 0.09, 60); break;
      case 'boom': self.noise(0.32, 0.3, 700); self.tone(90, 0.3, 'sine', 0.2, 40); break;
      case 'crit': self.tone(1400, 0.08, 'square', 0.09, 900); break;
      case 'emp': self.tone(1200, 0.6, 'sawtooth', 0.16, 80); self.noise(0.5, 0.22, 500); break;
      case 'wave': self.tone(520, 0.14, 'triangle', 0.13, 780); self.tone(780, 0.16, 'triangle', 0.13, 1040, 0.13); break;
      case 'die': self.tone(240, 0.14, 'sawtooth', 0.08, 90); break;
      case 'leak': self.tone(300, 0.25, 'sawtooth', 0.13, 120); break;
      case 'gold': self.tone(880, 0.07, 'triangle', 0.1, 1320); break;
      case 'win': [523, 659, 784, 1046].forEach(function (f, i) { self.tone(f, 0.22, 'triangle', 0.13, null, i * 0.14); }); break;
      case 'lose': [400, 300, 220, 150].forEach(function (f, i) { self.tone(f, 0.3, 'sawtooth', 0.11, null, i * 0.18); }); break;
    }
  }
};

var TOWERS = {
  firewall: { name: '防火牆', color: '#5ab0ff', cost: 60, range: 108, damage: 7, rate: 1.5, slowPct: 0.45, slowDur: 1.6, upgrades: [45, 85], radius: 20 },
  waf: { name: 'WAF 雷射', color: '#35f0d0', cost: 90, range: 150, damage: 11, rate: 3.6, crit: 0.35, critMult: 2.5, upgrades: [70, 120], radius: 20 },
  edr: { name: 'EDR 飛彈', color: '#ff8a3d', cost: 140, range: 205, damage: 36, rate: 0.62, aoe: 58, upgrades: [110, 190], radius: 22 },
  siem: { name: 'SIEM 雷達', color: '#b06bff', cost: 110, range: 150, damage: 0, rate: 0, aura: 0.24, upgrades: [85, 145], radius: 20 }
};
var LEVEL_DMG = [1, 1.55, 2.3];
var LEVEL_RATE = [1, 1.14, 1.28];
var LEVEL_RANGE = [0, 12, 22];

var ENEMIES = {
  crawler: { name: '爬蟲小兵', hp: 30, speed: 82, armor: 0, radius: 11, reward: 9, lives: 1, color: '#7ee06a' },
  brute: { name: '勒索重裝兵', hp: 175, speed: 44, armor: 0.30, radius: 16, reward: 24, lives: 3, color: '#c86ad8' },
  virus: { name: '0-Day 隱身者', hp: 64, speed: 64, armor: 0.10, radius: 12, reward: 20, lives: 2, color: '#6ad8e0' },
  boss: { name: 'APT 魔王', hp: 1500, speed: 33, armor: 0.20, radius: 26, reward: 230, lives: 10, color: '#e05a5a' }
};
var WARPS_BONUS = 25;
var EMP_COOLDOWN = 26;
var EMP_DURATION = 3;
var EMP_DAMAGE = 90;
var START_GOLD = 260;
var START_LIVES = 20;
var MAX_WAVE = 10;
var SELL_RATE = 0.7;

/* 地圖 */
function buildPath(pts) {
  var segs = [], total = 0, i;
  for (i = 0; i < pts.length - 1; i++) {
    var dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1];
    var len = Math.hypot(dx, dy);
    segs.push({ x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1], len: len, start: total });
    total += len;
  }
  return { pts: pts, segs: segs, total: total };
}
function pointAt(path, d) {
  d = Math.max(0, Math.min(path.total, d));
  for (var i = 0; i < path.segs.length; i++) {
    var s = path.segs[i];
    if (d <= s.start + s.len) {
      var t = s.len === 0 ? 0 : (d - s.start) / s.len;
      return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
    }
  }
  var last = path.pts[path.pts.length - 1];
  return { x: last[0], y: last[1] };
}
function distToPath(path, x, y) {
  var best = Infinity;
  for (var i = 0; i < path.segs.length; i++) {
    var s = path.segs[i];
    var dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    var len2 = dx * dx + dy * dy || 1;
    var t = ((x - s.x1) * dx + (y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    var px = s.x1 + dx * t, py = s.y1 + dy * t;
    var d = Math.hypot(x - px, y - py);
    if (d < best) best = d;
  }
  return best;
}
var MAPS = {
  1: {
    name: '地圖一', sub: '經典 S 型機房通道',
    paths: [ buildPath([[-40, 96], [812, 96], [812, 292], [148, 292], [148, 516], [1000, 516]]) ],
    roadWidth: 56,
    racks: [
      [40, 150], [92, 150], [40, 208], [92, 208],
      [380, 150], [436, 150], [492, 150], [620, 150],
      [380, 200], [492, 200], [620, 200],
      [420, 552], [480, 552], [60, 540],
      [866, 140], [866, 200], [866, 400], [866, 460]
    ]
  },
  2: {
    name: '地圖二', sub: '雙入口匯流機房',
    paths: [
      buildPath([[-40, 120], [392, 120], [392, 300], [1000, 300]]),
      buildPath([[-40, 480], [392, 480], [392, 300], [1000, 300]])
    ],
    roadWidth: 50,
    racks: [
      [60, 168], [120, 168], [180, 168], [60, 388], [120, 388], [180, 388],
      [470, 80], [530, 80], [590, 80], [680, 80], [470, 170], [590, 170],
      [470, 390], [530, 390], [680, 390], [470, 480], [590, 480], [680, 480]
    ]
  }
};

/* 預烘焙光暈 */
function makeGlowSprite(color, inner) {
  var c = document.createElement('canvas'); c.width = c.height = 96;
  var g = c.getContext('2d');
  var grad = g.createRadialGradient(48, 48, 2, 48, 48, 46);
  grad.addColorStop(0, inner || 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 96, 96);
  return c;
}
var GLOWS = {
  firewall: makeGlowSprite('rgba(90,176,255,0.55)'),
  waf: makeGlowSprite('rgba(53,240,208,0.55)'),
  edr: makeGlowSprite('rgba(255,138,61,0.55)'),
  siem: makeGlowSprite('rgba(176,107,255,0.55)'),
  white: makeGlowSprite('rgba(255,255,255,0.7)', 'rgba(255,255,255,1)'),
  enemy: makeGlowSprite('rgba(255,120,90,0.5)', 'rgba(255,230,200,0.9)')
};

/* 背景烘焙 */
function bakeBackground(map) {
  var c = document.createElement('canvas'); c.width = W; c.height = H;
  var g = c.getContext('2d');
  var floor = g.createLinearGradient(0, 0, 0, H);
  floor.addColorStop(0, '#121a33'); floor.addColorStop(0.5, '#0e1529'); floor.addColorStop(1, '#0a0f22');
  g.fillStyle = floor; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120,150,230,0.055)'; g.lineWidth = 1;
  var x, y;
  for (x = 0; x <= W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (y = 0; y <= H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  var topGlow = g.createRadialGradient(W / 2, -60, 40, W / 2, -60, 520);
  topGlow.addColorStop(0, 'rgba(90,150,255,0.16)'); topGlow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = topGlow; g.fillRect(0, 0, W, H);

  for (var i = 0; i < map.paths.length; i++) {
    var path = map.paths[i];
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = '#05080f'; g.lineWidth = map.roadWidth + 14;
    g.beginPath(); g.moveTo(path.pts[0][0], path.pts[0][1] + 7);
    for (var j = 1; j < path.pts.length; j++) g.lineTo(path.pts[j][0], path.pts[j][1] + 7);
    g.stroke();
    g.strokeStyle = '#1b2547'; g.lineWidth = map.roadWidth + 4;
    g.beginPath(); g.moveTo(path.pts[0][0], path.pts[0][1]);
    for (j = 1; j < path.pts.length; j++) g.lineTo(path.pts[j][0], path.pts[j][1]);
    g.stroke();
    g.strokeStyle = '#26335f'; g.lineWidth = map.roadWidth - 8;
    g.beginPath(); g.moveTo(path.pts[0][0], path.pts[0][1] - 2);
    for (j = 1; j < path.pts.length; j++) g.lineTo(path.pts[j][0], path.pts[j][1] - 2);
    g.stroke();
    g.strokeStyle = 'rgba(255,215,122,0.32)'; g.lineWidth = 3; g.setLineDash([16, 18]);
    g.beginPath(); g.moveTo(path.pts[0][0], path.pts[0][1] - 2);
    for (j = 1; j < path.pts.length; j++) g.lineTo(path.pts[j][0], path.pts[j][1] - 2);
    g.stroke();
    g.setLineDash([]);
  }
  map.paths.forEach(function (p) {
    var p0 = p.pts[0];
    g.fillStyle = 'rgba(120,230,120,0.85)';
    g.fillRect(0, p0[1] - 30, 6, 60);
    g.fillStyle = '#a8f0a0';
    for (var i = 0; i < 7; i++) g.fillRect(8 + (i % 2) * 6, p0[1] - 30 + i * 9, 6, 5);
  });
  var exitPt = map.paths[0].pts[map.paths[0].pts.length - 1];
  g.fillStyle = 'rgba(224,90,90,0.9)';
  g.fillRect(W - 6, exitPt[1] - 34, 6, 68);
  g.fillStyle = '#ff8a8a';
  for (var i2 = 0; i2 < 8; i2++) g.fillRect(W - 16 - (i2 % 2) * 8, exitPt[1] - 34 + i2 * 9, 8, 5);

  map.racks.forEach(function (r) {
    var x = r[0], y = r[1], w = 34, h = 30;
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(x + w / 2, y + h + 5, w / 2 + 5, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#05070f';
    g.fillRect(x - 2, y + 2, w + 4, h + 4);
    var rg = g.createLinearGradient(x, y - 2, x, y + h);
    rg.addColorStop(0, '#2e3d6b'); rg.addColorStop(1, '#1a2444');
    g.fillStyle = rg; g.fillRect(x, y - 2, w, h);
    g.fillStyle = '#101830';
    for (var i = 0; i < 3; i++) g.fillRect(x + 4, y + 3 + i * 8, w - 8, 5);
    g.fillStyle = '#57f2a0'; g.fillRect(x + 5, y + 4, 3, 3);
    g.fillStyle = '#ffd77a'; g.fillRect(x + 12, y + 4, 3, 3);
  });

  g.strokeStyle = 'rgba(90,120,200,0.25)'; g.lineWidth = 3;
  g.strokeRect(2, 2, W - 4, H - 4);
  return c;
}

/* 狀態 */
var selectedMap = 1;
var bgCanvas = bakeBackground(MAPS[1]);
var phase = 'idle'; // idle | wave | won | lost
var wave = 0;
var gold = START_GOLD;
var lives = START_LIVES;
var kills = 0;
var tGame = 0;
var gameSpeed = 1;
var paused = false;
var buildType = null;
var towers = [];
var enemies = [];
var projectiles = [];
var particles = [];
var floaters = [];
var spawnQueue = [];
var spawnTimer = 0;
var spawnIndex = 0;
var selectedTower = null;
var mouse = { x: -999, y: -999 };
var empReadyAt = 0;
var empFreezeUntil = 0;
var empFlash = 0;
var autoStartAt = -1;
var screenShake = 0;

function mapDef() { return MAPS[selectedMap]; }

/* 波次 */
function buildWave(n) {
  var list = [], i;
  var crawlers = 5 + n * 2;
  for (i = 0; i < crawlers; i++) list.push('crawler');
  if (n >= 3) {
    var b = 1 + Math.floor(n / 2);
    for (i = 0; i < b; i++) list.push('brute');
  }
  if (n >= 4) {
    var v = 2 + Math.floor(n / 2);
    for (i = 0; i < v; i++) list.push('virus');
  }
  var bossWave = (n === 5 || n === MAX_WAVE);
  for (i = list.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
  }
  if (bossWave) list.push('boss');
  var interval = Math.max(0.35, 0.85 - n * 0.04);
  return list.map(function (type, i) { return { type: type, delay: i * interval }; });
}

function startWave() {
  if (phase === 'wave') return;
  if (wave >= MAX_WAVE) return;
  wave++;
  phase = 'wave';
  autoStartAt = -1;
  spawnQueue = buildWave(wave);
  spawnTimer = 0;
  spawnIndex = 0;
  selectedTower = null; closePanel();
  showBanner('第 ' + wave + ' 波');
  AudioSys.play('wave');
  updateHUD(); updateBuildButtons();
}

function onWaveCleared() {
  var bonus = 25 + wave * 5;
  gold += bonus;
  showToast('波次完成！獎勵 +' + bonus + ' 🪙');
  AudioSys.play('gold');
  if (wave >= MAX_WAVE) {
    phase = 'won';
    endGame(true);
    return;
  }
  phase = 'idle';
  autoStartAt = tGame + 8;
  updateHUD(); updateBuildButtons();
}

function endGame(win) {
  AudioSys.play(win ? 'win' : 'lose');
  el['end-title'].textContent = win ? '勝利！' : '機房淪陷…';
  el['end-title'].style.color = win ? '#8fe3ff' : '#ff8a8a';
  el['end-sub'].textContent = win
    ? '十波駭客全部驅逐，機房安全。擊殺 ' + kills + ' 隻目標。'
    : '生命耗盡，第 ' + wave + ' 波未能撐過。';
  el['end-overlay'].classList.remove('hidden');
}

/* 建塔 / 升級 / 出售 */
function towerStats(t) {
  var c = TOWERS[t.type];
  var lvl = t.level - 1;
  return {
    damage: c.damage * LEVEL_DMG[lvl],
    rate: c.rate * LEVEL_RATE[lvl],
    range: c.range + LEVEL_RANGE[lvl],
    aoe: (c.aoe || 0) + lvl * 6,
    slowPct: c.slowPct || 0,
    slowDur: c.slowDur || 0,
    crit: c.crit || 0,
    critMult: c.critMult || 0,
    aura: c.aura || 0
  };
}
function sellValue(t) { return Math.floor(t.invested * SELL_RATE); }
function upgradeCost(t) {
  if (t.level >= 3) return 0;
  return TOWERS[t.type].upgrades[t.level - 1];
}
function canPlaceAt(x, y) {
  var margin = 22;
  if (x < margin || y < margin || x > W - margin || y > H - margin) return false;
  var def = mapDef();
  for (var i = 0; i < def.paths.length; i++) {
    if (distToPath(def.paths[i], x, y) < 46) return false;
  }
  for (var j = 0; j < towers.length; j++) {
    if (Math.hypot(towers[j].x - x, towers[j].y - y) < 38) return false;
  }
  return true;
}
function tryPlaceTower(x, y) {
  if (!buildType) return false;
  var c = TOWERS[buildType];
  if (gold < c.cost) { showToast('金幣不足！'); AudioSys.play('click'); return false; }
  if (!canPlaceAt(x, y)) { showToast('此處無法建塔'); AudioSys.play('click'); return false; }
  gold -= c.cost;
  var t = {
    x: x, y: y, type: buildType, level: 1, angle: -Math.PI / 2, cooldown: 0,
    invested: c.cost, aimTime: 0, speedMult: 1
  };
  towers.push(t);
  AudioSys.play('place');
  spawnParticles(x, y - 8, c.color, 14, 2.6, 40);
  updateHUD(); updateBuildButtons();
  return true;
}
function upgradeSelected() {
  var t = selectedTower;
  if (!t) return;
  if (t.level >= 3) { showToast('已達最高等級'); return; }
  var cost = upgradeCost(t);
  if (gold < cost) { showToast('金幣不足！'); AudioSys.play('click'); return; }
  gold -= cost;
  t.invested += cost;
  t.level++;
  AudioSys.play('upgrade');
  spawnParticles(t.x, t.y - 10, TOWERS[t.type].color, 22, 3.2, 46);
  showToast(TOWERS[t.type].name + ' 升到 Lv.' + t.level);
  refreshTowerPanel();
  updateHUD(); updateBuildButtons();
}
function sellSelected() {
  var t = selectedTower;
  if (!t) return;
  var v = sellValue(t);
  gold += v;
  towers = towers.filter(function (x) { return x !== t; });
  AudioSys.play('sell');
  showToast('出售 +' + v + ' 🪙');
  selectedTower = null; closePanel();
  updateHUD(); updateBuildButtons();
}

/* 敵人 */
function spawnEnemy(type, idx) {
  var c = ENEMIES[type];
  var hpMult = 1 + (wave - 1) * 0.22;
  var bossBoost = type === 'boss' ? (wave === MAX_WAVE ? 1.35 : 1) : 1;
  var pathCount = mapDef().paths.length;
  var path = mapDef().paths[idx % pathCount];
  var e = {
    type: type, path: path,
    dist: 0, hp: c.hp * hpMult * bossBoost, maxHp: c.hp * hpMult * bossBoost,
    speed: c.speed * (0.94 + Math.random() * 0.12),
    armor: c.armor, radius: c.radius,
    reward: Math.round(c.reward * (1 + (wave - 1) * 0.06)),
    lives: c.lives, color: c.color,
    flash: 0, slowUntil: -1, slowPct: 0, revealT: 0,
    alive: true, wobble: Math.random() * Math.PI * 2, x: -40, y: path.pts[0][1]
  };
  enemies.push(e);
  return e;
}
function damageEnemy(e, dmg, opts) {
  if (!e.alive) return;
  var real = dmg * (1 - e.armor);
  e.hp -= real;
  e.flash = 0.09;
  addFloater(e.x, e.y - e.radius - 14, Math.round(real), opts && opts.crit ? '#ffd77a' : '#ffffff', opts && opts.crit);
  if (e.hp <= 0) {
    e.alive = false;
    kills++;
    gold += e.reward;
    AudioSys.play('die');
    spawnParticles(e.x, e.y, e.color, e.type === 'boss' ? 34 : 10, 2.6, 46);
    if (e.type === 'boss') {
      shake(6);
      spawnParticles(e.x, e.y, '#ffffff', 24, 3.5, 60);
    }
    updateHUD(); updateBuildButtons();
  }
}

/* 粒子 / 浮字 / 震動 */
function shake(v) { screenShake = Math.max(screenShake, v); }
function spawnParticles(x, y, color, count, size, speed) {
  for (var i = 0; i < count; i++) {
    if (particles.length > 320) return;
    var a = Math.random() * Math.PI * 2;
    var v = (Math.random() * 0.7 + 0.3) * (speed || 60);
    particles.push({ kind: 'dot', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.5 + Math.random() * 0.4, maxLife: 0.9, color: color, size: (size || 2.5) * (0.6 + Math.random() * 0.8) });
  }
}
function addFloater(x, y, text, color, big) {
  if (floaters.length > 48) floaters.shift();
  floaters.push({ x: x, y: y, text: String(text), color: color || '#fff', life: 0.8, maxLife: 0.8, big: !!big });
}
function explode(x, y, radius, dmg) {
  AudioSys.play('boom');
  shake(3);
  spawnParticles(x, y, '#ff8a3d', 16, 3.0, 90);
  spawnParticles(x, y, '#ffd77a', 8, 2.4, 70);
  particles.push({ kind: 'ring', x: x, y: y, life: 0.28, maxLife: 0.28, radius: radius, color: '#ffb27a' });
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i];
    if (!e.alive) continue;
    var d = Math.hypot(e.x - x, e.y - y);
    if (d <= radius + e.radius) damageEnemy(e, dmg, {});
  }
}

/* EMP 大招 */
function castEMP() {
  if (tGame < empReadyAt) { showToast('EMP 冷卻中…'); AudioSys.play('click'); return; }
  empReadyAt = tGame + EMP_COOLDOWN;
  empFreezeUntil = tGame + EMP_DURATION;
  empFlash = 0.5;
  AudioSys.play('emp');
  shake(10);
  for (var i = 0; i < enemies.length; i++) {
    if (enemies[i].alive) damageEnemy(enemies[i], EMP_DAMAGE, {});
  }
  spawnParticles(W / 2, H / 2, '#c9a0ff', 46, 3.4, 140);
  particles.push({ kind: 'ring', x: W / 2, y: H / 2, life: 0.55, maxLife: 0.55, radius: 430, color: '#c9a0ff' });
}

/* 更新 */
function update(dt) {
  tGame += dt;
  if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 22);
  if (empFlash > 0) empFlash = Math.max(0, empFlash - dt * 1.6);

  var frozen = tGame < empFreezeUntil;

  if (phase === 'idle' && wave > 0 && autoStartAt > 0 && tGame >= autoStartAt) {
    startWave();
  }

  // 出怪
  if (phase === 'wave' && spawnQueue.length) {
    spawnTimer += dt;
    while (spawnQueue.length && spawnTimer >= spawnQueue[0].delay) {
      var s = spawnQueue.shift();
      spawnEnemy(s.type, spawnIndex++);
    }
  }

  // 敵人移動
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i];
    if (!e.alive) continue;
    if (frozen) { if (e.flash > 0) e.flash -= dt; continue; }
    var slow = (tGame < e.slowUntil) ? (1 - e.slowPct) : 1;
    e.dist += e.speed * slow * dt;
    var p = pointAt(e.path, e.dist);
    e.x = p.x; e.y = p.y;
    if (e.revealT > 0) e.revealT -= dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.dist >= e.path.total - 4) {
      e.alive = false;
      lives -= e.lives;
      AudioSys.play('leak');
      showToast('⚠️ ' + ENEMIES[e.type].name + ' 衝出防線！');
      updateHUD();
      if (lives <= 0) {
        lives = 0;
        phase = 'lost';
        enemies = [];
        spawnQueue = [];
        endGame(false);
      }
    }
  }

  enemies = enemies.filter(function (e) { return e.alive; });

  if (phase === 'wave' && spawnQueue.length === 0 && enemies.length === 0) {
    onWaveCleared();
  }

  // SIEM aura：強化周圍塔攻速；照出隱身敵人
  var siems = towers.filter(function (t) { return t.type === 'siem'; });
  for (var ti = 0; ti < towers.length; ti++) {
    var t = towers[ti];
    var mult = 1;
    for (var si = 0; si < siems.length; si++) {
      var s0 = siems[si];
      var sr = TOWERS.siem.range + LEVEL_RANGE[s0.level - 1];
      if (Math.hypot(s0.x - t.x, s0.y - t.y) <= sr) {
        mult = Math.max(mult, 1 + TOWERS.siem.aura * s0.level);
      }
    }
    t.speedMult = mult;
  }
  for (var sj = 0; sj < siems.length; sj++) {
    var s1 = siems[sj];
    var sr1 = TOWERS.siem.range + LEVEL_RANGE[s1.level - 1];
    for (var ei = 0; ei < enemies.length; ei++) {
      var en = enemies[ei];
      if (en.type !== 'virus') continue;
      if (Math.hypot(s1.x - en.x, s1.y - en.y) <= sr1) en.revealT = 0.4;
    }
  }

  // 塔攻擊
  for (var tj = 0; tj < towers.length; tj++) {
    var tw = towers[tj];
    tw.cooldown -= dt * tw.speedMult;
    var st = towerStats(tw);
    if (tw.type === 'siem') { tw.aimTime += dt; continue; }
    if (tw.cooldown > 0) continue;
    var best = null, bestDist = -1;
    for (var ei2 = 0; ei2 < enemies.length; ei2++) {
      var en2 = enemies[ei2];
      if (!en2.alive) continue;
      if (en2.type === 'virus' && en2.revealT <= 0) continue;
      var d2 = Math.hypot(tw.x - en2.x, tw.y - en2.y);
      if (d2 <= st.range && en2.dist > bestDist) { best = en2; bestDist = en2.dist; }
    }
    if (!best) { tw.cooldown = 0.12; continue; }
    tw.angle = Math.atan2(best.y - tw.y, best.x - tw.x);
    tw.cooldown = 1 / st.rate;
    if (tw.type === 'waf') {
      var dmg = st.damage;
      var crit = Math.random() < st.crit;
      if (crit) dmg *= st.critMult;
      damageEnemy(best, dmg, { crit: crit });
      projectiles.push({ kind: 'tracer', x: tw.x, y: tw.y - 16, tx: best.x, ty: best.y, life: 0.09, maxLife: 0.09, color: TOWERS.waf.color });
      AudioSys.play(crit ? 'crit' : 'fire_waf');
    } else if (tw.type === 'firewall') {
      projectiles.push({ kind: 'shard', x: tw.x, y: tw.y - 18, tx: best.x, ty: best.y, target: best, speed: 420, dmg: st.damage, slowPct: st.slowPct, slowDur: st.slowDur, life: 2 });
      AudioSys.play('fire_firewall');
    } else if (tw.type === 'edr') {
      projectiles.push({ kind: 'missile', x: tw.x, y: tw.y - 18, tx: best.x, ty: best.y, target: best, speed: 250, dmg: st.damage, aoe: st.aoe, life: 3 });
      AudioSys.play('fire_edr');
    }
  }

  // 子彈
  for (var pi = 0; pi < projectiles.length; pi++) {
    var p2 = projectiles[pi];
    p2.life -= dt;
    if (p2.kind === 'tracer') continue;
    if (p2.target && p2.target.alive) { p2.tx = p2.target.x; p2.ty = p2.target.y; }
    var dx = p2.tx - p2.x, dy = p2.ty - p2.y;
    var dd = Math.hypot(dx, dy);
    var step = p2.speed * dt;
    if (dd <= step || dd < 2) {
      if (p2.kind === 'shard' && p2.target && p2.target.alive) {
        p2.target.slowPct = p2.slowPct;
        p2.target.slowUntil = tGame + p2.slowDur;
        damageEnemy(p2.target, p2.dmg, {});
        spawnParticles(p2.tx, p2.ty, '#7ec4ff', 6, 2.2, 40);
      } else if (p2.kind === 'missile') {
        explode(p2.tx, p2.ty, p2.aoe, p2.dmg);
      }
      p2.life = 0;
    } else {
      p2.x += (dx / dd) * step;
      p2.y += (dy / dd) * step;
    }
  }
  projectiles = projectiles.filter(function (p) { return p.life > 0; });

  // 粒子
  for (var k = 0; k < particles.length; k++) {
    var pt = particles[k];
    pt.life -= dt;
    if (pt.kind === 'dot') {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 220 * dt; pt.vx *= 0.98;
    }
  }
  particles = particles.filter(function (p) { return p.life > 0; });

  // 浮字
  for (var f = 0; f < floaters.length; f++) {
    var fl = floaters[f];
    fl.life -= dt;
    fl.y -= 42 * dt;
  }
  floaters = floaters.filter(function (p) { return p.life > 0; });

  updateHUD();
}

/* 繪製 */
function drawGlow(sprite, x, y, size, alpha) {
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  ctx.globalAlpha = 1;
}
function drawTowerBody(t) {
  var c = TOWERS[t.type];
  var x = t.x, y = t.y;
  // 底座陰影
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(x, y + 16, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
  // 底座
  var bg = ctx.createLinearGradient(x, y + 14, x, y - 6);
  bg.addColorStop(0, '#101830'); bg.addColorStop(1, '#25325c');
  ctx.fillStyle = bg;
  roundRectPath(x - 19, y - 4, 38, 20, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(150,170,230,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  // 頂部 dome
  var dg = ctx.createLinearGradient(x, y - 22, x, y + 2);
  dg.addColorStop(0, '#3a4d83'); dg.addColorStop(1, '#1d2a4f');
  ctx.fillStyle = dg;
  ctx.beginPath(); ctx.ellipse(x, y - 6, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(150,170,230,0.3)'; ctx.lineWidth = 1; ctx.stroke();

  if (t.type === 'firewall') {
    // 藍色護盾板（慢速掃擺）
    var sway = Math.sin(tGame * 1.6 + t.x * 0.01) * 0.22;
    ctx.save(); ctx.translate(x, y - 8); ctx.rotate(sway);
    var fg = ctx.createLinearGradient(0, -20, 0, 4);
    fg.addColorStop(0, '#8fd2ff'); fg.addColorStop(0.5, '#4d9ef0'); fg.addColorStop(1, '#2a5ea8');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-14, 2); ctx.lineTo(-14, -10); ctx.quadraticCurveTo(-14, -20, 0, -20);
    ctx.quadraticCurveTo(14, -20, 14, -10); ctx.lineTo(14, 2); ctx.quadraticCurveTo(0, 10, -14, 2);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#cfeaff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e8f6ff';
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(2.6, -8.4); ctx.lineTo(9.6, -8.2); ctx.lineTo(4.2, -4.2); ctx.lineTo(6.2, 2.6); ctx.lineTo(0, -0.4); ctx.lineTo(-6.2, 2.6); ctx.lineTo(-4.2, -4.2); ctx.lineTo(-9.6, -8.2); ctx.lineTo(-2.6, -8.4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (t.type === 'waf') {
    // 旋轉砲管
    var a = t.angle;
    ctx.save(); ctx.translate(x, y - 12); ctx.rotate(a);
    drawGlow(GLOWS.waf, 0, 0, 56, 0.35);
    var pl = ctx.createLinearGradient(0, -4, 0, 4);
    pl.addColorStop(0, '#bff5e8'); pl.addColorStop(0.5, '#35f0d0'); pl.addColorStop(1, '#189a80');
    ctx.fillStyle = pl;
    roundRectPath(0, -4.5, 30, 9, 4); ctx.fill();
    ctx.fillStyle = '#0c3a30';
    ctx.fillRect(22, -3.4, 7, 6.8);
    ctx.restore();
    ctx.fillStyle = '#1f4a44';
    ctx.beginPath(); ctx.ellipse(x, y - 12, 9, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8ff5e2'; ctx.lineWidth = 1.5; ctx.stroke();
  } else if (t.type === 'edr') {
    // 飛彈發射器（俯仰對準）
    var a2 = t.angle;
    ctx.save(); ctx.translate(x, y - 10); ctx.rotate(a2);
    var mg = ctx.createLinearGradient(0, -7, 0, 7);
    mg.addColorStop(0, '#ffc79a'); mg.addColorStop(0.5, '#ff8a3d'); mg.addColorStop(1, '#a84e18');
    ctx.fillStyle = mg;
    roundRectPath(-4, -8, 26, 16, 5); ctx.fill();
    ctx.strokeStyle = '#ffd9b8'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#4a2410';
    ctx.fillRect(12, -5, 9, 4); ctx.fillRect(12, 1.5, 9, 4);
    ctx.restore();
  } else if (t.type === 'siem') {
    // 雷達旋轉掃描
    ctx.save(); ctx.translate(x, y - 10);
    drawGlow(GLOWS.siem, 0, 0, 60, 0.35);
    ctx.fillStyle = '#2a1f52';
    ctx.beginPath(); ctx.ellipse(0, 0, 13, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9a2ff'; ctx.lineWidth = 1.6; ctx.stroke();
    var sa = (t.aimTime || 0) * 2.4;
    var grad = ctx.createLinearGradient(0, 0, Math.cos(sa) * 26, Math.sin(sa) * 26);
    grad.addColorStop(0, 'rgba(220,190,255,0.95)'); grad.addColorStop(1, 'rgba(176,107,255,0)');
    ctx.strokeStyle = grad; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(sa) * 26, Math.sin(sa) * 26); ctx.stroke();
    ctx.fillStyle = '#e8d4ff';
    ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // 等級徽章
  ctx.fillStyle = 'rgba(5,8,16,0.85)';
  roundRectPath(x - 14, y + 20, 28, 13, 4); ctx.fill();
  ctx.fillStyle = '#ffd77a';
  ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Lv.' + t.level, x, y + 26.5);
}
function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function drawTowerAura(t) {
  var st = towerStats(t);
  ctx.beginPath();
  ctx.arc(t.x, t.y, st.range, 0, Math.PI * 2);
  ctx.fillStyle = t.type === 'siem' ? 'rgba(176,107,255,0.10)' : 'rgba(90,176,255,0.08)';
  ctx.fill();
  ctx.strokeStyle = t.type === 'siem' ? 'rgba(200,160,255,0.45)' : 'rgba(120,190,255,0.4)';
  ctx.lineWidth = 1.5; ctx.setLineDash([8, 8]); ctx.stroke(); ctx.setLineDash([]);
}
function drawEnemy(e) {
  var c = ENEMIES[e.type];
  var ghost = e.type === 'virus' && e.revealT <= 0;
  var a = ghost ? 0.14 : 1;
  ctx.save();
  ctx.globalAlpha = a;
  // 陰影
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(e.x, e.y + e.radius * 0.85, e.radius * 0.95, e.radius * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  // 身體（呼吸波動）
  var bob = Math.sin(tGame * 6 + e.wobble) * 1.6;
  var bodyColor = e.flash > 0 ? '#ffffff' : e.color;
  var bg2 = ctx.createRadialGradient(e.x - e.radius * 0.3, e.y - e.radius * 0.4 + bob, 2, e.x, e.y + bob, e.radius * 1.15);
  bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(0.28, bodyColor); bg2.addColorStop(1, shade(bodyColor, -0.45));
  ctx.fillStyle = bg2;
  ctx.beginPath(); ctx.arc(e.x, e.y + bob, e.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();

  // 面部特徵
  ctx.fillStyle = '#0c1226';
  if (e.type === 'crawler') {
    // 蟲眼
    ctx.beginPath(); ctx.arc(e.x - 4, e.y - 2 + bob, 2.4, 0, Math.PI * 2); ctx.arc(e.x + 4, e.y - 2 + bob, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (e.type === 'brute') {
    // 甲片 + 雙眼
    ctx.strokeStyle = 'rgba(20,10,30,0.65)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(e.x, e.y + bob, e.radius - 3, -0.4, Math.PI + 0.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(e.x - 5, e.y - 3 + bob, 2.8, 0, Math.PI * 2); ctx.arc(e.x + 5, e.y - 3 + bob, 2.8, 0, Math.PI * 2); ctx.fill();
  } else if (e.type === 'virus') {
    // 隱形怪：雙眼 + 尖刺
    ctx.beginPath(); ctx.arc(e.x - 4, e.y - 2 + bob, 2.6, 0, Math.PI * 2); ctx.arc(e.x + 4, e.y - 2 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,30,40,0.7)'; ctx.lineWidth = 2;
    for (var i = 0; i < 6; i++) {
      var an = (i / 6) * Math.PI * 2 + e.wobble;
      ctx.beginPath();
      ctx.moveTo(e.x + Math.cos(an) * e.radius * 0.9, e.y + bob + Math.sin(an) * e.radius * 0.9);
      ctx.lineTo(e.x + Math.cos(an) * (e.radius + 5), e.y + bob + Math.sin(an) * (e.radius + 5));
      ctx.stroke();
    }
  } else if (e.type === 'boss') {
    // 皇冠/王冠狀荊棘
    ctx.fillStyle = '#2a0d12';
    for (var j = 0; j < 5; j++) {
      var ax = e.x - 14 + j * 7;
      ctx.beginPath();
      ctx.moveTo(ax - 4, e.y - e.radius + 6 + bob);
      ctx.lineTo(ax, e.y - e.radius - 6 + bob);
      ctx.lineTo(ax + 4, e.y - e.radius + 6 + bob);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.arc(e.x - 7, e.y - 2 + bob, 3.4, 0, Math.PI * 2); ctx.arc(e.x + 7, e.y - 2 + bob, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff5964'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(e.x - 8, e.y + 8 + bob); ctx.quadraticCurveTo(e.x, e.y + 13 + bob, e.x + 8, e.y + 8 + bob); ctx.stroke();
  }

  // 隱身標記（未照出時）
  if (ghost) {
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = 'rgba(122,220,230,0.8)'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.arc(e.x, e.y + bob, e.radius + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 血條（隱身未照出時不顯示）
  if (!ghost) {
    var bw = Math.max(26, e.radius * 2);
    var bx = e.x - bw / 2, by = e.y - e.radius - 12;
    var ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = '#3a0d12';
    ctx.fillRect(bx, by, bw, 4);
    var hg = ctx.createLinearGradient(bx, by, bx, by + 4);
    if (ratio < 0.25) { hg.addColorStop(0, '#ff8a7a'); hg.addColorStop(1, '#e03a2a'); }
    else if (ratio < 0.5) { hg.addColorStop(0, '#ffd27a'); hg.addColorStop(1, '#e8942a'); }
    else { hg.addColorStop(0, '#a4ff8a'); hg.addColorStop(1, '#39c95a'); }
    ctx.fillStyle = hg;
    ctx.fillRect(bx, by, bw * ratio, 4);
  }
}
function shade(hex, pct) {
  var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  if (pct < 0) { r *= 1 + pct; g *= 1 + pct; b *= 1 + pct; }
  else { r += (255 - r) * pct; g += (255 - g) * pct; b += (255 - b) * pct; }
  return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
}
function drawProjectile(p) {
  if (p.kind === 'tracer') {
    var alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tx, p.ty); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.tx, p.ty); ctx.stroke();
    ctx.restore();
  } else if (p.kind === 'shard') {
    ctx.save();
    drawGlow(GLOWS.firewall, p.x, p.y, 30, 0.85);
    ctx.fillStyle = '#d8efff';
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (p.kind === 'missile') {
    var ang = Math.atan2(p.ty - p.y, p.tx - p.x);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(ang);
    drawGlow(GLOWS.edr, 0, 0, 26, 0.8);
    ctx.fillStyle = '#ffb27a';
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath(); ctx.moveTo(-5, -2.6); ctx.lineTo(-10, 0); ctx.lineTo(-5, 2.6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function drawParticle(p) {
  var alpha = Math.max(0, p.life / p.maxLife);
  if (p.kind === 'ring') {
    var prog = 1 - alpha;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = p.color; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.radius * (0.25 + prog * 0.75), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
function drawFloater(f) {
  var alpha = Math.max(0, f.life / f.maxLife);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = (f.big ? 'bold 19px' : 'bold 13px') + ' sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(f.text, f.x, f.y);
  ctx.fillStyle = f.color;
  ctx.fillText(f.text, f.x, f.y);
  ctx.restore();
}

function render() {
  ctx.save();
  if (screenShake > 0) ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
  ctx.drawImage(bgCanvas, 0, 0);

  if (selectedTower) drawTowerAura(selectedTower);
  if (buildType && mouse.x >= 0) {
    var c = TOWERS[buildType];
    var inRange = canPlaceAt(mouse.x, mouse.y);
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, c.range, 0, Math.PI * 2);
    ctx.fillStyle = inRange ? 'rgba(120,220,255,0.07)' : 'rgba(255,90,90,0.07)';
    ctx.fill();
    ctx.strokeStyle = inRange ? 'rgba(120,220,255,0.4)' : 'rgba(255,90,90,0.4)';
    ctx.lineWidth = 1.5; ctx.setLineDash([8, 8]); ctx.stroke(); ctx.setLineDash([]);
  }

  for (var i = 0; i < towers.length; i++) {
    var t = towers[i];
    if (t.type !== 'siem') continue;
    var st = towerStats(t);
    ctx.save();
    ctx.strokeStyle = 'rgba(200,160,255,0.28)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 7]);
    ctx.beginPath(); ctx.arc(t.x, t.y - 10, st.range * (0.55 + 0.2 * Math.sin(tGame * 1.4 + i)), 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  var sorted = enemies.slice().sort(function (a, b) { return a.y - b.y; });
  for (var j = 0; j < sorted.length; j++) drawEnemy(sorted[j]);

  for (var k = 0; k < towers.length; k++) drawTowerBody(towers[k]);

  for (var m = 0; m < projectiles.length; m++) drawProjectile(projectiles[m]);
  for (var n = 0; n < particles.length; n++) drawParticle(particles[n]);
  for (var f = 0; f < floaters.length; f++) drawFloater(floaters[f]);

  ctx.restore();

  if (empFlash > 0) {
    ctx.save();
    ctx.globalAlpha = empFlash * 0.5;
    ctx.fillStyle = '#c9a0ff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (tGame < empFreezeUntil) {
    ctx.save();
    ctx.globalAlpha = 0.12 + 0.05 * Math.sin(tGame * 9);
    ctx.fillStyle = '#b48aff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (buildType && mouse.x >= 0) {
    var c2 = TOWERS[buildType];
    var ok = canPlaceAt(mouse.x, mouse.y) && gold >= c2.cost;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = ok ? '#8fe3ff' : '#ff8a8a';
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

/* 輸入 */
function canvasPos(evt) {
  var rect = canvas.getBoundingClientRect();
  var scaleX = W / rect.width, scaleY = H / rect.height;
  return { x: (evt.clientX - rect.left) * scaleX, y: (evt.clientY - rect.top) * scaleY };
}
canvas.addEventListener('pointermove', function (evt) {
  var p = canvasPos(evt);
  mouse.x = p.x; mouse.y = p.y;
});
canvas.addEventListener('pointerleave', function () { mouse.x = -999; mouse.y = -999; });

canvas.addEventListener('pointerdown', function (evt) {
  AudioSys.ensure();
  if (evt.button !== 0) return;
  var p = canvasPos(evt);
  mouse.x = p.x; mouse.y = p.y;

  // 建塔模式
  if (buildType) {
    if (tryPlaceTower(p.x, p.y)) {
      // 金不足後自動退出；成功保留模式以快速建
      if (gold < TOWERS[buildType].cost) setBuildMode(null);
    }
    return;
  }

  // 點塔
  var hit = null;
  for (var i = 0; i < towers.length; i++) {
    var t = towers[i];
    if (Math.hypot(t.x - p.x, t.y - p.y) <= 26) { hit = t; break; }
  }
  if (hit) {
    selectedTower = hit;
    AudioSys.play('click');
    refreshTowerPanel();
    return;
  }
  // 點空地：關閉面板
  selectedTower = null; closePanel();
});
canvas.addEventListener('contextmenu', function (evt) {
  evt.preventDefault();
  if (buildType) setBuildMode(null);
  else selectedTower = null, closePanel();
});
document.addEventListener('keydown', function (evt) {
  if (evt.key === 'Escape') {
    if (buildType) setBuildMode(null);
    else { selectedTower = null; closePanel(); }
  } else if (evt.key === ' ') {
    evt.preventDefault();
    togglePause();
  } else if (evt.key.toLowerCase() === 'e') {
    castEMP();
  } else if (evt.key.toLowerCase() === 'b') {
    toggleBuildMenu();
  }
});

/* UI */
var toastTimer = null;
function showToast(msg) {
  el['toast'].textContent = msg;
  el['toast'].classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el['toast'].classList.remove('show'); }, 1600);
}
var bannerTimer = null;
function showBanner(text) {
  el['wave-banner'].textContent = text;
  el['wave-banner'].classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(function () { el['wave-banner'].classList.remove('show'); }, 1400);
}
function updateHUD() {
  el['hud-gold'].textContent = gold;
  el['hud-wave'].textContent = wave + ' / ' + MAX_WAVE;
  el['hud-lives'].textContent = lives;
  el['hud-kills'].textContent = kills;
  el['btn-speed'].textContent = gameSpeed + 'x';
  el['btn-pause'].textContent = paused ? '▶' : '❚❚';
  el['btn-mute'].textContent = AudioSys.muted ? '🔇' : '🔊';
  // EMP 冷卻
  var remain = Math.max(0, empReadyAt - tGame);
  if (remain > 0) {
    el['btn-emp'].classList.add('cooling');
    el['emp-cd'].textContent = Math.ceil(remain) + 's';
  } else {
    el['btn-emp'].classList.remove('cooling');
    el['emp-cd'].textContent = '就緒';
  }
  // 提早出兵按鈕
  var warpAvail = phase === 'idle' && wave > 0;
  el['btn-warp'].classList.toggle('hidden', !warpAvail);
  if (warpAvail) {
    el['warp-gold'].textContent = '+' + WARPS_BONUS + ' 🪙';
  }
  // Start 按鈕狀態
  if (phase === 'idle' && wave === 0) {
    el['btn-start'].textContent = '開始防守';
    el['btn-start'].disabled = false;
  } else if (phase === 'wave') {
    el['btn-start'].textContent = '波次進行中…';
    el['btn-start'].disabled = true;
  } else if (phase === 'idle' && wave > 0 && autoStartAt > 0) {
    var cd = Math.max(0, Math.ceil(autoStartAt - tGame));
    el['btn-start'].textContent = '下一波 ' + cd + 's';
    el['btn-start'].disabled = true;
  }
}
function updateBuildButtons() {
  var keys = ['firewall', 'waf', 'edr', 'siem'];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var c = TOWERS[k];
    el['cost-' + k].textContent = c.cost + ' 🪙';
    el['btn-build-' + k].classList.toggle('selected', buildType === k);
    el['btn-build-' + k].classList.toggle('disabled', gold < c.cost);
    el['btn-build-' + k].disabled = gold < c.cost;
  }
}
function setBuildMode(type) {
  buildType = type;
  selectedTower = null; closePanel();
  updateBuildButtons();
  AudioSys.play('click');
}
function toggleBuildMenu() {
  // 聚焦建塔列的第一個可用塔
  setBuildMode(buildType ? null : 'firewall');
}
function refreshTowerPanel() {
  var t = selectedTower;
  if (!t) return;
  var c = TOWERS[t.type];
  var st = towerStats(t);
  el['tower-name'].textContent = c.name;
  el['tower-level'].textContent = 'Lv.' + t.level;
  el['tower-stats'].innerHTML = statLine('攻速', st.rate.toFixed(2) + '/s')
    + statLine('射程', Math.round(st.range))
    + (st.damage > 0 ? statLine('傷害', Math.round(st.damage)) : '')
    + (st.crit ? statLine('暴擊', Math.round(st.crit * 100) + '%') : '')
    + (st.aoe ? statLine('AOE', Math.round(st.aoe)) : '')
    + (st.slowPct ? statLine('減速', Math.round(st.slowPct * 100) + '%') : '')
    + (st.aura ? statLine('光環攻速', '+' + Math.round(st.aura * t.level * 100) + '%') : '');
  var cost = upgradeCost(t);
  if (t.level >= 3) {
    el['btn-upgrade'].textContent = '滿級';
    el['btn-upgrade'].disabled = true;
    el['upgrade-cost'].textContent = '—';
  } else {
    el['btn-upgrade'].textContent = '升級';
    el['btn-upgrade'].disabled = gold < cost;
    el['upgrade-cost'].textContent = cost + ' 🪙';
  }
  el['sell-value'].textContent = sellValue(t) + ' 🪙';
  el['tower-panel'].classList.remove('hidden');
}
function statLine(k, v) { return '<div class="tower-stat-row"><span>' + k + '</span><strong>' + v + '</strong></div>'; }
function closePanel() { el['tower-panel'].classList.add('hidden'); }

/* 控制按鈕 */
function toggleSpeed() {
  gameSpeed = gameSpeed === 1 ? 2 : 1;
  AudioSys.play('click');
  updateHUD();
}
function togglePause() {
  if (phase === 'won' || phase === 'lost') return;
  paused = !paused;
  AudioSys.play('click');
  updateHUD();
}
function toggleMute() {
  AudioSys.muted = !AudioSys.muted;
  AudioSys.play('click');
  updateHUD();
}
function restartGame() {
  resetGame(selectedMap);
  AudioSys.play('click');
}
function resetGame(mapId) {
  selectedMap = mapId;
  bgCanvas = bakeBackground(MAPS[mapId]);
  phase = 'idle';
  wave = 0;
  gold = START_GOLD;
  lives = START_LIVES;
  kills = 0;
  tGame = 0;
  gameSpeed = 1;
  paused = false;
  buildType = null;
  towers = [];
  enemies = [];
  projectiles = [];
  particles = [];
  floaters = [];
  spawnQueue = [];
  spawnTimer = 0;
  spawnIndex = 0;
  selectedTower = null;
  empReadyAt = 0;
  empFreezeUntil = 0;
  empFlash = 0;
  autoStartAt = -1;
  screenShake = 0;
  closePanel();
  el['end-overlay'].classList.add('hidden');
  el['start-overlay'].classList.add('hidden');
  updateHUD(); updateBuildButtons();
}
function warpsStart() {
  // 提前出兵：現在開波
  if (phase !== 'idle' || wave === 0) return;
  gold += WARPS_BONUS;
  autoStartAt = -1;
  startWave();
  showToast('提前出兵！獎勵 +' + WARPS_BONUS + ' 🪙');
  AudioSys.play('gold');
  updateHUD();
}

/* 事件綁定 */
function bind(id, fn) {
  var node = el[id];
  if (node) node.addEventListener('click', fn);
}
bind('btn-speed', toggleSpeed);
bind('btn-pause', togglePause);
bind('btn-mute', toggleMute);
bind('btn-restart', restartGame);
bind('btn-start', function () {
  AudioSys.ensure();
  if (phase === 'idle' && wave === 0) startWave();
});
bind('btn-warp', warpsStart);
bind('btn-emp', castEMP);
bind('btn-close', function () { selectedTower = null; closePanel(); });
bind('btn-upgrade', upgradeSelected);
bind('btn-sell', sellSelected);
bind('btn-play', function () {
  AudioSys.ensure();
  el['start-overlay'].classList.add('hidden');
  AudioSys.play('click');
  startWave();
});
bind('btn-again', function () {
  AudioSys.play('click');
  restartGame(selectedMap);
});
bind('map-btn-1', function () { selectMap(1); });
bind('map-btn-2', function () { selectMap(2); });

['firewall', 'waf', 'edr', 'siem'].forEach(function (k) {
  bind('btn-build-' + k, function () {
    if (buildType === k) setBuildMode(null);
    else {
      if (gold < TOWERS[k].cost) { showToast('金幣不足！'); return; }
      setBuildMode(k);
    }
  });
});

function selectMap(id) {
  AudioSys.play('click');
  selectedMap = id;
  el['map-btn-1'].classList.toggle('selected', id === 1);
  el['map-btn-2'].classList.toggle('selected', id === 2);
  // 若已開局，只切換顯示，保留進度（背景先更新）
  bgCanvas = bakeBackground(MAPS[id]);
}

/* 主迴圈 */
var lastTs = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  if (!lastTs) lastTs = ts;
  var dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > 0.1) dt = 0.1; // 防跳幀
  if (paused) dt = 0;
  dt *= gameSpeed;
  if (dt > 0 && (phase === 'wave' || phase === 'idle')) update(dt);
  render();
}

/* init */
function init() {
  selectMap(1);
  updateHUD(); updateBuildButtons();
  requestAnimationFrame(loop);
}
init();
})();
