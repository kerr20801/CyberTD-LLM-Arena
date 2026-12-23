'use strict';

// Cyber Defense TD - traditional script, no modules, 1x DPR, no shadowBlur.
// Logical canvas 960x600, never scaled by devicePixelRatio.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const goldDisplay = document.getElementById('goldDisplay');
const livesDisplay = document.getElementById('livesDisplay');
const waveDisplay = document.getElementById('waveDisplay');
const scoreDisplay = document.getElementById('scoreDisplay');
const mapSelect = document.getElementById('mapSelect');
const statusText = document.getElementById('statusText');
const selectedInfo = document.getElementById('selectedInfo');
const upgradeBtn = document.getElementById('upgradeBtn');
const sellBtn = document.getElementById('sellBtn');
const startWaveBtn = document.getElementById('startWaveBtn');
const speedBtn = document.getElementById('speedBtn');
const pauseBtn = document.getElementById('pauseBtn');
const muteBtn = document.getElementById('muteBtn');
const empBtn = document.getElementById('empBtn');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayText = document.getElementById('overlayText');
const overlayBtn = document.getElementById('overlayBtn');

canvas.width = 960;
canvas.height = 600;
ctx.setTransform(1, 0, 0, 1, 0, 0);

const CELL = 60;
const COLS = 16;
const ROWS = 10;

const MAPS = {
  map1: {
    name: '地圖一：經典 S 型機房通道',
    paths: [
      [[-60, 330], [390, 330], [390, 150], [810, 150], [810, 390], [390, 390], [390, 570]]
    ]
  },
  map2: {
    name: '地圖二：雙入口匯流機房',
    paths: [
      [[-60, 150], [270, 150], [270, 330], [570, 330], [570, 510], [570, 630]],
      [[-60, 450], [270, 450], [270, 330], [570, 330], [570, 510], [570, 630]]
    ]
  }
};

const TOWER_TYPES = {
  firewall: {
    name: '防火牆塔', color: '#6ee7ff', cost: 80, range: 135,
    dps: 13, slow: 0.55, desc: '範圍減速敵人 + 持續低傷害'
  },
  waf: {
    name: 'WAF 雷射塔', color: '#00e5ff', cost: 100, range: 185,
    damage: 18, rate: 5.0, critChance: 0.35, critMult: 2.5,
    desc: '高射速單體點射 + 高暴擊'
  },
  edr: {
    name: 'EDR 飛彈塔', color: '#ff7a2a', cost: 150, range: 230,
    damage: 38, rate: 0.8, aoeRadius: 75,
    desc: '遠程範圍爆炸 AOE，專清怪潮'
  },
  siem: {
    name: 'SIEM 雷達塔', color: '#b26bff', cost: 120, range: 155,
    buff: 0.25, desc: '強化周圍防禦塔攻速 + 反隱形'
  }
};

const ENEMY_TYPES = {
  crawler: { name: '爬蟲小兵', hp: 45, speed: 58, reward: 8, radius: 16, damage: 1, armor: 0, color: '#7fd44a' },
  heavy: { name: '勒索病毒重裝兵', hp: 260, speed: 33, reward: 20, radius: 23, damage: 2, armor: 6, color: '#e04a4a' },
  ghost: { name: '0-Day 隱形怪', hp: 90, speed: 50, reward: 15, radius: 17, damage: 1, armor: 0, color: '#8a6bff', invisible: true },
  boss: { name: 'APT 魔王', hp: 1800, speed: 38, reward: 250, radius: 32, damage: 5, armor: 12, color: '#ff4040' }
};

