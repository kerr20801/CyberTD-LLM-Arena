(function () {
  'use strict';

  // Traditional script (no modules): double-clicking index.html works on file://.
  // Internal canvas resolution is fixed at 1280x720; DPR is deliberately 1x.
  var W = 1280;
  var H = 720;
  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d', { alpha: false });
  canvas.width = W;
  canvas.height = H;

  function $(id) { return document.getElementById(id); }
  var ui = {
    waveLabel: $('waveLabel'), moneyLabel: $('moneyLabel'), livesLabel: $('livesLabel'),
    speedBtn: $('speedBtn'), pauseBtn: $('pauseBtn'), muteBtn: $('muteBtn'), helpBtn: $('helpBtn'),
    mapName: $('mapName'), waveBanner: $('waveBanner'), buildMenu: $('buildMenu'),
    buildTitle: $('buildTitle'), closeBuildBtn: $('closeBuildBtn'), buildOptions: $('buildOptions'),
    towerDetails: $('towerDetails'), towerLevel: $('towerLevel'), towerStats: $('towerStats'),
    upgradeTowerBtn: $('upgradeTowerBtn'), sellTowerBtn: $('sellTowerBtn'),
    startWaveBtn: $('startWaveBtn'), waveTip: $('waveTip'), empBtn: $('empBtn'),
    empHint: $('empHint'), empCooldown: $('empCooldown'), toast: $('toast'),
    mapSelect: $('mapSelect'), classicMapBtn: $('classicMapBtn'), dualMapBtn: $('dualMapBtn'),
    helpPanel: $('helpPanel'), closeHelpBtn: $('closeHelpBtn'), gameOver: $('gameOver'),
    resultEyebrow: $('resultEyebrow'), resultTitle: $('resultTitle'), resultStats: $('resultStats'),
    restartBtn: $('restartBtn'), menuBtn: $('menuBtn')
  };
  var buildButtons = Array.prototype.slice.call(document.querySelectorAll('.build-option'));

  var TOWER_DEFS = {
    firewall: { name: '防火牆塔', cost: 140, color: '#78dfff', dark: '#27638e', light: '#d5f8ff', range: 150, damage: 8, rate: 1.55, slow: 0.32 },
    waf: { name: 'WAF 雷射塔', cost: 110, color: '#54f2e4', dark: '#147c8c', light: '#d2fff9', range: 220, damage: 17, rate: 3.15, crit: 0.28 },
    edr: { name: 'EDR 飛彈塔', cost: 180, color: '#ff9a62', dark: '#a43e35', light: '#ffe0bd', range: 275, damage: 52, rate: 0.72, aoe: 72 },
    siem: { name: 'SIEM 雷達塔', cost: 160, color: '#b18cff', dark: '#65449c', light: '#eee2ff', range: 185, buff: 0.18 }
  };
  var ENEMY_DEFS = {
    crawler: { name: '爬蟲小兵', hp: 52, speed: 82, armor: 0, reward: 12, leak: 1, radius: 13, color: '#83d98b' },
    ransom: { name: '勒索病毒重裝兵', hp: 230, speed: 38, armor: 0.28, reward: 28, leak: 2, radius: 19, color: '#ef7967' },
    zero: { name: '0-Day 隱形怪', hp: 90, speed: 64, armor: 0.08, reward: 20, leak: 1, radius: 14, color: '#b18cff', stealth: true },
    boss: { name: '巨型 APT 魔王', hp: 1250, speed: 25, armor: 0.35, reward: 180, leak: 8, radius: 31, color: '#ff5964', boss: true }
  };
  var MAP_DEFS = {
    classic: {
      name: '經典 S 型機房通道',
      paths: [[[20, 175], [1080, 175], [1080, 355], [200, 355], [200, 535], [1200, 535]]],
      decor: [
        { x: 110, y: 285, w: 66, h: 48 }, { x: 520, y: 270, w: 72, h: 52 },
        { x: 850, y: 270, w: 72, h: 52 }, { x: 520, y: 455, w: 72, h: 52 },
        { x: 850, y: 455, w: 72, h: 52 }, { x: 1160, y: 280, w: 58, h: 44 },
        { x: 100, y: 455, w: 58, h: 44 }
      ]
    },
    dual: {
      name: '雙入口匯流機房',
      paths: [
        [[20, 175], [680, 175], [680, 355], [680, 535], [1200, 535]],
        [[20, 535], [250, 535], [250, 355], [680, 355], [680, 535], [1200, 535]]
      ],
      decor: [
        { x: 150, y: 285, w: 62, h: 46 }, { x: 450, y: 265, w: 72, h: 52 },
        { x: 850, y: 270, w: 72, h: 52 }, { x: 450, y: 455, w: 72, h: 52 },
        { x: 900, y: 450, w: 72, h: 52 }, { x: 1100, y: 280, w: 58, h: 44 },
        { x: 100, y: 440, w: 58, h: 44 }
      ]
    }
  };

  var state = {
    mode: 'menu', mapId: 'classic', map: null, time: 0, money: 1500, lives: 20, wave: 0,
    speed: 1, paused: false, muted: false, helpOpen: false,
    towers: [], enemies: [], bullets: [], particles: [], effects: [], spawnQueue: [],
    betweenWaves: true, clearedWave: 0, selectedTower: null, pendingBuild: null,
    hover: { x: W / 2, y: H / 2, inside: false }, empTargeting: false, empCooldown: 0, empFlash: 0,
    kills: 0, leaked: 0, totalEarned: 0
  };
  var glowCache = {};
  var backgroundCache = {};
  var audioCtx = null;
  var toastTimeout = null;
  var bannerTimeout = null;
  var soundLast = {};
  var lastFrame = 0;
  var uiClock = 0;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function distance(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function angleDifference(a, b) { return Math.atan2(Math.sin(a - b), Math.cos(a - b)); }
  function turnToward(current, target, step) { return current + clamp(angleDifference(target, current), -step, step); }
  function rgba(hex, alpha) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }
  function ellipse(c, x, y, rx, ry, fill, stroke, lineWidth) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lineWidth || 1; c.stroke(); }
  }
  function polygon(c, points, fill, stroke, lineWidth) {
    c.beginPath(); c.moveTo(points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i += 1) c.lineTo(points[i][0], points[i][1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lineWidth || 1; c.stroke(); }
  }
  function roundedRect(c, x, y, w, h, r) {
    var q = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + q, y); c.lineTo(x + w - q, y);
    c.quadraticCurveTo(x + w, y, x + w, y + q); c.lineTo(x + w, y + h - q);
    c.quadraticCurveTo(x + w, y + h, x + w - q, y + h); c.lineTo(x + q, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - q); c.lineTo(x, y + q);
    c.quadraticCurveTo(x, y, x + q, y); c.closePath();
  }
  function preparePath(points) {
    var segments = [], total = 0;
    for (var i = 0; i < points.length - 1; i += 1) {
      var a = points[i], b = points[i + 1], len = distance(a[0], a[1], b[0], b[1]);
      segments.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], len: len, start: total });
      total += len;
    }
    return { points: points, segments: segments, length: total };
  }
  function createMap(id) {
    var def = MAP_DEFS[id];
    return { id: id, name: def.name, paths: def.paths.map(preparePath), decor: def.decor.map(function (d) {
      return { x: d.x, y: d.y, w: d.w, h: d.h };
    }) };
  }
  function samplePath(path, travelled) {
    var d = clamp(travelled, 0, path.length), segment = path.segments[path.segments.length - 1];
    for (var i = 0; i < path.segments.length; i += 1) {
      if (d <= path.segments[i].start + path.segments[i].len) { segment = path.segments[i]; break; }
    }
    var t = segment.len ? (d - segment.start) / segment.len : 0;
    return { x: segment.x1 + (segment.x2 - segment.x1) * t, y: segment.y1 + (segment.y2 - segment.y1) * t,
      angle: Math.atan2(segment.y2 - segment.y1, segment.x2 - segment.x1) };
  }
  function pointSegmentDistance(px, py, s) {
    var dx = s.x2 - s.x1, dy = s.y2 - s.y1, len = dx * dx + dy * dy;
    var t = len ? clamp(((px - s.x1) * dx + (py - s.y1) * dy) / len, 0, 1) : 0;
    return distance(px, py, s.x1 + dx * t, s.y1 + dy * t);
  }
  function distanceToPaths(x, y, map) {
    var best = Infinity;
    map.paths.forEach(function (path) { path.segments.forEach(function (s) { best = Math.min(best, pointSegmentDistance(x, y, s)); }); });
    return best;
  }

  // Pre-baked radial glows avoid shadowBlur on bullets, particles and enemies.
  function getGlow(color) {
    if (glowCache[color]) return glowCache[color];
    var sprite = document.createElement('canvas'); sprite.width = 128; sprite.height = 128;
    var g = sprite.getContext('2d'), gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, rgba(color, .85)); gradient.addColorStop(.22, rgba(color, .42));
    gradient.addColorStop(.58, rgba(color, .1)); gradient.addColorStop(1, rgba(color, 0));
    g.fillStyle = gradient; g.fillRect(0, 0, 128, 128); glowCache[color] = sprite; return sprite;
  }
  function drawGlow(c, x, y, radius, color, alpha) {
    c.save(); c.globalAlpha = alpha == null ? 1 : alpha;
    c.drawImage(getGlow(color), x - radius, y - radius, radius * 2, radius * 2); c.restore();
  }
  function tracePath(c, path, offsetY) {
    c.beginPath(); c.moveTo(path.points[0][0], path.points[0][1] + (offsetY || 0));
    for (var i = 1; i < path.points.length; i += 1) c.lineTo(path.points[i][0], path.points[i][1] + (offsetY || 0));
  }
  function strokePath(c, path, width, color, offsetY, dash) {
    c.save(); c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = width; c.strokeStyle = color;
    if (dash) c.setLineDash(dash); tracePath(c, path, offsetY); c.stroke(); c.restore();
  }
  function drawPath(c, path) {
    strokePath(c, path, 86, '#02070d', 12); strokePath(c, path, 82, '#263f4b', 0);
    strokePath(c, path, 72, '#45616a', 0); strokePath(c, path, 64, '#152c39', 0);
    strokePath(c, path, 58, '#1b3542', 0); strokePath(c, path, 2, '#4b8b96', 0, [12, 18]);
    path.segments.forEach(function (s) {
      var angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      for (var d = 70; d < s.len - 25; d += 125) {
        var t = d / s.len, x = s.x1 + (s.x2 - s.x1) * t, y = s.y1 + (s.y2 - s.y1) * t;
        c.save(); c.translate(x, y); c.rotate(angle);
        polygon(c, [[8, 0], [-5, -6], [-2, 0], [-5, 6]], 'rgba(105,190,198,.32)'); c.restore();
      }
    });
  }
  function drawRack(c, r) {
    var x = r.x, y = r.y, w = r.w, h = r.h;
    ellipse(c, x + 5, y + 12, w * .62, 15, 'rgba(0,0,0,.32)');
    polygon(c, [[x-w/2,y-h],[x+w/2-10,y-h-9],[x+w/2,y-4],[x-w/2+10,y+5]], '#294454', '#54717d', 1);
    polygon(c, [[x-w/2+10,y+5],[x+w/2,y-4],[x+w/2,y+17],[x-w/2+10,y+26]], '#102532', '#3d5b68', 1);
    polygon(c, [[x-w/2,y-h],[x-w/2+10,y+5],[x-w/2+10,y+26],[x-w/2,y-h+21]], '#1a3443', '#45616d', 1);
    for (var row = 0; row < 3; row += 1) {
      var sy = y - h + 10 + row * 12;
      polygon(c, [[x-w/2+7,sy],[x+w/2-17,sy-7],[x+w/2-17,sy+1],[x-w/2+7,sy+8]], '#0a1823', '#41616d', 1);
      c.fillStyle = row === 1 ? '#65e6c1' : '#66c9e8'; c.fillRect(x+w/2-25, sy-3, 4, 3);
      c.fillStyle = '#ffbf69'; c.fillRect(x+w/2-34, sy-3, 3, 3);
    }
  }
  function drawPortal(c, x, y, color, label) {
    c.save(); c.translate(x, y); ellipse(c, 3, 10, 31, 13, 'rgba(0,0,0,.35)');
    ellipse(c, 0, 0, 29, 14, '#102b38', color, 3); ellipse(c, 0, -2, 20, 9, rgba(color, .22), rgba(color, .8), 2);
    c.strokeStyle = rgba(color, .35); c.lineWidth = 9; c.beginPath(); c.moveTo(-25, 0); c.lineTo(-25, -37);
    c.quadraticCurveTo(0, -57, 25, -37); c.lineTo(25, 0); c.stroke();
    c.strokeStyle = color; c.lineWidth = 4; c.stroke();
    c.fillStyle = color; c.font = '700 11px monospace'; c.textAlign = 'center'; c.fillText(label, 0, -52); c.restore();
  }
  function drawCore(c, x, y) {
    c.save(); c.translate(x, y); drawGlow(c, 0, -18, 68, '#58e6f5', .28);
    ellipse(c, 4, 14, 43, 17, 'rgba(0,0,0,.4)');
    polygon(c, [[-34,-48],[20,-60],[36,-45],[-18,-32]], '#3c6973', '#83e8ee', 2);
    polygon(c, [[-18,-32],[36,-45],[36,2],[-18,15]], '#163544', '#4b8c98', 2);
    polygon(c, [[-34,-48],[-18,-32],[-18,15],[-34,-1]], '#102733', '#4b8c98', 2);
    roundedRect(c, -10, -25, 31, 25, 3); c.fillStyle = '#0a1b28'; c.fill(); c.strokeStyle = '#58e6f5'; c.lineWidth = 1; c.stroke();
    c.fillStyle = '#8df5e0'; c.fillRect(-5, -19, 18, 3); c.fillStyle = '#ffcf70'; c.fillRect(-5, -11, 11, 3);
    c.fillStyle = '#d9fbff'; c.font = '700 10px monospace'; c.textAlign = 'center'; c.fillText('CORE', 8, 31); c.restore();
  }
  function makeBackground(map) {
    var bg = document.createElement('canvas'); bg.width = W; bg.height = H;
    var c = bg.getContext('2d'), floor = c.createLinearGradient(0, 0, W, H);
    floor.addColorStop(0, '#0c1d2b'); floor.addColorStop(.5, '#091725'); floor.addColorStop(1, '#07121e');
    c.fillStyle = floor; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(76,132,153,.10)'; c.lineWidth = 1;
    for (var x = 0; x <= W; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (var y = 0; y <= H; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.strokeStyle = 'rgba(64,167,177,.16)'; c.lineWidth = 2;
    for (var i = 0; i < 9; i += 1) {
      var cx = 80 + i * 137, cy = 120 + (i % 3) * 190;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 34, cy); c.lineTo(cx + 34, cy + 22); c.lineTo(cx + 58, cy + 22); c.stroke();
      c.fillStyle = 'rgba(88,230,245,.28)'; c.fillRect(cx + 55, cy + 19, 6, 6);
    }
    c.fillStyle = 'rgba(116,167,184,.18)'; c.font = '700 12px monospace'; c.textAlign = 'left';
    c.fillText('SECURE ZONE / ' + (map.id === 'classic' ? 'S-01' : 'DUAL-02'), 42, 122);
    c.fillText('SERVER ROOM', 1010, 625);
    map.paths.forEach(function (path) { drawPath(c, path); });
    map.decor.slice().sort(function (a, b) { return a.y - b.y; }).forEach(function (rack) { drawRack(c, rack); });
    map.paths.forEach(function (path, index) { drawPortal(c, 30, path.points[0][1], index === 0 ? '#58e6f5' : '#b18cff', index === 0 ? 'IN-A' : 'IN-B'); });
    drawCore(c, 1200, 515); return bg;
  }
  function getBackground(map) {
    if (!backgroundCache[map.id]) backgroundCache[map.id] = makeBackground(map);
    return backgroundCache[map.id];
  }

  function ensureAudio() {
    if (!audioCtx) {
      var AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function playSound(name) {
    if (state.muted || !audioCtx) return;
    var now = performance.now(), gaps = { laser: 55, missile: 90, hit: 70, explosion: 100, build: 80, emp: 200 };
    if (soundLast[name] && now - soundLast[name] < (gaps[name] || 35)) return;
    soundLast[name] = now;
    var settings = {
      laser: [740,.055,'square',.025,420], missile: [180,.12,'sawtooth',.035,90],
      hit: [180,.045,'triangle',.018,120], explosion: [105,.22,'sawtooth',.055,45],
      build: [420,.12,'sine',.05,690], upgrade: [520,.18,'sine',.05,900], sell: [330,.1,'triangle',.035,220],
      wave: [260,.22,'square',.035,520], emp: [90,.65,'sine',.09,40], leak: [130,.25,'sawtooth',.06,70],
      win: [440,.5,'sine',.06,880], lose: [180,.5,'sawtooth',.06,70], click: [480,.06,'sine',.025,580]
    };
    var s = settings[name] || settings.click, oscillator = audioCtx.createOscillator(), gain = audioCtx.createGain(), t = audioCtx.currentTime;
    oscillator.type = s[2]; oscillator.frequency.setValueAtTime(s[0], t);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, s[4]), t + s[1]);
    gain.gain.setValueAtTime(s[3], t); gain.gain.exponentialRampToValueAtTime(.0001, t + s[1]);
    oscillator.connect(gain); gain.connect(audioCtx.destination); oscillator.start(t); oscillator.stop(t + s[1]);
  }
  function showToast(text) {
    ui.toast.textContent = text; ui.toast.classList.remove('hidden');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () { ui.toast.classList.add('hidden'); }, 2200);
  }
  function showBanner(text) {
    ui.waveBanner.textContent = text; ui.waveBanner.classList.remove('hidden');
    if (bannerTimeout) clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(function () { ui.waveBanner.classList.add('hidden'); }, 1700);
  }

  function isBuildable(x, y) {
    if (x < 48 || x > 1232 || y < 120 || y > 600) return false;
    if (distanceToPaths(x, y, state.map) < 58) return false;
    for (var i = 0; i < state.map.decor.length; i += 1) {
      var rack = state.map.decor[i];
      if (Math.abs(x - rack.x) < rack.w / 2 + 32 && y > rack.y - rack.h - 35 && y < rack.y + 35) return false;
    }
    for (var j = 0; j < state.towers.length; j += 1) {
      if (distance(x, y, state.towers[j].x, state.towers[j].y) < 58) return false;
    }
    return true;
  }
  function getTowerAt(x, y) {
    var found = null, best = 34;
    state.towers.forEach(function (tower) {
      var d = distance(x, y, tower.x, tower.y - 10);
      if (d < best) { best = d; found = tower; }
    });
    return found;
  }
  function siemBonus(tower) {
    var total = 0;
    state.towers.forEach(function (other) {
      if (other.type !== 'siem' || distance(tower.x, tower.y, other.x, other.y) > TOWER_DEFS.siem.range) return;
      total += TOWER_DEFS.siem.buff * (1 + (other.level - 1) * .35);
    });
    return Math.min(.72, total);
  }
  function spawnEnemy(type, pathIndex) {
    var def = ENEMY_DEFS[type], path = state.map.paths[pathIndex % state.map.paths.length];
    var scale = type === 'boss' ? 1 + Math.max(0, state.wave - 5) * .12 : 1 + Math.max(0, state.wave - 1) * .10;
    var start = samplePath(path, 0), hp = def.hp * scale;
    state.enemies.push({
      type: type, path: path, progress: 0, x: start.x, y: start.y, angle: start.angle,
      hp: hp, maxHp: hp, speed: def.speed, armor: def.armor, reward: def.reward, leak: def.leak,
      radius: def.radius, color: def.color, boss: !!def.boss, stealth: !!def.stealth,
      revealed: !def.stealth, revealTimer: 0, freezeTimer: 0, slowTimer: 0, slowFactor: 1,
      flash: 0, dead: false, leaked: false, wobble: Math.random() * Math.PI * 2
    });
  }
  function waveComposition(wave) {
    var list = [], i;
    if (wave === 5 || wave === 10) {
      var heavy = wave === 10 ? 8 : 5, small = wave === 10 ? 10 : 6, stealth = wave === 10 ? 6 : 3;
      for (i = 0; i < small; i += 1) list.push('crawler');
      for (i = 0; i < heavy; i += 1) list.push('ransom');
      for (i = 0; i < stealth; i += 1) list.push('zero');
      list.push('boss');
    } else {
      var count = 4 + wave * 2;
      for (i = 0; i < count; i += 1) {
        if (wave >= 3 && i % 5 === 4) list.push('zero');
        else if (wave >= 2 && i % 4 === 3) list.push('ransom');
        else list.push('crawler');
      }
    }
    return list;
  }
  function startNextWave() {
    if (state.mode !== 'playing' || state.paused || state.helpOpen || state.wave >= 10) return;
    ensureAudio();
    if (!state.betweenWaves && state.wave > 0) {
      var earlyBonus = 60 + state.wave * 15;
      state.money += earlyBonus; state.totalEarned += earlyBonus;
      showToast('提前出兵獎勵 +$' + earlyBonus);
    }
    state.wave += 1;
    state.betweenWaves = false;
    var composition = waveComposition(state.wave);
    var interval = Math.max(.34, .88 - state.wave * .035);
    composition.forEach(function (type, index) {
      state.spawnQueue.push({ time: state.time + .35 + index * interval, type: type,
        pathIndex: state.map.paths.length > 1 ? index % state.map.paths.length : 0 });
    });
    state.spawnQueue.sort(function (a, b) { return a.time - b.time; });
    showBanner('第 ' + state.wave + ' 波 · 入侵警報'); playSound('wave');
    closeBuildMenu(); updateUI();
  }
  function addRing(x, y, maxR, duration, color, width) {
    state.effects.push({ kind: 'ring', x: x, y: y, maxR: maxR, age: 0, duration: duration, color: color, width: width || 2 });
  }
  function addText(x, y, text, color) {
    state.particles.push({ kind: 'text', x: x, y: y, vx: 0, vy: -24, age: 0, duration: .8, text: text, color: color || '#fff', size: 13 });
  }
  function burst(x, y, color, count) {
    count = count || 8;
    for (var i = 0; i < count; i += 1) {
      var angle = Math.random() * Math.PI * 2, speed = 25 + Math.random() * 85;
      state.particles.push({ kind: 'spark', x: x, y: y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        age: 0, duration: .25 + Math.random() * .3, color: color, size: 2 + Math.random() * 3 });
    }
    if (state.particles.length > 500) state.particles.splice(0, state.particles.length - 500);
  }
  function damageEnemy(enemy, amount, source) {
    if (!enemy || enemy.dead || state.mode !== 'playing') return;
    var actual = Math.max(1, amount * (source === 'emp' ? 1 : 1 - enemy.armor));
    enemy.hp -= actual; enemy.flash = .12;
    if (enemy.hp <= 0) {
      enemy.dead = true; state.kills += 1; state.money += enemy.reward; state.totalEarned += enemy.reward;
      addText(enemy.x, enemy.y - enemy.radius - 12, '+$' + enemy.reward, '#ffe08a');
      burst(enemy.x, enemy.y, enemy.color, enemy.boss ? 24 : 8);
      addRing(enemy.x, enemy.y, enemy.boss ? 65 : 25, .35, enemy.color, enemy.boss ? 4 : 2);
      playSound(enemy.boss ? 'explosion' : 'hit');
      if (enemy.boss) showBanner('APT 魔王已殲滅！');
    }
  }
  function findTarget(tower) {
    var range = TOWER_DEFS[tower.type].range, best = null, bestProgress = -1;
    state.enemies.forEach(function (enemy) {
      if (enemy.dead || !enemy.revealed || distance(tower.x, tower.y, enemy.x, enemy.y) > range) return;
      if (enemy.progress > bestProgress) { best = enemy; bestProgress = enemy.progress; }
    });
    return best;
  }
  function fireTower(tower, target) {
    var def = TOWER_DEFS[tower.type], levelScale = 1 + (tower.level - 1) * .35;
    var rate = def.rate * (1 + siemBonus(tower));
    tower.cooldown = 1 / rate;
    var muzzleX = tower.x + Math.cos(tower.angle) * 34, muzzleY = tower.y - 25 + Math.sin(tower.angle) * 34;
    if (tower.type === 'firewall') {
      var hitAny = false;
      state.enemies.forEach(function (enemy) {
        if (enemy.dead || !enemy.revealed || distance(tower.x, tower.y, enemy.x, enemy.y) > def.range) return;
        enemy.slowTimer = 1.25; enemy.slowFactor = def.slow; hitAny = true;
        damageEnemy(enemy, def.damage * levelScale, 'firewall');
      });
      if (hitAny) { addRing(tower.x, tower.y, def.range, .28, def.color, 3); playSound('laser'); }
      return;
    }
    if (!target || target.dead) { tower.cooldown = 0; return; }
    if (tower.type === 'waf') {
      var crit = Math.random() < def.crit;
      damageEnemy(target, def.damage * levelScale * (crit ? 2.2 : 1), 'waf');
      state.bullets.push({ kind: 'laser', x: muzzleX, y: muzzleY, px: muzzleX, py: muzzleY,
        tx: target.x, ty: target.y, speed: 1000, age: 0, duration: .18, color: crit ? '#fff3a6' : def.color });
      if (crit) addText(target.x, target.y - 35, 'CRIT!', '#fff3a6');
      addRing(target.x, target.y, 16, .16, def.color, 2); playSound('laser');
    } else if (tower.type === 'edr') {
      var tx = target.x, ty = target.y;
      state.enemies.forEach(function (enemy) {
        if (enemy.dead) return;
        var d = distance(tx, ty, enemy.x, enemy.y);
        if (d <= def.aoe) damageEnemy(enemy, def.damage * levelScale * (1 - d / def.aoe * .3), 'edr');
      });
      state.bullets.push({ kind: 'missile', x: muzzleX, y: muzzleY, px: muzzleX, py: muzzleY,
        tx: tx, ty: ty, speed: 480, age: 0, duration: .55, color: def.color, angle: tower.angle });
      addRing(tx, ty, def.aoe, .38, def.color, 4); burst(tx, ty, '#ffbf69', 10); playSound('missile');
    }
  }
  function updateSpawnQueue() {
    while (state.spawnQueue.length && state.spawnQueue[0].time <= state.time) {
      var item = state.spawnQueue.shift(); spawnEnemy(item.type, item.pathIndex);
    }
  }
  function updateEnemies(dt) {
    for (var i = 0; i < state.enemies.length; i += 1) {
      var e = state.enemies[i];
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      if (e.stealth) {
        if (e.revealTimer > 0) { e.revealTimer -= dt; e.revealed = true; }
        else e.revealed = false;
      } else e.revealed = true;
      if (e.slowTimer > 0) { e.slowTimer -= dt; } else e.slowFactor = 1;
      if (e.freezeTimer > 0) { e.freezeTimer -= dt; continue; }
      e.progress += e.speed * e.slowFactor * dt;
      if (e.progress >= e.path.length) {
        e.dead = true; e.leaked = true; state.lives -= e.leak; state.leaked += 1;
        addText(1200, 480, '-' + e.leak + ' 防線', '#ff6e78'); burst(1200, 510, '#ff6e78', 12);
        playSound('leak');
        if (state.lives <= 0) { state.lives = 0; finishGame(false); return; }
        continue;
      }
      var p = samplePath(e.path, e.progress); e.x = p.x; e.y = p.y; e.angle = p.angle;
    }
  }
  function updateTowers(dt) {
    state.towers.forEach(function (tower) {
      var def = TOWER_DEFS[tower.type];
      if (tower.type === 'siem') {
        tower.angle += dt * .9;
        state.enemies.forEach(function (enemy) {
          if (!enemy.stealth || enemy.dead || distance(tower.x, tower.y, enemy.x, enemy.y) > def.range) return;
          enemy.revealed = true; enemy.revealTimer = .45;
        });
        return;
      }
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      var target = tower.type === 'firewall' ? null : findTarget(tower);
      if (tower.type === 'firewall') {
        var any = false;
        state.enemies.forEach(function (enemy) {
          if (!enemy.dead && enemy.revealed && distance(tower.x, tower.y, enemy.x, enemy.y) <= def.range) {
            enemy.slowTimer = 1.25; enemy.slowFactor = def.slow; any = true;
          }
        });
        if (any && tower.cooldown <= 0) fireTower(tower, null);
        if (!any) tower.cooldown = 0;
        tower.angle += dt * .35;
        return;
      }
      if (!target) { tower.cooldown = 0; return; }
      var desired = Math.atan2(target.y - (tower.y - 25), target.x - tower.x);
      tower.angle = turnToward(tower.angle, desired, dt * 8);
      if (tower.cooldown <= 0 && Math.abs(angleDifference(tower.angle, desired)) < .35) fireTower(tower, target);
    });
  }
  function updateBullets(dt) {
    state.bullets.forEach(function (b) {
      b.age += dt; b.px = b.x; b.py = b.y;
      var d = distance(b.x, b.y, b.tx, b.ty), step = b.speed * dt;
      if (d <= step || d < 3) { b.x = b.tx; b.y = b.ty; }
      else { b.x += (b.tx - b.x) / d * step; b.y += (b.ty - b.y) / d * step; }
      if (b.kind === 'missile') b.angle = Math.atan2(b.ty - b.py, b.tx - b.px);
    });
    state.bullets = state.bullets.filter(function (b) { return b.age < b.duration && distance(b.x, b.y, b.tx, b.ty) > 2; });
  }
  function updateParticles(dt) {
    state.particles.forEach(function (p) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.kind === 'spark' ? 45 * dt : 0; });
    state.particles = state.particles.filter(function (p) { return p.age < p.duration; });
    state.effects.forEach(function (e) { e.age += dt; });
    state.effects = state.effects.filter(function (e) { return e.age < e.duration; });
  }
  function checkWaveClear() {
    if (state.mode !== 'playing' || state.enemies.length || state.spawnQueue.length || state.wave <= state.clearedWave) return;
    for (var w = state.clearedWave + 1; w <= state.wave; w += 1) {
      var bonus = 70 + w * 20; state.money += bonus; state.totalEarned += bonus;
    }
    state.clearedWave = state.wave; state.betweenWaves = true;
    if (state.wave >= 10) { finishGame(true); return; }
    showBanner('第 ' + state.wave + ' 波已清除 · 波次獎勵發放'); playSound('upgrade');
  }
  function finishGame(won) {
    if (state.mode !== 'playing') return;
    state.mode = won ? 'won' : 'lost'; state.paused = false; state.empTargeting = false;
    closeBuildMenu();
    ui.resultEyebrow.textContent = won ? 'DEFENSE COMPLETE' : 'DEFENSE FAILED';
    ui.resultTitle.textContent = won ? '機房已守住！' : '防線崩潰';
    ui.resultStats.innerHTML = '<div>抵達波次 <strong>' + state.wave + ' / 10</strong></div>' +
      '<div>擊殺 <strong>' + state.kills + '</strong></div><div>剩餘防線 <strong>' + state.lives + '</strong></div>' +
      '<div>累積收入 <strong>$' + state.totalEarned + '</strong></div>';
    ui.gameOver.classList.remove('hidden'); playSound(won ? 'win' : 'lose'); updateUI();
  }
  function castEMP(x, y) {
    if (state.mode !== 'playing' || state.paused || state.helpOpen || state.empCooldown > 0) return;
    state.empCooldown = 18; state.empTargeting = false; state.empFlash = 1;
    state.enemies.forEach(function (enemy) {
      if (enemy.dead) return;
      enemy.freezeTimer = Math.max(enemy.freezeTimer, 3);
      if (distance(x, y, enemy.x, enemy.y) <= 175) damageEnemy(enemy, 145, 'emp');
    });
    addRing(x, y, 175, 1.1, '#78dfff', 6); addRing(x, y, 260, 1.35, '#b18cff', 2);
    burst(x, y, '#b8f6ff', 22); playSound('emp'); showBanner('EMP 啟動 · 全場凍結 3 秒'); updateUI();
  }
  function update(dt) {
    state.time += dt; state.empCooldown = Math.max(0, state.empCooldown - dt);
    state.empFlash = Math.max(0, state.empFlash - dt * 2.5);
    updateSpawnQueue(); updateEnemies(dt);
    if (state.mode !== 'playing') return;
    updateTowers(dt); updateBullets(dt); updateParticles(dt);
    state.enemies = state.enemies.filter(function (enemy) { return !enemy.dead; });
    checkWaveClear();
  }

  function displayWave() {
    if (state.betweenWaves) return Math.min(10, state.wave + 1);
    return Math.max(1, state.wave);
  }
  function updateUI() {
    ui.waveLabel.textContent = displayWave() + ' / 10';
    ui.moneyLabel.textContent = '$' + Math.floor(state.money);
    ui.livesLabel.textContent = state.lives;
    ui.speedBtn.textContent = '速度 ' + state.speed + '×';
    ui.pauseBtn.textContent = state.paused ? '繼續' : '暫停';
    ui.muteBtn.textContent = state.muted ? '開啟音效' : '靜音';
    ui.mapName.textContent = state.map ? state.map.name : '尚未選擇地圖';
    var active = state.mode === 'playing' && !state.paused && !state.helpOpen;
    if (state.wave >= 10 && !state.betweenWaves) {
      ui.startWaveBtn.textContent = '第 10 波進行中'; ui.startWaveBtn.disabled = true;
    } else if (state.betweenWaves) {
      ui.startWaveBtn.textContent = '開始第 ' + Math.min(10, state.wave + 1) + ' 波';
      ui.startWaveBtn.disabled = !active || state.wave >= 10;
    } else {
      var bonus = 60 + state.wave * 15;
      ui.startWaveBtn.textContent = '提前出兵第 ' + (state.wave + 1) + ' 波 · +$' + bonus;
      ui.startWaveBtn.disabled = !active || state.wave >= 10;
    }
    ui.waveTip.textContent = state.betweenWaves ? '可先布塔，再手動開始波次' : '敵軍進入中 · 提前出兵可獲額外資金';
    ui.empBtn.disabled = !active || state.empCooldown > 0;
    ui.empBtn.classList.toggle('targeting', state.empTargeting);
    ui.empCooldown.textContent = state.empTargeting ? '點擊地面釋放' : (state.empCooldown > 0 ? '冷卻 ' + Math.ceil(state.empCooldown) + ' 秒' : 'EMP 就緒');
    ui.empHint.textContent = state.empTargeting ? '凍結全場，點擊區域造成 145 傷害' : '全場凍結 3 秒，中心範圍額外傷害';
    updateBuildButtons(); refreshTowerPanel();
  }
  function closeBuildMenu() {
    ui.buildMenu.classList.add('hidden'); state.selectedTower = null; state.pendingBuild = null;
  }
  function openBuildMenu(x, y, tower) {
    if (state.mode !== 'playing' || state.paused || state.helpOpen) return;
    state.empTargeting = false; state.selectedTower = tower || null; state.pendingBuild = tower ? null : { x: x, y: y };
    ui.buildMenu.classList.remove('hidden');
    if (tower) {
      ui.buildTitle.textContent = TOWER_DEFS[tower.type].name;
      ui.buildOptions.classList.add('hidden'); ui.towerDetails.classList.remove('hidden'); refreshTowerPanel();
    } else {
      ui.buildTitle.textContent = '建造防禦塔';
      ui.buildOptions.classList.remove('hidden'); ui.towerDetails.classList.add('hidden'); updateBuildButtons();
    }
    updateUI();
  }
  function updateBuildButtons() {
    buildButtons.forEach(function (button) {
      var def = TOWER_DEFS[button.getAttribute('data-tower')];
      button.disabled = !state.pendingBuild || state.mode !== 'playing' || state.paused || state.helpOpen || !def || state.money < def.cost;
    });
  }
  function refreshTowerPanel() {
    var tower = state.selectedTower;
    if (!tower || ui.towerDetails.classList.contains('hidden')) return;
    var def = TOWER_DEFS[tower.type], cost = Math.round(def.cost * (.55 + tower.level * .25));
    ui.towerLevel.textContent = '等級 ' + tower.level + ' / 3';
    var stats = '射程 ' + def.range + '　攻速 ' + (def.rate * (1 + siemBonus(tower))).toFixed(2) + ' /秒';
    if (tower.type === 'firewall') stats += '<br>傷害 ' + Math.round(def.damage * (1 + (tower.level - 1) * .35)) + '　減速至 ' + Math.round(def.slow * 100) + '%';
    if (tower.type === 'waf') stats += '<br>單體傷害 ' + Math.round(def.damage * (1 + (tower.level - 1) * .35)) + '　暴擊 ' + Math.round(def.crit * 100) + '%';
    if (tower.type === 'edr') stats += '<br>區域傷害 ' + Math.round(def.damage * (1 + (tower.level - 1) * .35)) + '　範圍 ' + def.aoe;
    if (tower.type === 'siem') stats += '<br>偵測隱形怪　攻速增益 +' + Math.round((def.buff * (1 + (tower.level - 1) * .35)) * 100) + '%';
    ui.towerStats.innerHTML = stats;
    ui.upgradeTowerBtn.textContent = tower.level >= 3 ? '已達最高等級' : '升級 · $' + cost;
    ui.upgradeTowerBtn.disabled = tower.level >= 3 || state.money < cost || state.mode !== 'playing';
    ui.sellTowerBtn.textContent = '拆除回收 $' + Math.floor(tower.invested * .65);
    ui.sellTowerBtn.disabled = state.mode !== 'playing';
  }
  function buildTower(type) {
    var def = TOWER_DEFS[type], p = state.pendingBuild;
    if (!def || !p || state.mode !== 'playing' || state.paused || state.helpOpen) return;
    if (!isBuildable(p.x, p.y)) { showToast('此位置無法建塔，請遠離通道'); return; }
    if (state.money < def.cost) { showToast('資金不足'); return; }
    var tower = { type: type, x: p.x, y: p.y, level: 1, angle: -Math.PI / 2, cooldown: 0, invested: def.cost };
    state.towers.push(tower); state.money -= def.cost; state.pendingBuild = null; state.selectedTower = tower;
    ui.buildOptions.classList.add('hidden'); ui.towerDetails.classList.remove('hidden');
    addRing(tower.x, tower.y, 42, .4, def.color, 3); playSound('build'); showToast(def.name + ' 已部署');
    refreshTowerPanel(); updateUI();
  }
  function upgradeSelectedTower() {
    var tower = state.selectedTower;
    if (!tower || state.mode !== 'playing') return;
    if (tower.level >= 3) { showToast('已達最高等級'); return; }
    var def = TOWER_DEFS[tower.type], cost = Math.round(def.cost * (.55 + tower.level * .25));
    if (state.money < cost) { showToast('資金不足'); return; }
    state.money -= cost; tower.invested += cost; tower.level += 1; tower.cooldown = 0;
    addRing(tower.x, tower.y, 50, .45, def.light, 3); playSound('upgrade'); refreshTowerPanel(); updateUI();
  }
  function sellSelectedTower() {
    var tower = state.selectedTower;
    if (!tower || state.mode !== 'playing') return;
    var refund = Math.floor(tower.invested * .65);
    state.towers.splice(state.towers.indexOf(tower), 1); state.money += refund;
    addText(tower.x, tower.y - 30, '+$' + refund, '#ffe08a'); playSound('sell'); closeBuildMenu(); updateUI(); showToast('拆除回收 $' + refund);
  }

  function drawRangeCircle(x, y, radius, color) {
    ctx.save(); ctx.setLineDash([8, 8]); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(color, .75);
    ctx.fillStyle = rgba(color, .055); ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function drawTowerBase(c, tower) {
    var def = TOWER_DEFS[tower.type];
    ellipse(c, 4, 13, 31, 12, 'rgba(0,0,0,.38)');
    polygon(c, [[-27,-2],[20,-12],[29,1],[-18,12]], def.dark, def.color, 1.5);
    polygon(c, [[-18,12],[29,1],[29,13],[-18,24]], '#0b1c29', def.dark, 1.5);
    polygon(c, [[-27,-2],[-18,12],[-18,24],[-27,10]], '#102a37', def.dark, 1.5);
    ellipse(c, -1, -4, 26, 11, def.color, def.light, 1.5);
    ellipse(c, -1, -6, 18, 7, def.dark, rgba(def.light, .65), 1);
    for (var i = 0; i < tower.level; i += 1) {
      ellipse(c, -12 + i * 12, 8, 3.5, 2.5, i < tower.level ? def.light : '#29404c');
    }
  }
  function drawTower(c, tower) {
    var def = TOWER_DEFS[tower.type];
    c.save(); c.translate(tower.x, tower.y);
    if (tower.ghost) c.globalAlpha = .48;
    drawTowerBase(c, tower);
    c.save(); c.translate(0, -23);
    if (tower.type === 'siem') {
      roundedRect(c, -5, -19, 10, 25, 3); c.fillStyle = def.dark; c.fill(); c.strokeStyle = def.light; c.lineWidth = 1; c.stroke();
      c.save(); c.translate(0, -24); c.rotate(tower.angle);
      ellipse(c, 0, 0, 22, 9, def.dark, def.light, 2);
      ellipse(c, 0, -2, 14, 5, rgba(def.color, .35), def.color, 1);
      c.strokeStyle = def.light; c.lineWidth = 2; c.beginPath(); c.moveTo(-16, 0); c.lineTo(16, 0); c.stroke();
      ellipse(c, 17, 0, 4, 4, def.light); c.restore();
      ellipse(c, 0, -25, 4, 4, def.light);
    } else {
      c.rotate(tower.angle);
      if (tower.type === 'firewall') {
        for (var i = 0; i < 3; i += 1) {
          c.save(); c.rotate(i * Math.PI * 2 / 3);
          polygon(c, [[-6,-8],[6,-8],[9,-32],[-9,-32]], def.dark, def.light, 1.5);
          c.fillStyle = def.color; c.fillRect(-2, -29, 4, 17); c.restore();
        }
        ellipse(c, 0, 0, 13, 13, def.dark, def.light, 2); ellipse(c, 0, 0, 6, 6, def.color);
      } else if (tower.type === 'waf') {
        roundedRect(c, -14, -12, 28, 24, 6); c.fillStyle = def.dark; c.fill(); c.strokeStyle = def.light; c.lineWidth = 2; c.stroke();
        roundedRect(c, 5, -7, 43, 14, 4); c.fillStyle = def.color; c.fill(); c.strokeStyle = def.dark; c.lineWidth = 1.5; c.stroke();
        c.fillStyle = def.light; c.fillRect(29, -4, 20, 3); c.fillRect(29, 2, 13, 2);
        polygon(c, [[-11,-15],[-2,-22],[7,-15]], def.color, def.light, 1);
        ellipse(c, 3, 0, 8, 8, '#0c3545', def.light, 1.5); ellipse(c, 3, 0, 3, 3, def.light);
      } else if (tower.type === 'edr') {
        roundedRect(c, -17, -15, 32, 30, 6); c.fillStyle = def.dark; c.fill(); c.strokeStyle = def.light; c.lineWidth = 2; c.stroke();
        roundedRect(c, 4, -13, 38, 10, 4); c.fillStyle = def.color; c.fill(); c.strokeStyle = def.dark; c.stroke();
        roundedRect(c, 4, 3, 38, 10, 4); c.fillStyle = def.color; c.fill(); c.strokeStyle = def.dark; c.stroke();
        c.fillStyle = '#2a1c25'; c.fillRect(34, -10, 8, 4); c.fillRect(34, 6, 8, 4);
        polygon(c, [[-14,-17],[-5,-25],[5,-17]], '#ffcb85', def.light, 1);
        ellipse(c, -5, 0, 6, 6, '#351f2a', def.light, 1);
      }
      c.restore();
    }
    c.restore(); c.restore();
  }
  function drawHealthBar(enemy) {
    if (!enemy.revealed || enemy.dead) return;
    var width = enemy.boss ? 76 : 36, x = enemy.x - width / 2, y = enemy.y - (enemy.boss ? 66 : 37);
    roundedRect(ctx, x - 2, y - 2, width + 4, 10, 3); ctx.fillStyle = 'rgba(2,8,15,.88)'; ctx.fill();
    ctx.fillStyle = '#371d29'; ctx.fillRect(x, y, width, 6);
    ctx.fillStyle = enemy.hp / enemy.maxHp > .35 ? '#65e6b0' : '#ff6470'; ctx.fillRect(x, y, width * clamp(enemy.hp / enemy.maxHp, 0, 1), 6);
    ctx.strokeStyle = 'rgba(210,250,255,.45)'; ctx.lineWidth = 1; ctx.strokeRect(x - 1, y - 1, width + 2, 8);
    if (enemy.boss) { ctx.fillStyle = '#ffb0a9'; ctx.font = '700 10px monospace'; ctx.textAlign = 'center'; ctx.fillText('APT', enemy.x, y - 7); }
  }
  function drawEnemy(c, enemy) {
    if (enemy.dead) return;
    var body = enemy.flash > 0 ? '#ffffff' : enemy.color, dark = enemy.flash > 0 ? '#ffffff' : '#293442';
    c.save(); c.globalAlpha = enemy.revealed ? 1 : .16;
    if (enemy.boss && enemy.revealed) drawGlow(c, enemy.x, enemy.y - 12, enemy.radius * 2.2, enemy.color, .22);
    ellipse(c, enemy.x + 3, enemy.y + 10, enemy.radius * 1.15, enemy.radius * .43, 'rgba(0,0,0,.4)');
    c.translate(enemy.x, enemy.y); c.rotate(enemy.angle);
    if (enemy.type === 'crawler') {
      c.strokeStyle = dark; c.lineWidth = 3; c.lineCap = 'round';
      for (var i = -1; i <= 1; i += 1) {
        c.beginPath(); c.moveTo(i * 7 - 2, 5); c.lineTo(i * 8 - 7, 14); c.lineTo(i * 8 - 14, 10); c.stroke();
        c.beginPath(); c.moveTo(i * 7 - 2, -5); c.lineTo(i * 8 - 7, -14); c.lineTo(i * 8 - 14, -10); c.stroke();
      }
      ellipse(c, 0, 0, 16, 10, body, dark, 2); ellipse(c, 10, -1, 8, 7, body, dark, 1.5);
      c.fillStyle = '#d9ff9b'; c.fillRect(12, -4, 3, 3); c.fillRect(12, 2, 3, 3);
      c.strokeStyle = rgba(body, .8); c.lineWidth = 1; c.beginPath(); c.moveTo(-12, -7); c.lineTo(-18, -13); c.stroke();
    } else if (enemy.type === 'ransom') {
      c.strokeStyle = dark; c.lineWidth = 4; c.lineCap = 'round';
      for (var j = -1; j <= 1; j += 2) {
        c.beginPath(); c.moveTo(-8, j * 8); c.lineTo(-16, j * 15); c.lineTo(-23, j * 12); c.stroke();
        c.beginPath(); c.moveTo(8, j * 8); c.lineTo(15, j * 15); c.lineTo(22, j * 12); c.stroke();
      }
      roundedRect(c, -15, -12, 30, 24, 5); c.fillStyle = body; c.fill(); c.strokeStyle = dark; c.lineWidth = 2; c.stroke();
      polygon(c, [[-15,-12],[-5,-19],[17,-14],[15,-12]], '#ffb08b', dark, 1);
      roundedRect(c, 5, -8, 17, 16, 3); c.fillStyle = '#6e3540'; c.fill(); c.strokeStyle = '#ffc07d'; c.lineWidth = 1; c.stroke();
      c.fillStyle = '#fff0a6'; c.fillRect(14, -4, 4, 3); c.fillStyle = '#ff5964'; c.fillRect(-8, -3, 8, 6);
    } else if (enemy.type === 'zero') {
      polygon(c, [[-17,10],[-12,-9],[-3,-17],[10,-13],[18,2],[10,13],[-4,16]], body, dark, 2);
      polygon(c, [[-10,-7],[-2,-15],[8,-10],[12,2],[2,7],[-8,4]], '#392c62', rgba(body, .8), 1);
      c.fillStyle = enemy.revealed ? '#d9ffff' : '#8c79bd'; c.fillRect(3, -5, 5, 3); c.fillRect(3, 2, 5, 3);
      c.strokeStyle = rgba(body, .65); c.lineWidth = 1; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(-15, 12); c.lineTo(-23, 18); c.stroke(); c.setLineDash([]);
    } else if (enemy.type === 'boss') {
      polygon(c, [[-28,17],[-35,-7],[-22,-29],[-5,-36],[18,-28],[34,-9],[29,18],[8,30],[-12,28]], body, dark, 3);
      polygon(c, [[-22,-29],[-5,-36],[18,-28],[9,-17],[-12,-17]], '#ff9a80', dark, 2);
      polygon(c, [[-28,17],[-12,28],[8,30],[18,9],[-15,7]], '#7c2938', dark, 2);
      polygon(c, [[-35,-7],[-22,-29],[-12,-17],[-15,7],[-28,17]], '#9e354b', dark, 2);
      c.fillStyle = '#351b2b'; c.fillRect(12, -17, 23, 9); c.fillRect(12, 8, 23, 9);
      c.fillStyle = '#ffd27a'; c.fillRect(30, -15, 9, 3); c.fillRect(30, 10, 9, 3);
      ellipse(c, -3, 1, 12, 12, '#4c1d35', '#ffd27a', 2); ellipse(c, -3, 1, 6, 6, '#ff5964');
      c.fillStyle = '#fff0b0'; c.fillRect(17, -9, 5, 4); c.fillRect(17, 3, 5, 4);
    }
    c.restore();
    if (enemy.freezeTimer > 0) {
      ctx.save(); ctx.strokeStyle = 'rgba(170,240,255,.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius + 8, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (enemy.slowTimer > 0 && enemy.slowFactor < 1) {
      ctx.save(); ctx.strokeStyle = 'rgba(120,223,255,.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(enemy.x, enemy.y, enemy.radius + 6, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    drawHealthBar(enemy);
  }
  function drawBullets(c) {
    state.bullets.forEach(function (b) {
      c.save();
      if (b.kind === 'laser') {
        c.strokeStyle = rgba(b.color, .22); c.lineWidth = 8; c.beginPath(); c.moveTo(b.px, b.py); c.lineTo(b.x, b.y); c.stroke();
        c.strokeStyle = b.color; c.lineWidth = 2; c.stroke(); drawGlow(c, b.x, b.y, 16, b.color, .75);
      } else {
        c.translate(b.x, b.y); c.rotate(b.angle);
        polygon(c, [[13,0],[3,-6],[-12,-5],[-17,0],[-12,5],[3,6]], b.color, '#ffe0bd', 1);
        polygon(c, [[-15,-3],[-25,0],[-15,3]], '#ffcf70'); drawGlow(c, 0, 0, 17, b.color, .35);
      }
      c.restore();
    });
  }
  function drawParticles(c) {
    state.particles.forEach(function (p) {
      var alpha = 1 - p.age / p.duration; c.save(); c.globalAlpha = clamp(alpha, 0, 1);
      if (p.kind === 'text') {
        c.fillStyle = p.color; c.font = '700 ' + p.size + 'px monospace'; c.textAlign = 'center'; c.fillText(p.text, p.x, p.y);
      } else {
        c.strokeStyle = p.color; c.lineWidth = p.size; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y);
        c.lineTo(p.x - p.vx * .045, p.y - p.vy * .045); c.stroke();
      }
      c.restore();
    });
  }
  function drawEffects(c) {
    state.effects.forEach(function (e) {
      var progress = e.age / e.duration; c.save(); c.globalAlpha = 1 - progress;
      c.strokeStyle = e.color; c.lineWidth = e.width; c.beginPath(); c.arc(e.x, e.y, e.maxR * progress, 0, Math.PI * 2); c.stroke(); c.restore();
    });
  }
  function drawHover() {
    if (state.mode !== 'playing' || state.paused || state.helpOpen) return;
    if (state.empTargeting && state.hover.inside) {
      drawRangeCircle(state.hover.x, state.hover.y, 175, '#78dfff');
      ctx.save(); ctx.strokeStyle = '#d5f8ff'; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(state.hover.x - 12, state.hover.y); ctx.lineTo(state.hover.x + 12, state.hover.y);
      ctx.moveTo(state.hover.x, state.hover.y - 12); ctx.lineTo(state.hover.x, state.hover.y + 12); ctx.stroke(); ctx.restore();
    }
    if (state.pendingBuild) {
      var valid = isBuildable(state.pendingBuild.x, state.pendingBuild.y);
      drawRangeCircle(state.pendingBuild.x, state.pendingBuild.y, 30, valid ? '#78dfff' : '#ff6470');
      drawTower(ctx, { type: 'waf', x: state.pendingBuild.x, y: state.pendingBuild.y, level: 1, angle: -Math.PI / 2, ghost: true });
    } else if (state.hover.inside) {
      var x = state.hover.x, y = state.hover.y; ctx.save(); ctx.strokeStyle = 'rgba(120,223,255,.65)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y);
      ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 9); ctx.stroke(); ctx.restore();
    }
  }
  function render() {
    ctx.drawImage(getBackground(state.map), 0, 0);
    if (state.selectedTower) {
      var selected = state.selectedTower; drawRangeCircle(selected.x, selected.y, TOWER_DEFS[selected.type].range, TOWER_DEFS[selected.type].color);
    }
    drawEffects(ctx);
    var drawables = state.towers.slice().concat(state.enemies);
    drawables.sort(function (a, b) { return a.y - b.y; });
    drawables.forEach(function (item) {
      if (item.dead) return;
      if (item.path) drawEnemy(ctx, item); else drawTower(ctx, item);
    });
    drawBullets(ctx); drawParticles(ctx);
    if (state.empFlash > 0) { ctx.fillStyle = 'rgba(170,240,255,' + (state.empFlash * .18) + ')'; ctx.fillRect(0, 0, W, H); }
    drawHover();
  }

  function canvasPoint(event) {
    var rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
  }
  function togglePause() {
    if (state.mode !== 'playing' || state.helpOpen) return;
    state.paused = !state.paused; state.empTargeting = false; playSound('click'); updateUI();
  }
  function toggleMute() {
    state.muted = !state.muted; if (!state.muted) ensureAudio(); updateUI(); playSound('click');
  }
  function toggleHelp() {
    state.helpOpen = !state.helpOpen; state.empTargeting = false; closeBuildMenu();
    ui.helpPanel.classList.toggle('hidden', !state.helpOpen); updateUI(); playSound('click');
  }
  function startGame(mapId) {
    ensureAudio();
    state.mapId = mapId; state.map = createMap(mapId);
    state.mode = 'playing'; state.paused = false; state.helpOpen = false; state.speed = 1;
    state.money = 1500; state.lives = 20; state.wave = 0; state.clearedWave = 0; state.betweenWaves = true;
    state.time = 0; state.kills = 0; state.leaked = 0; state.totalEarned = 1500;
    state.enemies = []; state.towers = []; state.bullets = []; state.particles = []; state.effects = []; state.spawnQueue = [];
    state.selectedTower = null; state.pendingBuild = null; state.empCooldown = 0; state.empTargeting = false; state.empFlash = 0;
    ui.mapSelect.classList.add('hidden'); ui.gameOver.classList.add('hidden'); ui.helpPanel.classList.add('hidden'); ui.buildMenu.classList.add('hidden');
    showBanner(mapId === 'dual' ? '雙入口地圖 · 合流防線啟動' : '經典 S 型地圖 · 防線啟動'); updateUI(); playSound('start');
  }
  function returnToMenu() {
    state.mode = 'menu'; state.paused = false; state.helpOpen = false; state.empTargeting = false;
    state.enemies = []; state.towers = []; state.bullets = []; state.particles = []; state.effects = []; state.spawnQueue = [];
    state.map = createMap('classic'); state.mapId = 'classic';
    ui.mapSelect.classList.remove('hidden'); ui.gameOver.classList.add('hidden'); ui.helpPanel.classList.add('hidden'); ui.buildMenu.classList.add('hidden');
    state.selectedTower = null; state.pendingBuild = null; updateUI();
  }
  canvas.addEventListener('pointermove', function (event) {
    var p = canvasPoint(event); state.hover.x = p.x; state.hover.y = p.y; state.hover.inside = true;
  });
  canvas.addEventListener('pointerleave', function () { state.hover.inside = false; });
  canvas.addEventListener('pointerdown', function (event) {
    ensureAudio(); var p = canvasPoint(event); state.hover.x = p.x; state.hover.y = p.y; state.hover.inside = true;
    if (state.mode !== 'playing' || state.paused || state.helpOpen) return;
    if (state.empTargeting) { castEMP(p.x, p.y); return; }
    var tower = getTowerAt(p.x, p.y);
    if (tower) { openBuildMenu(p.x, p.y, tower); return; }
    if (isBuildable(p.x, p.y)) { openBuildMenu(p.x, p.y, null); return; }
    showToast('請選擇通道旁的空地'); playSound('click');
  });
  ui.startWaveBtn.addEventListener('click', startNextWave);
  ui.speedBtn.addEventListener('click', function () {
    if (state.mode !== 'playing') return;
    state.speed = state.speed === 1 ? 2 : 1; ensureAudio(); playSound('click'); updateUI();
  });
  ui.pauseBtn.addEventListener('click', togglePause);
  ui.muteBtn.addEventListener('click', toggleMute);
  ui.helpBtn.addEventListener('click', toggleHelp);
  ui.closeHelpBtn.addEventListener('click', toggleHelp);
  ui.closeBuildBtn.addEventListener('click', function () { closeBuildMenu(); updateUI(); playSound('click'); });
  ui.upgradeTowerBtn.addEventListener('click', upgradeSelectedTower);
  ui.sellTowerBtn.addEventListener('click', sellSelectedTower);
  buildButtons.forEach(function (button) {
    button.addEventListener('click', function () { buildTower(button.getAttribute('data-tower')); });
  });
  ui.empBtn.addEventListener('click', function () {
    if (state.mode !== 'playing' || state.paused || state.helpOpen || state.empCooldown > 0) return;
    ensureAudio();
    var nextTargeting = !state.empTargeting;
    closeBuildMenu(); state.empTargeting = nextTargeting;
    updateUI(); playSound('click');
  });
  ui.classicMapBtn.addEventListener('click', function () { startGame('classic'); });
  ui.dualMapBtn.addEventListener('click', function () { startGame('dual'); });
  ui.restartBtn.addEventListener('click', function () { startGame(state.mapId || 'classic'); });
  ui.menuBtn.addEventListener('click', returnToMenu);
  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      if (state.helpOpen) toggleHelp();
      else if (!ui.buildMenu.classList.contains('hidden')) { closeBuildMenu(); updateUI(); }
      else if (state.empTargeting) { state.empTargeting = false; updateUI(); }
      return;
    }
    if (event.target && event.target.tagName === 'BUTTON') return;
    if (event.code === 'Space' && state.mode === 'playing' && !state.helpOpen) { event.preventDefault(); togglePause(); }
    if (event.key === 'm' || event.key === 'M') toggleMute();
    if (event.key === '1' && state.mode === 'playing') startNextWave();
  });
  var lastFrame = 0, uiTimer = 0;
  function frame(now) {
    var realDt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0; lastFrame = now;
    if (state.mode === 'playing' && !state.paused && !state.helpOpen) update(realDt * state.speed);
    uiTimer += realDt; if (uiTimer >= .1) { uiTimer = 0; updateUI(); }
    render(); requestAnimationFrame(frame);
  }
  state.map = createMap('classic'); updateUI(); requestAnimationFrame(frame);
})();
