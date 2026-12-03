/* ============================================================
   Cyber Defense TD - 2.5D 俯視角資安機房塔防
   Vanilla JS + Canvas + Web Audio（無外掛依賴）
   ============================================================ */
(function () {
  'use strict';

  const W = 960;
  const H = 600;
  const LIVES_START = 20;
  const EMP_COOLDOWN = 25;   // 秒
  const EMP_FREEZE_SEC = 3;

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');
  const elCoins = $('statCoins');
  const elLives = $('statLives');
  const elWave = $('statWave');
  const elKills = $('statKills');
  const elInfoText = $('infoText');
  const elBtnUpgrade = $('btnUpgrade');
  const elBtnSell = $('btnSell');
  const elBtnStartWave = $('btnStartWave');
  const elBtnEarly = $('btnEarly');
  const elBtnPause = $('btnPause');
  const elBtnSpeed = $('btnSpeed');
  const elBtnMute = $('btnMute');
  const elBtnEmp = $('btnEmp');
  const elEmpCd = $('empCooldown');
  const elOverlay = $('overlay');
  const elOverlayTitle = $('overlayTitle');
  const elOverlayText = $('overlayText');
  const elMapSelect = $('mapSelect');
  const elBtnRestart = $('btnRestart');
  const elToast = $('toast');
  const cardEls = Array.from(document.querySelectorAll('.card'));

  // 依 DOM id 對照表（交付驗證用）：
  // gameCanvas, statCoins, statLives, statWave, statKills,
  // btnPause, btnSpeed, btnMute, btnEmp, empCooldown, btnRestart,
  // btnMap1, btnMap2, btnStartWave, btnEarly, btnUpgrade, btnSell,
  // toast, overlay, overlayTitle, overlayText, infoText, cost-firewall/waf/edr/siem

  // ---------- 音效（Web Audio 簡易合成） ----------
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    return audioCtx;
  }

  function beep(freq, duration, type, volume, slideTo) {
    if (muted) return;
    const ac = ensureAudio();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(volume || 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const sfx = {
    shoot: () => beep(620, 0.08, 'square', 0.03, 240),
    missile: () => beep(320, 0.1, 'sawtooth', 0.035, 720),
    place: () => beep(430, 0.12, 'triangle', 0.07, 520),
    upgrade: () => beep(520, 0.16, 'triangle', 0.08, 880),
    sell: () => beep(300, 0.12, 'sine', 0.06, 190),
    hit: () => beep(240, 0.05, 'square', 0.02, 150),
    leak: () => beep(180, 0.22, 'sawtooth', 0.06, 90),
    wave: () => beep(460, 0.18, 'triangle', 0.07, 690),
    emp: () => { beep(90, 0.4, 'sawtooth', 0.12, 40); beep(880, 0.3, 'square', 0.05, 220); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'triangle', 0.07), i * 130)); },
    lose: () => { [330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'sawtooth', 0.07), i * 180)); },
  };

  // ---------- 全域狀態 ----------
  const state = {
    mapId: 0,
    phase: 'menu',   // menu | playing | won | lost
    coins: 0,
    lives: LIVES_START,
    kills: 0,
    wave: 0,         // 已啟動/已完成的波次
    speed: 1,
    paused: false,
    enemies: [],
    towers: [],
    projectiles: [],
    particles: [],
    texts: [],
    selectedType: 'firewall',
    selectedTower: null,
    hoverPos: null,
    spawnQueue: [],
    spawnClock: 0,      // 本波已經流逝的時間（不含暫停）
    waveActive: false,
    waveSpawned: false,  // 本波所有敵人已出現
    earlyArmed: false,
    earlyUsed: false,
    lastFrame: 0,
    nextTowerId: 1,
    empReadyAt: 0,
    totalDamageDealt: 0,
  };

  const TOWERS = {
    firewall: {
      name: '防火牆塔', cost: 50, range: 95, rate: 0.9, dmg: 7, color: '#8ab6ff', glow: '#c2d9ff',
      role: '冰藍範圍減速 + 低傷害',
    },
    waf: {
      name: 'WAF 雷射塔', cost: 75, range: 105, rate: 1.55, dmg: 11, color: '#22e6d5', glow: '#a5fff2',
      role: '青色高射速點射 + 高暴擊',
    },
    edr: {
      name: 'EDR 飛彈塔', cost: 110, range: 150, rate: 0.55, dmg: 34, color: '#ff7043', glow: '#ffc09f',
      role: '橘紅遠程 AOE 爆炸',
    },
    siem: {
      name: 'SIEM 雷達塔', cost: 90, range: 120, rate: 0.75, dmg: 6, color: '#c792ea', glow: '#ecd0ff',
      role: '紫色攻速強化 + 反隱形',
    },
  };

  const MAX_LEVEL = 3;

  // ---------- 地圖與路徑 ----------
  const MAPS = {
    1: {
      name: '經典 S 型機房通道',
      routes: [
        [[0, 150], [760, 150], [760, 300], [200, 300], [200, 460], [960, 460]],
      ],
      startGold: 420,
    },
    2: {
      name: '雙入口匯流機房',
      routes: [
        [[0, 150], [440, 300], [960, 300]],
        [[0, 450], [440, 300], [960, 300]],
      ],
      startGold: 480,
    },
  };

  let cachedRoutes = [];   // [{points, lengths, total}]

  function analyzeRoutes(routes) {
    return routes.map((pts) => {
      const lengths = [0];
      let total = 0;
      for (let i = 0; i < pts.length - 1; i += 1) {
        total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        lengths.push(total);
      }
      return { points: pts, lengths, total };
    });
  }

  function pointAt(route, dist) {
    const d = Math.max(0, Math.min(dist, route.total));
    let i = 1;
    while (i < route.lengths.length - 1 && route.lengths[i] < d) i += 1;
    const segStart = route.lengths[i - 1];
    const segEnd = route.lengths[i];
    const segLen = segEnd - segStart || 1;
    const ratio = (d - segStart) / segLen;
    const p0 = route.points[i - 1];
    const p1 = route.points[i];
    return {
      x: p0[0] + (p1[0] - p0[0]) * ratio,
      y: p0[1] + (p1[1] - p0[1]) * ratio,
    };
  }

  function distToRoutes(x, y) {
    let min = Infinity;
    for (const route of cachedRoutes) {
      for (let i = 0; i < route.points.length - 1; i += 1) {
        const a = route.points[i];
        const b = route.points[i + 1];
        const vx = b[0] - a[0];
        const vy = b[1] - a[1];
        const lenSq = vx * vx + vy * vy || 1;
        let t = ((x - a[0]) * vx + (y - a[1]) * vy) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const px = a[0] + t * vx;
        const py = a[1] + t * vy;
        min = Math.min(min, Math.hypot(x - px, y - py));
      }
    }
    return min;
  }

  // ---------- 對話框 / 狀態 ----------
  function showToast(msg, ms) {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => elToast.classList.remove('show'), ms || 1600);
  }

  function updateStats() {
    elCoins.textContent = Math.floor(state.coins);
    elLives.textContent = Math.max(0, state.lives);
    elWave.textContent = `${Math.min(state.wave, 10)}/10`;
    elKills.textContent = state.kills;
    // 塔卡牌灰顯當金幣不足
    cardEls.forEach((card) => {
      const type = card.dataset.type;
      const cost = TOWERS[type].cost;
      card.style.opacity = state.coins >= cost ? '1' : '0.5';
    });
  }

  function refreshShop() {
    Object.keys(TOWERS).forEach((type) => {
      const cost = TOWERS[type].cost;
      const costEl = $(`cost-${type}`);
      if (costEl) costEl.textContent = `${cost} 金幣`;
    });
    updateStats();
  }

  // ---------- 敵人 / 波次 ----------
  const ENEMY_BASE = {
    crawler: { hp: 34, speed: 92, reward: 9, radius: 9, color: '#5ce1a0', armor: 0, size: 10 },
    heavy: { hp: 96, speed: 52, reward: 15, radius: 12, color: '#ffb45e', armor: 4, size: 13 },
    ghost: { hp: 48, speed: 68, reward: 19, radius: 9, color: '#9ab8ff', armor: 0, size: 10 },
    boss: { hp: 0, speed: 42, reward: 220, radius: 20, color: '#ff4d6d', armor: 6, size: 24 },
  };

  function buildWaveQueue(wave) {
    const queue = [];
    const add = (type, count, gapMs, routes) => {
      for (let i = 0; i < count; i += 1) {
        queue.push({
          delay: Math.round(gapMs * (i + 1) * Math.max(0.55, 1 - wave * 0.03)),
          type,
          route: routes[i % routes.length],
        });
      }
    };
    const routeIds = cachedRoutes.map((_, i) => i);
    // 爬蟲：快速小兵
    add('crawler', 6 + wave * 2, 620, routeIds.length > 1 ? routeIds : [0]);
    // 勒索病毒重裝兵（wave>=2）
    if (wave >= 2) add('heavy', Math.min(2 + Math.floor(wave / 2), 9), 700, routeIds);
    // 0-day 隱形怪（wave>=3）
    if (wave >= 3) add('ghost', Math.ceil(wave * 1.4), 520, routeIds.length > 1 ? routeIds : [0]);
    // BOSS（第 5 / 10 波）
    if (wave === 5 || wave === 10) {
      queue.push({ delay: 5000, type: 'boss', route: routeIds[wave % routeIds.length] });
    }
    queue.sort((a, b) => a.delay - b.delay);
    return queue;
  }

  function spawnEnemy(entry) {
    const base = ENEMY_BASE[entry.type];
    const isBoss = entry.type === 'boss';
    const scale = 1 + (state.wave - 1) * 0.24;
    const hp = Math.round((isBoss ? 520 + state.wave * 170 : base.hp) * scale);
    const enemy = {
      id: state.nextTowerId++ + Math.floor(Math.random() * 100000),
      type: entry.type,
      route: cachedRoutes[entry.route],
      dist: 0,
      hp,
      maxHp: hp,
      speed: base.speed * (isBoss ? 1 : 1 + state.wave * 0.015),
      reward: base.reward + Math.floor(state.wave * (isBoss ? 12 : 2)),
      radius: base.radius,
      armor: base.armor,
      color: base.color,
      size: base.size,
      x: 0, y: 0,
      slowUntil: 0, slowFactor: 1,
      frozenUntil: 0,
      hitUntil: 0,
      dead: false,
      boss: isBoss,
    };
    const pos = pointAt(enemy.route, 0);
    enemy.x = pos.x;
    enemy.y = pos.y;
    state.enemies.push(enemy);
  }

  function startWave() {
    if (state.phase !== 'playing' || state.waveActive) return;
    if (state.wave >= 10) return;
    state.wave += 1;
    state.waveActive = true;
    state.waveSpawned = false;
    state.earlyUsed = false;
    elBtnEarly.disabled = true;
    elBtnStartWave.disabled = true;
    elBtnStartWave.textContent = `⚔ 第 ${state.wave}/10 波`;
    // 補充少量金幣發動下一波
    state.spawnQueue = buildWaveQueue(state.wave);
    state.spawnClock = 0;
    elWave.textContent = `${state.wave}/10`;
    sfx.wave();
    showToast(`第 ${state.wave} 波開始！`);
    updateStats();
  }

  // ---------- 塔操作 ----------
  function towerStats(tower) {
    const base = TOWERS[tower.type];
    const level = tower.level;
    const dmg = base.dmg * (1 + 0.55 * (level - 1));
    const rate = base.rate * (1 + 0.25 * (level - 1));
    // 計算 SIEM 攻速光環（非本塔）
    let aura = 0;
    for (const siem of state.towers) {
      if (siem.id === tower.id || tower.type === 'siem') continue;
      const d = Math.hypot(siem.x - tower.x, siem.y - tower.y);
      if (d <= TOWERS.siem.range) aura += 0.55;
    }
    return { dmg, rate: rate * (1 + Math.min(1.8, aura)), range: base.range + (level - 1) * 6, base };
  }

  function upgradeCost(tower) {
    const base = TOWERS[tower.type].cost;
    return tower.level === 1
      ? Math.round(base * 0.9)
      : Math.round(base * 1.35);
  }

  function sellValue(tower) {
    return Math.floor(tower.totalSpent * 0.7);
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 70) state.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 70;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.32 + Math.random() * 0.14,
        color,
      });
    }
  }

  function addText(x, y, text, color) {
    if (state.texts.length > 12) state.texts.shift();
    state.texts.push({ x, y, text, color, life: 0.7, vy: -42 });
  }

  function damageEnemy(enemy, amount, color) {
    if (enemy.dead) return;
    const now = performance.now() / 1000;
    const actual = Math.max(1, Math.round(amount - enemy.armor));
    enemy.hp -= actual;
    state.totalDamageDealt += actual;
    enemy.hitUntil = now + 0.09;
    addText(enemy.x, enemy.y - enemy.radius - 4, String(actual), color || '#fff');
    spawnParticles(enemy.x, enemy.y, '#fff', 2);
    if (enemy.hp <= 0) {
      enemy.dead = true;
      state.kills += 1;
      state.coins += enemy.reward;
      updateStats();
    }
  }

  function towerFire(tower, now) {
    const stats = towerStats(tower);
    const cd = 1 / stats.rate;
    if (now - (tower.lastFired || 0) < cd) return;
    let target = null;
    let bestDist = Infinity;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      const d = Math.hypot(enemy.x - tower.x, enemy.y - tower.y);
      if (d <= stats.range && d < bestDist) {
        bestDist = d;
        target = enemy;
      }
    }
    if (!target) return;
    tower.lastFired = now;
    tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);

    const cfg = TOWERS[tower.type];

    if (tower.type === 'firewall') {
      // 範圍減速 + 低傷（對小半徑範圍一圈內全減速）
      for (const enemy of state.enemies) {
        if (enemy.dead) continue;
        const d = Math.hypot(enemy.x - tower.x, enemy.y - tower.y);
        if (d <= stats.range) {
          enemy.slowUntil = now + 1.1;
          enemy.slowFactor = 0.6;
          damageEnemy(enemy, stats.dmg * 0.55, cfg.color);
        }
      }
      spawnParticles(target.x, target.y, cfg.color, 3);
      sfx.shoot();
    } else if (tower.type === 'waf') {
      // 高射速點射 + 暴擊
      const crit = Math.random() < 0.32;
      const dmg = stats.dmg * (crit ? 2.1 : 1);
      damageEnemy(target, dmg, crit ? '#ffd166' : cfg.glow);
      if (crit) addText(target.x, target.y - 14, '暴擊!', '#ffd166');
      tower.flash = now + 0.08;
      sfx.shoot();
    } else if (tower.type === 'edr') {
      // 遠程飛彈（AOE）
      state.projectiles.push({
        type: 'edr', x: tower.x, y: tower.y - 18, tx: target.x, ty: target.y,
        target, speed: 520, dmg: stats.dmg, color: cfg.color,
      });
      sfx.missile();
    } else if (tower.type === 'siem') {
      damageEnemy(target, stats.dmg, cfg.color);
      tower.flash = now + 0.07;
      spawnParticles(target.x, target.y, cfg.color, 2);
    }
  }

  // ---------- 早期出兵 ----------
  function maybeArmEarly() {
    if (!state.waveActive) return;
    if (state.spawnQueue.length > 0) return;
    if (!state.waveSpawned) {
      state.waveSpawned = true;
      elBtnEarly.disabled = false;
      elBtnEarly.textContent = '⚡ 提前出兵';
    }
  }

  function earlyCall() {
    if (!state.waveActive || state.earlyUsed || !state.waveSpawned) return;
    state.earlyUsed = true;
    const alive = state.enemies.filter((e) => !e.dead).length;
    const bonus = 20 + alive * 10;
    state.coins += bonus;
    elBtnEarly.disabled = true;
    showToast(`提前出兵完成！獲得 +${bonus} 金幣`);
    updateStats();
    sfx.place();
  }

  // ---------- EMP 大招 ----------
  function canUseEmp() {
    if (state.phase !== 'playing') return false;
    const now = performance.now() / 1000;
    return now >= state.empReadyAt && state.enemies.some((e) => !e.dead);
  }

  function castEmp() {
    if (!canUseEmp()) return;
    const now = performance.now() / 1000;
    const waveBonus = state.wave * 6;
    let hitCount = 0;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      enemy.frozenUntil = now + EMP_FREEZE_SEC;
      enemy.slowUntil = 0;
      enemy.slowFactor = 1;
      damageEnemy(enemy, 55 + waveBonus, '#7bf8ff');
      hitCount += 1;
    }
    state.empReadyAt = now + EMP_COOLDOWN;
    sfx.emp();
    showToast(`⚡ EMP 施放！${hitCount} 隻敵人被冷凍並受傷`);
    for (let i = 0; i < 30; i += 1) {
      spawnParticles(Math.random() * W, Math.random() * H, '#7bf8ff', 1);
    }
    updateStats();
  }

  // ---------- 建造 / 升級 / 出售 ----------
  function onCanvasClick(cx, cy) {
    if (state.phase !== 'playing') return;
    const existing = state.towers.find((t) => Math.hypot(t.x - cx, t.y - cy) < 22);
    if (existing) {
      state.selectedTower = existing;
      state.selectedType = existing.type;
      // 更新 shop 選中高亮
      cardEls.forEach((c) => c.classList.toggle('selected', c.dataset.type === existing.type));
      sfx.place();
      refreshTowerInfo();
      return;
    }
    // 建塔
    const type = state.selectedType;
    const cfg = TOWERS[type];
    if (Math.floor(state.coins) < cfg.cost) {
      showToast('金幣不足，無法建造！');
      return;
    }
    if (distToRoutes(cx, cy) < 20) {
      showToast('太靠近路徑了，請往外一點');
      return;
    }
    const sameSpot = state.towers.some((t) => Math.hypot(t.x - cx, t.y - cy) < 36);
    if (sameSpot) {
      showToast('太近了，請間隔一些');
      return;
    }
    state.coins -= cfg.cost;
    const tower = {
      id: state.nextTowerId++,
      type, x: cx, y: cy, level: 1, totalSpent: cfg.cost,
      lastFired: 0, angle: -Math.PI / 2, flash: 0,
    };
    state.towers.push(tower);
    updateStats();
    sfx.place();
    showToast(`建造 ${cfg.name}！`);
    refreshTowerInfo();
  }

  function refreshTowerInfo() {
    const tower = state.selectedTower;
    if (!tower) {
      elInfoText.textContent = '點擊空地建塔；點擊已建塔可升級 / 出售。';
      elBtnUpgrade.disabled = true;
      elBtnSell.disabled = true;
      return;
    }
    const cfg = TOWERS[tower.type];
    const stats = towerStats(tower);
    if (tower.level >= MAX_LEVEL) {
      elInfoText.textContent = `${cfg.name} Lv${tower.level} · 傷害 ${Math.round(stats.dmg)} · 射速 ${stats.rate.toFixed(2)}/s（滿級!）`;
      elBtnUpgrade.disabled = true;
    } else {
      const cost = upgradeCost(tower);
      elInfoText.textContent = `${cfg.name} Lv${tower.level} · 傷害 ${Math.round(stats.dmg)} · 射速 ${stats.rate.toFixed(2)}/s · 升級需 ${cost} 金幣`;
      elBtnUpgrade.disabled = state.coins < cost;
    }
    elBtnSell.disabled = false;
    elBtnSell.textContent = `出售 (+${sellValue(tower)})`;
    updateStats();
  }

  function upgradeSelected() {
    const tower = state.selectedTower;
    if (!tower || tower.level >= MAX_LEVEL) return;
    const cost = upgradeCost(tower);
    if (state.coins < cost) {
      showToast('金幣不足，無法升級');
      return;
    }
    state.coins -= cost;
    tower.totalSpent += cost;
    tower.level += 1;
    sfx.upgrade();
    showToast(`升級成功！已升到 Lv${tower.level}`);
    refreshTowerInfo();
    updateStats();
  }

  function sellSelected() {
    const tower = state.selectedTower;
    if (!tower) return;
    const value = sellValue(tower);
    state.coins += value;
    state.towers = state.towers.filter((t) => t.id !== tower.id);
    state.selectedTower = null;
    sfx.sell();
    showToast(`出售獲得 +${value} 金幣`);
    refreshTowerInfo();
    updateStats();
  }

  // ---------- 初始化 ----------
  function initMap(mapId) {
    const map = MAPS[mapId];
    state.mapId = mapId;
    cachedRoutes = analyzeRoutes(map.routes);
    state.phase = 'playing';
    state.coins = map.startGold;
    state.lives = LIVES_START;
    state.kills = 0;
    state.wave = 0;
    state.enemies = [];
    state.towers = [];
    state.projectiles = [];
    state.particles = [];
    state.texts = [];
    state.selectedTower = null;
    state.selectedType = 'firewall';
    state.waveActive = false;
    state.waveSpawned = false;
    state.earlyUsed = false;
    state.paused = false;
    state.empReadyAt = 0;
    elBtnPause.textContent = '⏸ 暫停';
    elBtnSpeed.textContent = '1x';
    state.speed = 1;

    cardEls.forEach((c) => c.classList.toggle('selected', c.dataset.type === 'firewall'));
    elBtnStartWave.disabled = false;
    elBtnStartWave.textContent = '▶ 開始第 1 波';
    elBtnEarly.disabled = true;
    elOverlay.style.display = 'none';
    elBtnRestart.style.display = 'none';
    elMapSelect.style.display = 'flex';
    elBtnEmp.disabled = false;
    bakeBackdrop();
    updateStats();
    refreshTowerInfo();
    refreshShop();
  }

  // ---------- 烘焙背景（靜態裝飾，避免每幀 draw 額外開銷） ----------
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = W;
  backdropCanvas.height = H;
  const backdropCtx = backdropCanvas.getContext('2d');

  function bakeBackdrop() {
    const bctx = backdropCtx;
    // 底層漸層
    const g = bctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0f1730');
    g.addColorStop(1, '#0b1124');
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, W, H);

    // 2.5D 地板：淡淡的網格
    bctx.strokeStyle = 'rgba(120, 150, 220, 0.05)';
    bctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 60) {
      bctx.beginPath();
      bctx.moveTo(x, 0);
      bctx.lineTo(x, H);
      bctx.stroke();
    }
    for (let y = 0; y <= H; y += 60) {
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(W, y);
      bctx.stroke();
    }

    // 機房裝飾：小型伺服器機架（靜態，不每幀畫）
    const rackZones = [
      { x: 60, y: 38 }, { x: 330, y: 552 }, { x: 720, y: 540 }, { x: 890, y: 52 },
    ];
    rackZones.forEach((zone, i) => {
      for (let k = 0; k < 3; k += 1) {
        const rx = zone.x + k * 26;
        const ry = zone.y + k * 4;
        bctx.fillStyle = 'rgba(6, 10, 24, 0.9)';
        bctx.fillRect(rx - 12, ry + 6, 26, 8);
        bctx.fillStyle = i % 2 ? '#27324f' : '#202c4d';
        bctx.fillRect(rx - 13, ry - 8, 26, 16);
        bctx.fillStyle = 'rgba(120, 230, 255, 0.85)';
        bctx.fillRect(rx - 8, ry - 4 + k * 4, 4, 4);
      }
    });

    // 路徑：雙層描邊（立體厚度 + 內線），不使用 shadowBlur
    cachedRoutes.forEach((route) => {
      // 路徑外緣（加偏移模擬高度）
      bctx.strokeStyle = 'rgba(5, 8, 18, 0.95)';
      bctx.lineWidth = 34;
      bctx.lineJoin = 'round';
      bctx.lineCap = 'round';
      bctx.beginPath();
      bctx.moveTo(route.points[0][0], route.points[0][1] + 5);
      for (let i = 1; i < route.points.length; i += 1) bctx.lineTo(route.points[i][0], route.points[i][1] + 5);
      bctx.stroke();

      // 主路徑（淺藍灰光帶）
      bctx.strokeStyle = '#2c4067';
      bctx.lineWidth = 30;
      bctx.beginPath();
      bctx.moveTo(route.points[0][0], route.points[0][1]);
      for (let i = 1; i < route.points.length; i += 1) bctx.lineTo(route.points[i][0], route.points[i][1]);
      bctx.stroke();

      // 裝飾虛線走道
      bctx.strokeStyle = 'rgba(125, 232, 255, 0.35)';
      bctx.lineWidth = 2;
      bctx.setLineDash([10, 18]);
      bctx.beginPath();
      bctx.moveTo(route.points[0][0], route.points[0][1]);
      for (let i = 1; i < route.points.length; i += 1) bctx.lineTo(route.points[i][0], route.points[i][1]);
      bctx.stroke();
      bctx.setLineDash([]);
    });
  }

  // ---------- 繪圖 ----------
  function drawTower(tower, now) {
    const cfg = TOWERS[tower.type];
    const stats = towerStats(tower);
    const selected = state.selectedTower && state.selectedTower.id === tower.id;
    const inGhostAura = false;

    // 選取範圍環（淡）
    if (selected || (state.hoverPos && Math.hypot(state.hoverPos.x - tower.x, state.hoverPos.y - tower.y) < 40)) {
      ctx.beginPath();
      ctx.arc(tower.x, tower.y, stats.range, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(160, 190, 255, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 底座陰影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(tower.x, tower.y + 8, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 塔身（分層立體效果）
    const bodyW = 20 + (tower.level - 1) * 3;
    const top = tower.y - 18 - (tower.level - 1) * 4;
    ctx.fillStyle = '#151f36';
    fillTrapezoid(tower.x, top, bodyW, tower.y + 6, 10);
    const bodyGrad = ctx.createLinearGradient(tower.x - bodyW / 2, top, tower.x + bodyW / 2, top);
    bodyGrad.addColorStop(0, '#0f1729');
    bodyGrad.addColorStop(0.42, cfg.color);
    bodyGrad.addColorStop(1, '#16203a');
    ctx.fillStyle = bodyGrad;
    fillTrapezoid(tower.x, top, bodyW, tower.y + 6, 14);

    // 頂帽（雙層描邊光暈，不用 shadowBlur）
    ctx.fillStyle = cfg.glow;
    ctx.beginPath();
    ctx.ellipse(tower.x, top - 4, 13 + (tower.level - 1) * 2, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cfg.color;
    ctx.beginPath();
    ctx.ellipse(tower.x, top - 4, 9 + (tower.level - 1) * 2, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 砲管（朝目標旋轉）
    const angle = tower.angle || 0;
    ctx.strokeStyle = '#ecf2ff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tower.x, top - 4);
    ctx.lineTo(tower.x + Math.cos(angle) * 18, top - 4 + Math.sin(angle) * 9);
    ctx.stroke();

    // 等級圓點
    for (let i = 0; i < tower.level; i += 1) {
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(tower.x - 8 + i * 8, tower.y + 12, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 擊發閃光
    if (tower.flash && tower.flash > now) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tower.x, top - 4, 12 + (now % 0.12) * 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 選取環
    if (selected) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(tower.x, tower.y + 8, 24, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    void inGhostAura;
  }

  function fillTrapezoid(cx, topY, width, bottomY, height) {
    ctx.beginPath();
    ctx.moveTo(cx - width / 2, topY);
    ctx.lineTo(cx + width / 2, topY);
    ctx.lineTo(cx + width / 2 - 5, bottomY);
    ctx.lineTo(cx - width / 2 + 5, bottomY);
    ctx.closePath();
    ctx.fillRect(cx - width / 2, topY + height * 0.4, width, bottomY - topY - height * 0.4);
  }

  function drawEnemy(enemy, now) {
    const frozen = enemy.frozenUntil > now;
    const slowed = enemy.slowUntil > now;
    const ghostHidden = enemy.type === 'ghost' && !isGhostRevealed(enemy);
    const alpha = ghostHidden ? 0.28 : 1;
    const scalePulse = 1 + Math.sin((now + enemy.id) * 6) * 0.03;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 腳下陰影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(enemy.x, enemy.y + enemy.radius * 0.72, enemy.radius * 0.82, enemy.radius * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // 身體（底部色 + 上半高光）
    ctx.fillStyle = '#0f1525';
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y - 4, enemy.radius + 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = enemy.boss ? '#ff8fa3' : enemy.color;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y - 5, enemy.radius * scalePulse, 0, Math.PI * 2);
    ctx.fill();

    // 高光（卡通向量）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.arc(enemy.x - enemy.radius * 0.3, enemy.y - 5 - enemy.radius * 0.3, enemy.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();

    // 受擊閃白
    if (enemy.hitUntil > now) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y - 4, enemy.radius + 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 減速/定身標記
    if (frozen) {
      ctx.strokeStyle = 'rgba(150, 236, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y - 5, enemy.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else if (slowed) {
      ctx.strokeStyle = 'rgba(138, 182, 255, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(enemy.x, enemy.y + enemy.radius * 0.72, enemy.radius * 1.1, enemy.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 血條
    const width = enemy.boss ? 42 : 26;
    const barY = enemy.y - enemy.radius - 16;
    const ratio = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = 'rgba(5, 9, 20, 0.78)';
    ctx.fillRect(enemy.x - width / 2, barY, width, 5);
    ctx.fillStyle = enemy.boss ? '#ff4d6d' : ratio > 0.45 ? '#67f5a4' : '#ff9e64';
    ctx.fillRect(enemy.x - width / 2, barY, width * ratio, 5);
  }

  function isGhostRevealed(enemy) {
    if (enemy.frozenUntil > performance.now() / 1000) return true;
    return state.towers.some((tower) => {
      if (tower.type !== 'siem') return false;
      const d = Math.hypot(tower.x - enemy.x, tower.y - enemy.y);
      return d <= TOWERS.siem.range;
    });
  }

  function drawProjectiles(now) {
    state.projectiles = state.projectiles.filter((p) => {
      if (!p.target || p.target.dead) return false;
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        // 爆炸 AOE
        for (const enemy of state.enemies) {
          if (enemy.dead) continue;
          const d = Math.hypot(enemy.x - p.tx, enemy.y - p.ty);
          if (d <= 44) damageEnemy(enemy, p.dmg, '#ffb38a');
        }
        spawnParticles(p.tx, p.ty, '#ff8a4d', 8);
        return false;
      }
      p.x += (dx / dist) * p.speed * (1 / 60);
      p.y += (dy / dist) * p.speed * (1 / 60);
      // 雙層描邊光暈（不用 shadowBlur）
      ctx.strokeStyle = 'rgba(255, 150, 95, 0.32)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x - 5, p.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      return true;
    });
    void now;
  }

  function drawParticles(dt, now) {
    state.particles = state.particles.filter((p) => {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 18 * dt;
      const a = Math.max(0, p.life / 0.32);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.6, p.y - 1.6, 3.2, 3.2);
      ctx.globalAlpha = 1;
      return true;
    });

    state.texts = state.texts.filter((t) => {
      t.life -= dt;
      if (t.life <= 0) return false;
      t.y += t.vy * dt;
      ctx.globalAlpha = Math.max(0, t.life / 0.7);
      ctx.font = '700 12px "Segoe UI", sans-serif';
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x - 8, t.y);
      ctx.globalAlpha = 1;
      return true;
    });
    void now;
  }

  function render(now) {
    // 烘焙底圖
    ctx.drawImage(backdropCanvas, 0, 0);

    // 範圍提示環
    if (state.phase === 'playing' && state.hoverPos && !state.selectedTower) {
      const cfg = TOWERS[state.selectedType];
      ctx.beginPath();
      ctx.arc(state.hoverPos.x, state.hoverPos.y, cfg.range, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 敵人（依 y 排序，2.5D 深度）
    const sorted = [...state.enemies.filter((e) => !e.dead)].sort((a, b) => a.y - b.y);
    for (const enemy of sorted) drawEnemy(enemy, now);

    for (const tower of state.towers) drawTower(tower, now);

    drawProjectiles(now);
    drawParticles(1 / 60, now);
  }

  // ---------- 主迴圈 ----------
  function loop(timestamp) {
    if (!state.lastFrame) state.lastFrame = timestamp;
    const rawDt = Math.min(0.05, (timestamp - state.lastFrame) / 1000);
    state.lastFrame = timestamp;

    if (state.phase === 'playing' && !state.paused) {
      const now = timestamp / 1000;
      const dt = rawDt * state.speed;

      // 出兵
      state.spawnClock += dt;
      while (state.spawnQueue.length > 0 && state.spawnQueue[0].delay <= state.spawnClock * 1000) {
        const entry = state.spawnQueue.shift();
        spawnEnemy(entry);
      }
      maybeArmEarly();

      // 敵人移動
      for (const enemy of state.enemies) {
        if (enemy.dead) continue;
        const frozen = enemy.frozenUntil > now;
        const slowed = enemy.slowUntil > now;
        let speed = enemy.speed;
        if (frozen) speed = 0;
        else if (slowed) speed = enemy.speed * enemy.slowFactor;
        enemy.dist += speed * dt;
        const pos = pointAt(enemy.route, enemy.dist);
        enemy.x = pos.x;
        enemy.y = pos.y;
        if (enemy.dist >= enemy.route.total) {
          enemy.dead = true;
          state.lives -= enemy.boss ? 3 : 1;
          sfx.leak();
          updateStats();
        }
      }
      // 清除已消滅敵人
      state.enemies = state.enemies.filter((e) => !e.dead);

      // 塔攻擊 + 飛彈
      const activeNow = timestamp / 1000;
      for (const tower of state.towers) towerFire(tower, activeNow);

      // EMP 按鈕狀態
      const empReady = canUseEmp();
      elBtnEmp.disabled = !empReady;
      if (!empReady && state.empReadyAt > 0) {
        const left = Math.max(0, state.empReadyAt - timestamp / 1000);
        elEmpCd.textContent = left > 0 ? `${left.toFixed(1)}s` : '';
      } else if (empReady) {
        elEmpCd.textContent = 'READY';
      }

      // 檢查勝負
      if (state.phase === 'playing') {
        if (state.lives <= 0) {
          state.phase = 'lost';
          endGame(false);
        } else if (state.wave >= 10 && state.spawnQueue.length === 0 && state.enemies.length === 0) {
          state.phase = 'won';
          endGame(true);
        }
      }
    }

    render(timestamp / 1000);
    requestAnimationFrame(loop);
  }

  function endGame(win) {
    elBtnStartWave.disabled = true;
    elBtnEarly.disabled = true;
    elOverlay.style.display = 'flex';
    elMapSelect.style.display = 'none';
    elBtnRestart.style.display = 'inline-block';
    if (win) {
      elOverlayTitle.textContent = '🏆 防線成功！';
      elOverlayText.textContent = `全面勝利！擊殺 ${state.kills} 隻敵人 · 剩餘生命 ${Math.max(0, state.lives)} · 總傷害 ${Math.floor(state.totalDamageDealt)}`;
      sfx.win();
    } else {
      elOverlayTitle.textContent = '💥 防線崩潰';
      elOverlayText.textContent = `第 ${state.wave} 波就被突破敵線…… · 擊殺 ${state.kills} 隻敵人`;
      sfx.lose();
    }
    updateStats();
  }

  // ---------- 事件 ----------
  function bindEvents() {
    // 建塔卡
    cardEls.forEach((card) => {
      card.addEventListener('click', () => {
        if (state.phase !== 'playing') return;
        state.selectedType = card.dataset.type;
        cardEls.forEach((c) => c.classList.toggle('selected', c === card));
        refreshTowerInfo();
      });
    });

    canvas.addEventListener('click', (event) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = W / rect.width;
      const scaleY = H / rect.height;
      const cx = (event.clientX - rect.left) * scaleX;
      const cy = (event.clientY - rect.top) * scaleY;
      onCanvasClick(cx, cy);
    });

    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = W / rect.width;
      const scaleY = H / rect.height;
      state.hoverPos = {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      };
    });

    canvas.addEventListener('mouseleave', () => {
      state.hoverPos = null;
    });

    elBtnUpgrade.addEventListener('click', upgradeSelected);
    elBtnSell.addEventListener('click', sellSelected);

    elBtnStartWave.addEventListener('click', () => {
      if (state.wave >= 10) {
        showToast('已完成所有波次！');
        return;
      }
      startWave();
    });

    // 波次結束 → 下一個波次按鈕
    setInterval(() => {
      if (state.phase === 'playing' && !state.waveActive && state.wave < 10 && state.lives > 0) {
        elBtnStartWave.disabled = false;
        elBtnStartWave.textContent = `▶ 開始第 ${state.wave + 1} 波`;
      }
      if (state.phase === 'playing' && state.waveActive && state.wave >= 10 && state.spawnQueue.length === 0 && state.enemies.length === 0) {
        state.waveActive = false;
      }
      if (state.phase === 'playing' && state.waveActive && state.wave >= 1 && state.spawnQueue.length === 0 && state.enemies.length === 0) {
        state.waveActive = false;
        elBtnStartWave.disabled = false;
        elBtnStartWave.textContent = state.wave >= 10
          ? '🏆 全部波次已完成'
          : `▶ 開始第 ${state.wave + 1} 波`;
      }
      if (state.phase === 'playing' && !state.waveActive && !state.waveSpawned && state.wave < 10) {
        state.waveSpawned = false;
      }
    }, 250);

    elBtnEarly.addEventListener('click', earlyCall);

    elBtnEmp.addEventListener('click', castEmp);

    elBtnPause.addEventListener('click', () => {
      if (state.phase !== 'playing') return;
      state.paused = !state.paused;
      elBtnPause.textContent = state.paused ? '▶ 繼續' : '⏸ 暫停';
      showToast(state.paused ? '暫停中…' : '繼續防守！');
    });

    elBtnSpeed.addEventListener('click', () => {
      state.speed = state.speed === 1 ? 2 : 1;
      elBtnSpeed.textContent = `${state.speed}x`;
      showToast(`速度變更為 ${state.speed}x`);
    });

    elBtnMute.addEventListener('click', () => {
      muted = !muted;
      elBtnMute.textContent = muted ? '🔇 靜音' : '🔊 音效';
      showToast(muted ? '已靜音' : '已開啟音效');
    });

    // 地圖選擇
    $('btnMap1').addEventListener('click', () => {
      initMap(1);
      showToast('地圖一啟動！建造塔防線');
    });
    $('btnMap2').addEventListener('click', () => {
      initMap(2);
      showToast('地圖二啟動！雙入口雙線');
    });

    elBtnRestart.addEventListener('click', () => {
      // 回到地圖選擇畫面
      elOverlay.style.display = 'flex';
      elMapSelect.style.display = 'flex';
      elBtnRestart.style.display = 'none';
      state.phase = 'menu';
      cardEls.forEach((c) => c.classList.toggle('selected', c.dataset.type === 'firewall'));
    });
  }

  // ---------- 啟動 ----------
  ensureAudio();
  refreshShop();
  updateStats();
  bindEvents();
  requestAnimationFrame(loop);
})();