// Pre-baked glow sprites (no shadowBlur anywhere).
const glowCache = {};
function getGlow(color) {
  if (glowCache[color]) return glowCache[color];
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, color);
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalAlpha = 0.9;
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glowCache[color] = c;
  return c;
}
function drawGlow(x, y, r, color, alpha) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(getGlow(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

// Web Audio synth (mute toggle).
let audioCtx = null;
let muted = false;
let lastShootSound = -10;
function ensureAudio() {
  if (muted) return;
  if (!audioCtx) {
    try { audioCtx = new window.AudioContext(); } catch (e) { return; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq, dur, type, vol, slideTo) {
  if (muted || !audioCtx) return;
  try {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) {}
}
function noiseBurst(dur, vol) {
  if (muted || !audioCtx) return;
  try {
    const len = Math.floor(audioCtx.sampleRate * dur);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const g = audioCtx.createGain();
    g.gain.value = vol || 0.12;
    src.connect(g); g.connect(audioCtx.destination);
    src.start();
  } catch (e) {}
}
function sfxShoot() {
  if (gameTime - lastShootSound < 0.06) return;
  lastShootSound = gameTime;
  tone(880, 0.08, 'square', 0.04, 440);
}
function sfxExplosion() { noiseBurst(0.25, 0.14); tone(140, 0.25, 'triangle', 0.06, 60); }
function sfxHit() { tone(300, 0.05, 'square', 0.02, 200); }
function sfxBuild() { tone(220, 0.12, 'square', 0.05, 440); }
function sfxUpgrade() { tone(440, 0.1, 'square', 0.05); setTimeout(function () { tone(660, 0.12, 'square', 0.05); }, 90); }
function sfxSell() { tone(440, 0.12, 'square', 0.05, 220); }
function sfxFreeze() { tone(1200, 0.45, 'sine', 0.07, 300); }
function sfxWave() { tone(523, 0.1, 'square', 0.05); setTimeout(function () { tone(659, 0.12, 'square', 0.05); }, 90); }
function sfxWin() { tone(523, 0.12, 'square', 0.05); setTimeout(function () { tone(659, 0.12, 'square', 0.05); }, 120); setTimeout(function () { tone(784, 0.18, 'square', 0.05); }, 240); }
function sfxLose() { tone(440, 0.15, 'square', 0.05, 330); setTimeout(function () { tone(330, 0.2, 'square', 0.05, 180); }, 150); }

// Game state.
let currentMapId = 'map1';
let pathCells = new Set();
let gold = 350, lives = 20, wave = 0, score = 0;
let towers = [], enemies = [], bullets = [], particles = [], beams = [];
let spawnQueue = [], spawnTimer = 0;
let selectedBuildType = null, selectedTower = null;
let hoverCell = null;
let gameTime = 0, empCooldownUntil = 0;
let speedMul = 1, paused = false, state = 'menu', waveActive = false;

function cellCenter(cx, cy) { return { x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 }; }
function computePathCells(mapId) {
  pathCells = new Set();
  MAPS[mapId].paths.forEach(function (path) {
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, y1] = path[i], [x2, y2] = path[i + 1];
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(dist / 10));
      for (let s = 0; s <= steps; s++) {
        const x = x1 + (x2 - x1) * (s / steps), y = y1 + (y2 - y1) * (s / steps);
        const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
        if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) pathCells.add(cx + ',' + cy);
      }
    }
  });
}
function isBuildable(cx, cy) {
  if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return false;
  if (pathCells.has(cx + ',' + cy)) return false;
  return !towers.some(function (t) { return t.cx === cx && t.cy === cy; });
}
function towerAt(cx, cy) { return towers.find(function (t) { return t.cx === cx && t.cy === cy; }) || null; }

function getStats(type, level) {
  const b = TOWER_TYPES[type];
  const dmgMul = [1, 1.65, 2.4][level - 1];
  const rangeMul = [1, 1.12, 1.25][level - 1];
  const rateMul = [1, 1.25, 1.5][level - 1];
  return {
    range: b.range * rangeMul,
    damage: (b.damage || 0) * dmgMul,
    dps: (b.dps || 0) * dmgMul,
    rate: (b.rate || 0) * rateMul,
    slow: type === 'firewall' ? [0.55, 0.45, 0.35][level - 1] : 1,
    buff: type === 'siem' ? [0.25, 0.35, 0.5][level - 1] : 0,
    aoeRadius: type === 'edr' ? [75, 90, 105][level - 1] : 0,
    critChance: b.critChance || 0, critMult: b.critMult || 1
  };
}
function upgradeCost(type, level) {
  if (level >= 3) return 0;
  return level === 1 ? Math.round(TOWER_TYPES[type].cost * 0.75) : Math.round(TOWER_TYPES[type].cost * 1.25);
}

function resetGame(mapId, startPlaying) {
  currentMapId = mapId;
  computePathCells(mapId);
  gold = 350; lives = 20; wave = 0; score = 0;
  towers = []; enemies = []; bullets = []; particles = []; beams = [];
  spawnQueue = []; spawnTimer = 0; waveActive = false;
  selectedBuildType = null; selectedTower = null;
  gameTime = 0; empCooldownUntil = 0; paused = false; speedMul = 1;
  state = startPlaying ? 'playing' : 'menu';
  if (startPlaying) {
    setStatus('已開始：' + MAPS[mapId].name + ' · 點擊卡片選塔，再點空地建塔，或按「提前出兵」。');
  } else {
    setStatus('等待開始…');
  }
  updateHUD();
}
function setStatus(text) { statusText.textContent = text; }

function buildWave(w) {
  let list = [];
  if (w === 5 || w === 10) list.push('boss');
  const crawlers = 6 + w * 2;
  for (let i = 0; i < crawlers; i++) list.push('crawler');
  if (w >= 2) { const h = Math.floor((w - 1) * 0.8); for (let i = 0; i < h; i++) list.push('heavy'); }
  if (w >= 4) { const g = w - 2; for (let i = 0; i < g; i++) list.push('ghost'); }
  // Shuffle (keep boss somewhere mid).
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
  }
  return list;
}
function spawnEnemy(type) {
  const paths = MAPS[currentMapId].paths;
  const path = paths.length > 1 && Math.random() < 0.5 ? paths[1] : paths[0];
  const base = ENEMY_TYPES[type];
  const hpScale = type === 'boss' ? (1 + 0.12 * (wave - 1)) : (1 + 0.12 * (wave - 1));
  enemies.push({
    type: type, hp: base.hp * hpScale, maxHp: base.hp * hpScale,
    speed: base.speed, reward: base.reward, radius: base.radius,
    damage: base.damage, armor: base.armor, color: base.color,
    invisible: !!base.invisible, revealed: false, slowFactor: 1,
    x: path[0][0], y: path[0][1], path: path, wp: 1, angle: 0,
    hitFlash: 0, frozenUntil: 0, dead: false
  });
}
function startWave() {
  if (state !== 'playing' || waveActive || paused) return;
  ensureAudio();
  gold += 20; // 提前出兵獎勵
  wave++;
  spawnQueue = buildWave(wave);
  spawnTimer = 0.1;
  waveActive = true;
  setStatus('Wave ' + wave + ' 開始（提前出兵 +20 金幣）');
  sfxWave();
  updateHUD();
}
function isTargetable(e) { return !(e.invisible && !e.revealed); }
function getBuffFactor(t) {
  let best = 0;
  towers.forEach(function (s) {
    if (s.type !== 'siem') return;
    const d = Math.hypot(t.x - s.x, t.y - s.y);
    if (d <= getStats('siem', s.level).range) best = Math.max(best, getStats('siem', s.level).buff);
  });
  return 1 + best;
}
function findTarget(t) {
  const range = getStats(t.type, t.level).range;
  let best = null, bestDist = range;
  enemies.forEach(function (e) {
    if (e.dead || !isTargetable(e)) return;
    const d = Math.hypot(e.x - t.x, e.y - t.y);
    if (d <= bestDist) { best = e; bestDist = d; }
  });
  return best;
}
function damageEnemy(e, raw) {
  if (e.dead) return;
  const eff = Math.max(1, raw - e.armor);
  e.hp -= eff;
  e.hitFlash = 0.12;
  sfxHit();
  spawnHitParticles(e.x, e.y, e.color);
  if (e.hp <= 0) {
    e.dead = true;
    gold += e.reward;
    score += e.reward * 2;
    spawnDeathParticles(e.x, e.y, e.color);
  }
}
function spawnHitParticles(x, y, color) {
  for (let i = 0; i < 4; i++) {
    particles.push({ type: 'spark', x: x, y: y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.35, maxLife: 0.35, color: color, size: 3 + Math.random() * 3 });
  }
}
function spawnDeathParticles(x, y, color) {
  for (let i = 0; i < 10; i++) {
    particles.push({ type: 'glow', x: x, y: y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.6, maxLife: 0.6, color: color, size: 10 + Math.random() * 10 });
  }
}
function fireWAF(t, target) {
  const st = getStats(t.type, t.level);
  const isCrit = Math.random() < st.critChance;
  const dmg = st.damage * (isCrit ? st.critMult : 1);
  beams.push({ x1: t.x, y1: t.y - 10, x2: target.x, y2: target.y, life: 0.09, color: isCrit ? '#ffe66e' : '#00e5ff' });
  damageEnemy(target, dmg);
  sfxShoot();
}
function fireEDR(t, target) {
  bullets.push({
    type: 'missile', x: t.x, y: t.y - 10, tx: target.x, ty: target.y,
    speed: 380, damage: getStats(t.type, t.level).damage, aoe: getStats(t.type, t.level).aoeRadius
  });
  sfxShoot();
}
function explodeMissile(b) {
  enemies.forEach(function (e) {
    if (e.dead || !isTargetable(e)) return;
    const d = Math.hypot(e.x - b.tx, e.y - b.ty);
    if (d <= b.aoe) damageEnemy(e, d <= 30 ? b.damage : b.damage * 0.6);
  });
  drawGlow(b.tx, b.ty, b.aoe, '#ff7a2a', 0.9);
  for (let i = 0; i < 18; i++) {
    particles.push({ type: 'glow', x: b.tx, y: b.ty, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.55, maxLife: 0.55, color: '#ff7a2a', size: 12 + Math.random() * 12 });
  }
  particles.push({ type: 'ring', x: b.tx, y: b.ty, vx: 0, vy: 0, life: 0.35, maxLife: 0.35, color: '#ff9a3a', size: 10 });
  sfxExplosion();
}
function useEMP() {
  if (state !== 'playing' || paused || gameTime < empCooldownUntil) return;
  ensureAudio();
  empCooldownUntil = gameTime + 20;
  enemies.forEach(function (e) {
    if (!e.dead) {
      e.frozenUntil = gameTime + 3;
      e.hitFlash = 0.12;
      damageEnemy(e, 60);
    }
  });
  particles.push({ type: 'ring', x: 480, y: 300, vx: 0, vy: 0, life: 0.6, maxLife: 0.6, color: '#6ee7ff', size: 20 });
  particles.push({ type: 'ring', x: 480, y: 300, vx: 0, vy: 0, life: 0.45, maxLife: 0.45, color: '#b26bff', size: 12 });
  for (let i = 0; i < 24; i++) {
    particles.push({ type: 'glow', x: 480 + (Math.random() - 0.5) * 300, y: 300 + (Math.random() - 0.5) * 200, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, color: '#6ee7ff', size: 16 });
  }
  setStatus('EMP 全網冷凍炸彈！全場敵人定身 3 秒並受到傷害');
  sfxFreeze();
  updateHUD();
}
function buildTower(cx, cy) {
  if (!selectedBuildType) return;
  if (gold < TOWER_TYPES[selectedBuildType].cost) {
    setStatus('金幣不足：' + TOWER_TYPES[selectedBuildType].name + ' 需要 ' + TOWER_TYPES[selectedBuildType].cost + ' 金幣，現有 ' + gold + ' 金幣');
    return;
  }
  if (!isBuildable(cx, cy)) {
    setStatus('此格無法建塔：是敵人通道或已有防禦塔，請選其他空地');
    return;
  }
  ensureAudio();
  const c = cellCenter(cx, cy);
  towers.push({
    type: selectedBuildType, cx: cx, cy: cy, x: c.x, y: c.y,
    level: 1, spent: TOWER_TYPES[selectedBuildType].cost,
    cooldown: 0.3, auraTimer: 0, angle: Math.random() * Math.PI * 2, target: null
  });
  gold -= TOWER_TYPES[selectedBuildType].cost;
  selectedBuildType = null;
  selectedTower = towers[towers.length - 1];
  refreshBuildButtons();
  sfxBuild();
  updateHUD();
}
function upgradeSelected() {
  if (!selectedTower || selectedTower.level >= 3) return;
  const cost = upgradeCost(selectedTower.type, selectedTower.level);
  if (gold < cost) return;
  ensureAudio();
  gold -= cost;
  selectedTower.spent += cost;
  selectedTower.level++;
  sfxUpgrade();
  updateHUD();
}
function sellSelected() {
  if (!selectedTower) return;
  ensureAudio();
  gold += Math.floor(selectedTower.spent * 0.6);
  towers = towers.filter(function (t) { return t !== selectedTower; });
  selectedTower = null;
  sfxSell();
  updateHUD();
}

function update(dt) {
  // Spawn
  if (waveActive && spawnQueue.length > 0) {
    if (spawnTimer <= 0) {
      spawnEnemy(spawnQueue.shift());
      spawnTimer = Math.max(0.35, 0.7 - wave * 0.02);
    } else spawnTimer -= dt;
  }
  // SIEM reveal
  enemies.forEach(function (e) {
    e.revealed = false;
    if (!e.invisible) e.revealed = true;
    else {
      towers.forEach(function (t) {
        if (t.type === 'siem' && Math.hypot(e.x - t.x, e.y - t.y) <= getStats('siem', t.level).range) e.revealed = true;
      });
    }
  });
  // Enemies move
  enemies.forEach(function (e) {
    if (e.dead) return;
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    // slow from firewall
    e.slowFactor = 1;
    towers.forEach(function (t) {
      if (t.type === 'firewall' && isTargetable(e) && Math.hypot(e.x - t.x, e.y - t.y) <= getStats('firewall', t.level).range) {
        e.slowFactor = Math.min(e.slowFactor, getStats('firewall', t.level).slow);
      }
    });
    if (gameTime < e.frozenUntil) return;
    if (e.wp >= e.path.length) return;
    const tx = e.path[e.wp][0], ty = e.path[e.wp][1];
    const dx = tx - e.x, dy = ty - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) { e.wp++; return; }
    e.angle = Math.atan2(dy, dx);
    const step = e.speed * e.slowFactor * dt;
    if (step >= d) {
      e.x = tx; e.y = ty; e.wp++;
      if (e.wp >= e.path.length) {
        e.dead = true;
        lives -= e.damage;
        spawnDeathParticles(e.x, e.y, '#ff4040');
        if (lives <= 0 && state === 'playing') {
          lives = 0; state = 'lost';
          setStatus('防禦值歸零，機房被攻陷！');
          sfxLose();
          showOverlay('防禦失敗', '敵人突破了機房出口。重新部署防禦塔再試一次。', '重新開始');
        }
      }
    } else {
      e.x += dx / d * step; e.y += dy / d * step;
    }
  });
  enemies = enemies.filter(function (e) { return !e.dead; });

  // Towers
  towers.forEach(function (t) {
    const st = getStats(t.type, t.level);
    if (t.type === 'firewall') {
      t.auraTimer += dt;
      if (t.auraTimer >= 0.25) {
        t.auraTimer = 0;
        enemies.forEach(function (e) {
          if (!e.dead && isTargetable(e) && Math.hypot(e.x - t.x, e.y - t.y) <= st.range) damageEnemy(e, st.dps * 0.25);
        });
        particles.push({ type: 'ring', x: t.x, y: t.y - 10, vx: 0, vy: 0, life: 0.3, maxLife: 0.3, color: '#6ee7ff', size: 10 });
      }
      return;
    }
    if (t.type === 'siem') { t.angle += dt * 1.4; return; }
    t.cooldown -= dt;
    if (t.cooldown <= 0) {
      const target = findTarget(t);
      if (target) {
        t.target = target;
        t.angle = Math.atan2(target.y - (t.y - 10), target.x - t.x);
        if (t.type === 'waf') fireWAF(t, target); else fireEDR(t, target);
        t.cooldown = 1 / (st.rate * getBuffFactor(t));
      } else {
        t.target = null;
        t.angle += dt * 0.6;
        t.cooldown = 0.08;
      }
    }
  });

  // Bullets
  bullets.forEach(function (b) {
    const dx = b.tx - b.x, dy = b.ty - b.y;
    const d = Math.hypot(dx, dy);
    const step = b.speed * dt;
    if (step >= d || d < 12) {
      b.dead = true;
      explodeMissile(b);
    } else {
      b.x += dx / d * step; b.y += dy / d * step;
    }
  });
  bullets = bullets.filter(function (b) { return !b.dead; });

  // Beams & particles
  beams.forEach(function (b) { b.life -= dt; });
  beams = beams.filter(function (b) { return b.life > 0; });
  particles.forEach(function (p) {
    p.life -= dt;
    if (p.type !== 'ring') { p.x += p.vx * dt; p.y += p.vy * dt; }
  });
  particles = particles.filter(function (p) { return p.life > 0; });
  if (particles.length > 350) particles.splice(0, particles.length - 350);

  // Wave clear
  if (waveActive && spawnQueue.length === 0 && enemies.length === 0) {
    waveActive = false;
    if (wave === 10) {
      state = 'won';
      setStatus('全部 10 波擊退，機房守住了！');
      sfxWin();
      showOverlay('防禦成功！', '10 波全部擊退，機房安全。換一張地圖或重新挑戰吧。', '重新開始');
    } else {
      const bonus = 40 + wave * 10;
      gold += bonus;
      setStatus('Wave ' + wave + ' 已擊退，獎勵 +' + bonus + ' 金幣。按「提前出兵」開始下一波。');
      updateHUD();
    }
  }
  updateHUD();
}

function draw() {
  ctx.clearRect(0, 0, 960, 600);
  // Floor
  ctx.fillStyle = '#18242e'; ctx.fillRect(0, 0, 960, 600);
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      ctx.fillStyle = (cx + cy) % 2 ? '#1c2a38' : '#1a2734';
      ctx.fillRect(cx * CELL, cy * CELL, CELL, CELL);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.strokeRect(cx * CELL + 0.5, cy * CELL + 0.5, CELL - 1, CELL - 1);
    }
  }
  // Server racks on non-path cells (background decoration, behind towers)
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (pathCells.has(cx + ',' + cy) || towerAt(cx, cy)) continue;
      if ((cx * 7 + cy * 11) % 3 !== 0) continue;
      const c = cellCenter(cx, cy);
      ctx.fillStyle = '#22364a'; ctx.fillRect(c.x - 16, c.y - 14, 32, 28);
      ctx.strokeStyle = '#3a556e'; ctx.strokeRect(c.x - 16, c.y - 14, 32, 28);
      ctx.fillStyle = '#365a76';
      ctx.fillRect(c.x - 12, c.y - 9, 24, 3); ctx.fillRect(c.x - 12, c.y - 2, 24, 3); ctx.fillRect(c.x - 12, c.y + 5, 24, 3);
    }
  }
  // Paths (conduit)
  MAPS[currentMapId].paths.forEach(function (path) {
    ctx.beginPath();
    path.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
    ctx.strokeStyle = '#2f4a6b'; ctx.lineWidth = 44; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath();
    path.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
    ctx.strokeStyle = '#3d5a7a'; ctx.lineWidth = 36; ctx.stroke();
    ctx.beginPath();
    path.forEach(function (p, i) { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
    ctx.setLineDash([8, 12]); ctx.strokeStyle = '#7fa8c9'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  });

  // Range preview
  if (selectedBuildType && hoverCell) {
    const c = cellCenter(hoverCell.cx, hoverCell.cy);
    if (isBuildable(hoverCell.cx, hoverCell.cy)) {
      ctx.globalAlpha = 0.5;
      ctx.beginPath(); ctx.arc(c.x, c.y, getStats(selectedBuildType, 1).range, 0, Math.PI * 2);
      ctx.fillStyle = TOWER_TYPES[selectedBuildType].color; ctx.fill();
      ctx.globalAlpha = 1;
      drawGhostTower(selectedBuildType, c.x, c.y);
    }
  }
  if (selectedTower) {
    ctx.beginPath(); ctx.arc(selectedTower.x, selectedTower.y, getStats(selectedTower.type, selectedTower.level).range, 0, Math.PI * 2);
    ctx.setLineDash([6, 6]); ctx.strokeStyle = TOWER_TYPES[selectedTower.type].color; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  }

  towers.forEach(drawTower);
  bullets.forEach(drawBullet);
  beams.forEach(drawBeam);
  enemies.forEach(drawEnemy);
  particles.forEach(drawParticle);
  if (state === 'playing' && waveActive) {
    ctx.fillStyle = '#e6f2ff';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('Wave ' + wave + ' / 10 · 剩餘敵人 ' + enemies.length, 16, 24);
  }
}

function drawGhostTower(type, x, y) {
  ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.ellipse(x, y + 12, 28, 12, 0, 0, Math.PI * 2); ctx.fillStyle = '#2a3a4a'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y - 4, 28, 13, 0, 0, Math.PI * 2); ctx.fillStyle = TOWER_TYPES[type].color; ctx.fill();
  ctx.globalAlpha = 1;
}
function drawBarrel(x, y, angle, len, w, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = color; ctx.fillRect(0, -w / 2, len, w);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(0, -w / 2, len * 0.4, 2);
  drawGlow(len, 0, 14, color, 0.7);
  ctx.restore();
}
function drawTower(t) {
  const st = getStats(t.type, t.level);
  // Foot shadow
  ctx.beginPath(); ctx.ellipse(t.x, t.y + 18, 32, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  // Platform side + top (2.5D thickness)
  ctx.beginPath(); ctx.ellipse(t.x, t.y + 10, 28, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#263a4e'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(t.x, t.y - 6, 28, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#4a5e76'; ctx.fill();
  ctx.strokeStyle = TOWER_TYPES[t.type].color; ctx.lineWidth = 2; ctx.stroke();
  const color = TOWER_TYPES[t.type].color;
  if (t.type === 'firewall') {
    drawGlow(t.x, t.y - 20, 34, '#6ee7ff', 0.55);
    // crystal
    ctx.beginPath();
    ctx.moveTo(t.x, t.y - 34); ctx.lineTo(t.x + 12, t.y - 18); ctx.lineTo(t.x, t.y - 4); ctx.lineTo(t.x - 12, t.y - 18); ctx.closePath();
    ctx.fillStyle = '#8deaff'; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(t.x - 3, t.y - 26, 3, 10);
  } else if (t.type === 'waf') {
    ctx.beginPath(); ctx.arc(t.x, t.y - 14, 17, 0, Math.PI * 2); ctx.fillStyle = '#0e3a4a'; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(t.x, t.y - 14, 8, 0, Math.PI * 2); ctx.fillStyle = '#00e5ff'; ctx.fill();
    drawBarrel(t.x, t.y - 14, t.angle, 36, 7, '#0e3a4a');
  } else if (t.type === 'edr') {
    ctx.fillStyle = '#8a3a1a'; ctx.fillRect(t.x - 18, t.y - 30, 9, 26); ctx.fillRect(t.x - 5, t.y - 30, 9, 26); ctx.fillRect(t.x + 8, t.y - 30, 9, 26);
    ctx.fillStyle = '#ff7a2a';
    ctx.fillRect(t.x - 18, t.y - 30, 9, 4); ctx.fillRect(t.x - 5, t.y - 30, 9, 4); ctx.fillRect(t.x + 8, t.y - 30, 9, 4);
    drawBarrel(t.x, t.y - 14, t.angle, 38, 8, '#ff7a2a');
  } else if (t.type === 'siem') {
    ctx.fillStyle = '#2a244a'; ctx.fillRect(t.x - 4, t.y - 28, 8, 26);
    ctx.save(); ctx.translate(t.x, t.y - 28); ctx.rotate(t.angle);
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 8, 0, 0, Math.PI * 2); ctx.fillStyle = '#b26bff'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, 0); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    drawGlow(t.x, t.y - 28, 28, '#b26bff', 0.45);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(t.x, t.y - 28, 4, 0, Math.PI * 2); ctx.fill();
  }
  if (t.level > 1) {
    ctx.fillStyle = '#ffd66e'; ctx.font = 'bold 12px monospace';
    ctx.fillText('Lv' + t.level, t.x - 14, t.y + 34);
  }
}
function drawBullet(b) {
  const ang = Math.atan2(b.ty - b.y, b.tx - b.x);
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-10, -6); ctx.lineTo(-10, 6); ctx.closePath();
  ctx.fillStyle = '#ff7a2a'; ctx.fill();
  ctx.restore();
  drawGlow(b.x, b.y, 14, '#ff7a2a', 0.6);
}
function drawBeam(b) {
  ctx.strokeStyle = b.color; ctx.globalAlpha = 0.35; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  ctx.globalAlpha = 0.95; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
  ctx.globalAlpha = 1;
  drawGlow(b.x2, b.y2, 16, b.color, 0.7);
}
function drawEnemy(e) {
  // Foot shadow
  ctx.beginPath(); ctx.ellipse(e.x, e.y + e.radius * 0.7, e.radius * 0.9, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  const ghostAlpha = (e.invisible && !e.revealed) ? 0.35 : 1;
  ctx.globalAlpha = ghostAlpha;
  if (e.invisible && !e.revealed) ctx.setLineDash([4, 4]);
  ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.angle);
  if (e.type === 'crawler') {
    ctx.beginPath(); ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2); ctx.fillStyle = e.color; ctx.fill();
    ctx.strokeStyle = '#2a4a22'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#c9d9a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, 8); ctx.lineTo(-16, 16); ctx.moveTo(10, 8); ctx.lineTo(16, 16); ctx.moveTo(-6, -10); ctx.lineTo(-10, -16); ctx.moveTo(6, -10); ctx.lineTo(10, -16); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(6, -4, 3, 0, Math.PI * 2); ctx.arc(-6, -4, 3, 0, Math.PI * 2); ctx.fill();
  } else if (e.type === 'heavy') {
    ctx.fillStyle = '#3a2424'; ctx.fillRect(-22, -14, 44, 28);
    ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 2; ctx.strokeRect(-22, -14, 44, 28);
    ctx.fillStyle = '#e04a4a'; ctx.fillRect(-18, -11, 36, 6); ctx.fillRect(-18, 5, 36, 6);
    ctx.beginPath(); ctx.arc(-16, 0, 7, 0, Math.PI * 2); ctx.arc(16, 0, 7, 0, Math.PI * 2); ctx.fillStyle = '#ff4040'; ctx.fill();
    drawGlow(0, 0, 14, '#ff4040', 0.35);
  } else if (e.type === 'ghost') {
    ctx.beginPath();
    ctx.moveTo(-14, -12); ctx.lineTo(14, -12); ctx.lineTo(14, 8);
    ctx.quadraticCurveTo(10, 14, 6, 8); ctx.quadraticCurveTo(2, 14, -2, 8); ctx.quadraticCurveTo(-6, 14, -10, 8); ctx.lineTo(-14, -12);
    ctx.closePath(); ctx.fillStyle = e.color; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-5, -5, 3, 0, Math.PI * 2); ctx.arc(5, -5, 3, 0, Math.PI * 2); ctx.fill();
  } else if (e.type === 'boss') {
    ctx.beginPath();
    ctx.moveTo(-30, -22); ctx.lineTo(30, -22); ctx.lineTo(30, 18); ctx.lineTo(0, 32); ctx.lineTo(-30, 18); ctx.closePath();
    ctx.fillStyle = '#4a1a24'; ctx.fill(); ctx.strokeStyle = '#ff4040'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ff4040'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffdddd'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-22, -22); ctx.lineTo(-30, -32); ctx.moveTo(22, -22); ctx.lineTo(30, -32); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-6, -6, 4, 0, Math.PI * 2); ctx.arc(6, -6, 4, 0, Math.PI * 2); ctx.fill();
    drawGlow(0, 0, 30, '#ff4040', 0.55);
  }
  ctx.restore();
  ctx.setLineDash([]);
  if (e.hitFlash > 0) {
    ctx.globalAlpha = (e.hitFlash / 0.12) * 0.7;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (gameTime < e.frozenUntil) {
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.ellipse(e.x, e.y, e.radius + 6, e.radius * 0.8, 0, 0, Math.PI * 2); ctx.fillStyle = '#6ee7ff'; ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Health bar
  const w = 46, x = e.x - w / 2, y = e.y - e.radius - 14;
  ctx.fillStyle = '#000000'; ctx.fillRect(x, y, w, 6);
  ctx.fillStyle = e.hp > e.maxHp * 0.5 ? '#7fd44a' : (e.hp > e.maxHp * 0.25 ? '#ffd66e' : '#ff4040');
  ctx.fillRect(x, y, w * Math.max(0, e.hp / e.maxHp), 6);
  ctx.globalAlpha = 1;
}
function drawParticle(p) {
  const a = Math.max(0, p.life / p.maxLife);
  if (p.type === 'ring') {
    ctx.globalAlpha = a * 0.8;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size + (1 - a) * 120, 0, Math.PI * 2);
    ctx.strokeStyle = p.color; ctx.lineWidth = 3; ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (p.type === 'glow') {
    drawGlow(p.x, p.y, p.size * a + 4, p.color, a * 0.8);
  } else {
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 1, 0, Math.PI * 2);
    ctx.fillStyle = p.color; ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function showOverlay(title, text, btnText) {
  overlayTitle.textContent = title;
  overlayText.textContent = text;
  overlayBtn.textContent = btnText;
  overlay.style.display = 'flex';
}
function hideOverlay() { overlay.style.display = 'none'; }

function updateHUD() {
  goldDisplay.textContent = gold;
  livesDisplay.textContent = lives;
  waveDisplay.textContent = wave + ' / 10';
  scoreDisplay.textContent = score;
  // Info panel
  if (selectedTower) {
    const st = getStats(selectedTower.type, selectedTower.level);
    const upCost = upgradeCost(selectedTower.type, selectedTower.level);
    selectedInfo.textContent =
      TOWER_TYPES[selectedTower.type].name + ' Lv' + selectedTower.level +
      ' · 範圍 ' + Math.round(st.range) + ' · ' +
      (selectedTower.type === 'firewall' ? '持續傷害 ' + Math.round(st.dps * 10) / 10 + '/秒，減速 ' + Math.round((1 - st.slow) * 100) + '%' :
       selectedTower.type === 'waf' ? '傷害 ' + Math.round(st.damage) + '，射速 ' + st.rate.toFixed(1) + '/秒，暴擊 ' + Math.round(st.critChance * 100) + '%' :
       selectedTower.type === 'edr' ? '傷害 ' + Math.round(st.damage) + '，AOE 半徑 ' + Math.round(st.aoeRadius) + '，射速 ' + st.rate.toFixed(1) + '/秒' :
       '攻速加成 +' + Math.round(st.buff * 100) + '%（周圍 ' + Math.round(st.range) + ' 內），照出隱形怪') +
      (upCost ? ' · 升級 ' + upCost + ' 金幣' : ' · 已達 Lv3');
  } else if (selectedBuildType) {
    const st = getStats(selectedBuildType, 1);
    selectedInfo.textContent = TOWER_TYPES[selectedBuildType].name + ' · ' + TOWER_TYPES[selectedBuildType].desc + ' · 範圍 ' + Math.round(st.range) + ' · ' + TOWER_TYPES[selectedBuildType].cost + ' 金幣 · 點擊空地建塔';
  } else {
    selectedInfo.textContent = '尚未選擇防禦塔。先選上方卡片，再點擊地圖空地建塔。';
  }
  upgradeBtn.disabled = !(selectedTower && selectedTower.level < 3 && gold >= upgradeCost(selectedTower.type, selectedTower.level));
  upgradeBtn.textContent = selectedTower && selectedTower.level < 3 ? '升級（' + upgradeCost(selectedTower.type, selectedTower.level) + ' 金幣）' : '升級';
  sellBtn.disabled = !selectedTower;
  sellBtn.textContent = selectedTower ? '出售（+' + Math.floor(selectedTower.spent * 0.6) + ' 金幣）' : '出售';
  startWaveBtn.disabled = state !== 'playing' || waveActive || paused;
  startWaveBtn.textContent = waveActive ? '出兵中… Wave ' + wave : '提前出兵 · Wave ' + (wave + 1) + '（+20 金幣）';
  speedBtn.textContent = '速度：' + speedMul + 'x';
  pauseBtn.textContent = paused ? '繼續' : '暫停';
  muteBtn.textContent = muted ? '音效：關（靜音）' : '音效：開';
  empBtn.disabled = state !== 'playing' || paused || gameTime < empCooldownUntil;
  empBtn.textContent = gameTime < empCooldownUntil ? 'EMP 冷凍炸彈（' + Math.ceil(empCooldownUntil - gameTime) + ' 秒）' : 'EMP 全網冷凍炸彈（冷卻 20 秒）';
}
function refreshBuildButtons() {
  document.querySelectorAll('.tower-card').forEach(function (b) {
    b.classList.toggle('active', b.dataset.type === selectedBuildType);
  });
}

function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) * (canvas.width / rect.width),
    y: (ev.clientY - rect.top) * (canvas.height / rect.height)
  };
}
canvas.addEventListener('mousemove', function (ev) {
  const p = canvasPos(ev);
  hoverCell = { cx: Math.floor(p.x / CELL), cy: Math.floor(p.y / CELL) };
});
canvas.addEventListener('mouseleave', function () { hoverCell = null; });
canvas.addEventListener('click', function (ev) {
  if (state !== 'playing' || paused) return;
  ensureAudio();
  const p = canvasPos(ev);
  const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
  const existing = towerAt(cx, cy);
  if (existing) {
    selectedTower = existing; selectedBuildType = null;
    refreshBuildButtons();
  } else if (selectedBuildType) {
    buildTower(cx, cy);
  } else {
    selectedTower = null;
  }
  updateHUD();
});

['firewall', 'waf', 'edr', 'siem'].forEach(function (type) {
  document.getElementById('btn-' + type).addEventListener('click', function () {
    ensureAudio();
    // 未開局時直接開局並選塔，避免 overlay 蓋住 canvas 導致點地圖無反應
    if (state !== 'playing') { hideOverlay(); resetGame(mapSelect.value, true); }
    selectedBuildType = type; selectedTower = null;
    refreshBuildButtons();
    updateHUD();
  });
});
upgradeBtn.addEventListener('click', upgradeSelected);
sellBtn.addEventListener('click', sellSelected);
startWaveBtn.addEventListener('click', startWave);
speedBtn.addEventListener('click', function () {
  if (state !== 'playing') return;
  speedMul = speedMul === 1 ? 2 : 1;
  updateHUD();
});
pauseBtn.addEventListener('click', function () {
  if (state !== 'playing') return;
  paused = !paused;
  updateHUD();
});
muteBtn.addEventListener('click', function () {
  muted = !muted;
  if (!muted) ensureAudio();
  updateHUD();
});
empBtn.addEventListener('click', useEMP);
mapSelect.addEventListener('change', function () {
  resetGame(mapSelect.value, false);
  showOverlay('Cyber Defense TD', '已切換到「' + MAPS[mapSelect.value].name + '」。按開始遊戲重新部署。', '開始遊戲');
});
overlayBtn.addEventListener('click', function () {
  ensureAudio();
  hideOverlay();
  resetGame(mapSelect.value, true);
});

// Main loop (1x DPR, no shadowBlur).
let lastTs = 0;
function loop(ts) {
  const dtRaw = Math.min(0.033, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  if (state === 'playing' && !paused) update(dtRaw * speedMul);
  draw();
  requestAnimationFrame(loop);
}
resetGame('map1', false);
showOverlay('Cyber Defense TD', '選擇地圖後開始遊戲：點擊防禦塔卡片，再點空地建塔；點擊已建塔可升級或出售。守住機房，別讓病毒走到出口！', '開始遊戲');
requestAnimationFrame(loop);
