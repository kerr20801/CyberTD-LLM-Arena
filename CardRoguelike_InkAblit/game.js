/* Shadow Spire — 10層進階挑戰版（雙階段BOSS・多段連擊・詛咒狀態牌・營火鍛造/黑市・22張卡・8遺物） */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- Web Audio 合成音效 ---------- */
  let audioCtx = null;
  let muted = false;
  function tone(freq, dur, type = 'triangle', vol = 0.06, slideTo = null) {
    if (muted) return;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }
  const sfx = {
    atk: () => tone(380, 0.11, 'sawtooth', 0.055, 110),
    heavy: () => tone(240, 0.18, 'sawtooth', 0.07, 65),
    blk: () => tone(520, 0.12, 'triangle', 0.06, 780),
    skill: () => tone(640, 0.11, 'sine', 0.05, 880),
    curse: () => tone(190, 0.22, 'square', 0.05, 95),
    hurt: () => tone(150, 0.16, 'sawtooth', 0.075, 55),
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'triangle', 0.06), i * 70)),
  };

  /* ---------- 專屬 SVG 精靈圖 ---------- */
  const SVG_HERO = `
    <svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="34" ry="8" fill="rgba(0,0,0,0.45)"/>
      <path d="M36 52 Q22 80 28 102 L54 96 L64 88 Z" fill="#1d4ed8" stroke="#0b1120" stroke-width="3"/>
      <rect x="44" y="54" width="32" height="36" rx="10" fill="#1e3a8a" stroke="#0b1120" stroke-width="3"/>
      <rect x="46" y="74" width="28" height="5" fill="#facc15"/>
      <circle cx="60" cy="36" r="18" fill="#cbd5e1" stroke="#0b1120" stroke-width="3"/>
      <path d="M56 18 Q44 6 38 22 Q50 20 62 18 Z" fill="#38bdf8" stroke="#0b1120" stroke-width="2.5"/>
      <rect x="48" y="31" width="24" height="9" rx="3" fill="#0b1120"/>
      <rect x="52" y="34" width="6" height="3.5" fill="#38bdf8"/>
      <rect x="63" y="34" width="6" height="3.5" fill="#38bdf8"/>
      <g transform="translate(86,62) rotate(-25)">
        <polygon points="-4,0 -4,-34 0,-44 4,-34 4,0" fill="#7dd3fc" stroke="#0b1120" stroke-width="2.5"/>
        <rect x="-10" y="-2" width="20" height="5" rx="2" fill="#facc15" stroke="#0b1120" stroke-width="2"/>
        <rect x="-2.5" y="3" width="5" height="10" fill="#78350f" stroke="#0b1120" stroke-width="2"/>
      </g>
    </svg>`;

  const ENEMY_SVGS = {
    imp: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="30" ry="7" fill="rgba(0,0,0,0.45)"/>
      <polygon points="36,36 22,14 48,28" fill="#a855f7" stroke="#1e1b4b" stroke-width="3"/>
      <polygon points="84,36 98,14 72,28" fill="#a855f7" stroke="#1e1b4b" stroke-width="3"/>
      <circle cx="60" cy="60" r="30" fill="#6b21a8" stroke="#1e1b4b" stroke-width="3.5"/>
      <circle cx="48" cy="54" r="6" fill="#fde047"/><circle cx="72" cy="54" r="6" fill="#fde047"/>
      <circle cx="48" cy="54" r="2.5" fill="#0f172a"/><circle cx="72" cy="54" r="2.5" fill="#0f172a"/>
      <path d="M46 72 Q60 82 74 72" fill="none" stroke="#f8fafc" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
    ghoul: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="34" ry="8" fill="rgba(0,0,0,0.45)"/>
      <rect x="34" y="46" width="52" height="52" rx="18" fill="#15803d" stroke="#052e16" stroke-width="3.5"/>
      <circle cx="60" cy="40" r="22" fill="#4ade80" stroke="#052e16" stroke-width="3.5"/>
      <circle cx="51" cy="38" r="5" fill="#ef4444"/><circle cx="69" cy="38" r="5" fill="#ef4444"/>
      <path d="M48 52 L54 48 L60 52 L66 48 L72 52" fill="none" stroke="#052e16" stroke-width="3"/>
    </svg>`,
    assassin: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="32" ry="7" fill="rgba(0,0,0,0.5)"/>
      <path d="M32 98 L44 38 L76 38 L88 98 Z" fill="#1e1b4b" stroke="#090d16" stroke-width="3"/>
      <path d="M36 42 Q60 12 84 42 Z" fill="#312e81" stroke="#090d16" stroke-width="3"/>
      <rect x="44" y="34" width="32" height="10" rx="4" fill="#090d16"/>
      <circle cx="52" cy="39" r="3" fill="#f43f5e"/><circle cx="68" cy="39" r="3" fill="#f43f5e"/>
      <polygon points="22,68 42,58 38,76" fill="#e2e8f0" stroke="#090d16" stroke-width="2.5"/>
      <polygon points="98,68 78,58 82,76" fill="#e2e8f0" stroke="#090d16" stroke-width="2.5"/>
    </svg>`,
    archer: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="32" ry="7" fill="rgba(0,0,0,0.45)"/>
      <path d="M36 96 L44 48 L76 48 L84 96 Z" fill="#334155" stroke="#0f172a" stroke-width="3"/>
      <circle cx="60" cy="36" r="17" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/>
      <circle cx="53" cy="36" r="4" fill="#0f172a"/><circle cx="67" cy="36" r="4" fill="#0f172a"/>
      <circle cx="53" cy="36" r="2" fill="#f97316"/><circle cx="67" cy="36" r="2" fill="#f97316"/>
      <path d="M26 30 Q14 60 26 90" fill="none" stroke="#f59e0b" stroke-width="4.5"/>
      <line x1="26" y1="30" x2="26" y2="90" stroke="#cbd5e1" stroke-width="1.5"/>
    </svg>`,
    golem: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="110" rx="42" ry="8" fill="rgba(0,0,0,0.55)"/>
      <rect x="24" y="34" width="72" height="68" rx="14" fill="#334155" stroke="#0f172a" stroke-width="4"/>
      <rect x="38" y="18" width="44" height="28" rx="8" fill="#475569" stroke="#0f172a" stroke-width="3.5"/>
      <rect x="46" y="28" width="28" height="7" rx="3" fill="#f97316"/>
      <polygon points="60,50 74,66 60,82 46,66" fill="#38bdf8" stroke="#0f172a" stroke-width="2.5"/>
    </svg>`,
    venomMage: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="32" ry="7" fill="rgba(0,0,0,0.5)"/>
      <path d="M32 100 L46 42 L74 42 L88 100 Z" fill="#14532d" stroke="#052e16" stroke-width="3"/>
      <polygon points="34,42 60,8 86,42" fill="#166534" stroke="#052e16" stroke-width="3"/>
      <circle cx="52" cy="48" r="4" fill="#4ade80"/><circle cx="68" cy="48" r="4" fill="#4ade80"/>
      <circle cx="94" cy="46" r="10" fill="#22c55e" stroke="#052e16" stroke-width="2.5"/>
      <line x1="94" y1="56" x2="94" y2="100" stroke="#78350f" stroke-width="4"/>
    </svg>`,
    necro: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="36" ry="8" fill="rgba(0,0,0,0.55)"/>
      <path d="M28 102 L42 38 L78 38 L92 102 Z" fill="#3b0764" stroke="#090d16" stroke-width="3.5"/>
      <circle cx="60" cy="34" r="18" fill="#f1f5f9" stroke="#090d16" stroke-width="3"/>
      <circle cx="53" cy="34" r="4.5" fill="#c084fc"/><circle cx="67" cy="34" r="4.5" fill="#c084fc"/>
      <circle cx="24" cy="44" r="9" fill="#a855f7" stroke="#090d16" stroke-width="2.5"/>
      <circle cx="96" cy="44" r="9" fill="#a855f7" stroke="#090d16" stroke-width="2.5"/>
    </svg>`,
    knight: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="110" rx="38" ry="8" fill="rgba(0,0,0,0.55)"/>
      <rect x="34" y="46" width="52" height="54" rx="12" fill="#7f1d1d" stroke="#1a0505" stroke-width="3.5"/>
      <circle cx="60" cy="32" r="20" fill="#475569" stroke="#0f172a" stroke-width="3.5"/>
      <rect x="46" y="28" width="28" height="8" rx="2" fill="#090d16"/>
      <rect x="50" y="30" width="20" height="4" fill="#ef4444"/>
      <polygon points="18,46 34,36 34,78 18,68" fill="#dc2626" stroke="#1a0505" stroke-width="3"/>
    </svg>`,
    cerberus: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="110" rx="42" ry="8" fill="rgba(0,0,0,0.55)"/>
      <ellipse cx="60" cy="76" rx="34" ry="24" fill="#450a0a" stroke="#1a0505" stroke-width="3.5"/>
      <circle cx="42" cy="44" r="18" fill="#991b1b" stroke="#1a0505" stroke-width="3"/>
      <circle cx="78" cy="44" r="18" fill="#991b1b" stroke="#1a0505" stroke-width="3"/>
      <circle cx="37" cy="42" r="3.5" fill="#fde047"/><circle cx="47" cy="42" r="3.5" fill="#fde047"/>
      <circle cx="73" cy="42" r="3.5" fill="#fde047"/><circle cx="83" cy="42" r="3.5" fill="#fde047"/>
    </svg>`,
    reaper: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="36" ry="7" fill="rgba(0,0,0,0.5)"/>
      <path d="M30 100 L40 34 L80 34 L90 100 Z" fill="#0f172a" stroke="#334155" stroke-width="3"/>
      <circle cx="60" cy="30" r="16" fill="#e2e8f0" stroke="#0f172a" stroke-width="3"/>
      <circle cx="55" cy="30" r="3" fill="#7c3aed"/><circle cx="65" cy="30" r="3" fill="#7c3aed"/>
      <line x1="92" y1="22" x2="92" y2="96" stroke="#a855f7" stroke-width="4"/>
    </svg>`,
    flameLord: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="36" ry="7" fill="rgba(0,0,0,0.5)"/>
      <path d="M30 96 Q22 44 60 24 Q98 44 90 96 Z" fill="#ea580c" stroke="#7c2d12" stroke-width="3.5"/>
      <circle cx="60" cy="42" r="12" fill="#fde047" stroke="#7c2d12" stroke-width="3"/>
      <polygon points="48,42 40,26 54,36" fill="#f97316"/><polygon points="72,42 80,26 66,36" fill="#f97316"/>
    </svg>`,
        boss: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="112" rx="44" ry="8" fill="rgba(0,0,0,0.55)"/>
      <path d="M18 44 Q4 20 26 12 Q30 28 42 32 Z" fill="#cbd5e1" stroke="#1a0505" stroke-width="3"/>
      <path d="M102 44 Q116 20 94 12 Q90 28 78 32 Z" fill="#cbd5e1" stroke="#1a0505" stroke-width="3"/>
      <path d="M22 102 L34 44 L86 44 L98 102 Z" fill="#7f1d1d" stroke="#1a0505" stroke-width="3.5"/>
      <circle cx="60" cy="40" r="24" fill="#991b1b" stroke="#1a0505" stroke-width="3.5"/>
      <polygon points="44,36 55,40 46,44" fill="#fde047"/><polygon points="76,36 65,40 74,44" fill="#fde047"/>
      <polygon points="60,58 72,74 60,90 48,74" fill="#f97316"/>
      <circle cx="60" cy="74" r="5" fill="#fef08a"/>
    </svg>`,
  };

  /* ---------- 卡牌池（22 種可收集卡 + 2 種負面狀態牌） ---------- */
  const CARD_DEFS = [
    { id: 'strike',     type: 'atk',   name: '斬擊',     icon: '🗡️', cost: 1, dmg: 6,  desc: '造成 6 點傷害' },
    { id: 'bash',       type: 'atk',   name: '破甲重擊', icon: '🪓', cost: 2, dmg: 11, weak: 2, desc: '造成 11 傷害，施加 2 層易傷' },
    { id: 'poke',       type: 'atk',   name: '疾刺',     icon: '⚡', cost: 1, dmg: 5,  draw: 1, desc: '造成 5 傷害，抽 1 張牌' },
    { id: 'flurry',     type: 'atk',   name: '連環突刺', icon: '⚔️', cost: 1, dmg: 4,  hits: 3, desc: '造成 4×3 三段傷害（吃滿力量）' },
    { id: 'defend',     type: 'blk',   name: '防禦',     icon: '🛡️', cost: 1, block: 6, desc: '獲得 6 點護盾' },
    { id: 'shieldBash', type: 'atk',   name: '盾衝',     icon: '🧱', cost: 2, dmg: 8,  block: 8, desc: '造成 8 傷害並獲得 8 護盾' },
    { id: 'bodySlam',   type: 'atk',   name: '鐵壁反震', icon: '💥', cost: 1, slam: true, desc: '造成等同「當前護盾值」的傷害' },
    { id: 'fireball',   type: 'atk',   name: '火球術',   icon: '🔥', cost: 2, dmg: 15, desc: '造成 15 點傷害' },
    { id: 'thunder',    type: 'atk',   name: '雷霆裁決', icon: '🌩️', cost: 3, dmg: 28, desc: '造成 28 點高額傷害' },
    { id: 'heal',       type: 'skill', name: '聖光癒',   icon: '💚', cost: 2, heal: 12, exhaust: true, desc: '恢復 12 生命（消耗）' },
    { id: 'cleanse',    type: 'blk',   name: '淨化聖盾', icon: '✨', cost: 1, block: 9, cleanse: true, desc: '獲得 9 護盾並清除自身中毒與易傷' },
    { id: 'rage',       type: 'power', name: '狂暴戰意', icon: '💢', cost: 1, str: 3,  exhaust: true, desc: '本場力量 +3（消耗）' },
    { id: 'bloodPact',  type: 'power', name: '血祭狂怒', icon: '🩸', cost: 0, selfDmg: 4, energyGain: 2, str: 2, exhaust: true, desc: '0費：自損4血，獲+2能量、力量+2（消耗）' },
    { id: 'adrenaline', type: 'skill', name: '腎上腺素', icon: '💉', cost: 0, energyGain: 2, draw: 2, exhaust: true, desc: '0費：獲得 +2 能量並抽 2 張牌（消耗）' },
    { id: 'weaken',     type: 'skill', name: '洞察破綻', icon: '🎯', cost: 1, dmg: 5,  weak: 3, desc: '造成 5 傷害，施加 3 層易傷' },
    { id: 'venom',      type: 'skill', name: '劇毒匕首', icon: '🧪', cost: 1, dmg: 4,  poison: 5, desc: '造成 4 傷害並施加 5 層中毒' },
    { id: 'catalyst',   type: 'skill', name: '劇毒引爆', icon: '☠️', cost: 1, doublePoison: true, exhaust: true, desc: '使敵人中毒層數翻倍！（消耗）' },
    { id: 'quake',      type: 'atk',   name: '裂地重斬', icon: '🌋', cost: 2, dmg: 20, exhaust: true, desc: '造成 20 傷害（消耗）' },
    { id: 'fortify',    type: 'blk',   name: '鋼鐵壁壘', icon: '🏰', cost: 2, block: 16, desc: '獲得 16 點護盾' },
    { id: 'pierce',     type: 'atk',   name: '穿甲魔箭', icon: '🏹', cost: 2, dmg: 16, pierce: true, desc: '無視護盾造成 16 傷害' },
    { id: 'soul',       type: 'atk',   name: '噬魂斬',   icon: '👻', cost: 1, dmg: 8,  drain: 5, desc: '造成 8 傷害並吸血 5 點' },
    { id: 'storm',      type: 'skill', name: '靈風連擊', icon: '🌪️', cost: 0, dmg: 4,  draw: 2, desc: '0 費：造成 4 傷害並抽 2 張牌' },
    { id: 'frostNova',  type: 'atk',   name: '霜爆斬',   icon: '❄️', cost: 2, dmg: 12, draw: 1, desc: '造成 12 傷害並抽 1 張牌' },
    { id: 'leechBlade', type: 'atk',   name: '噬血之刃', icon: '🩸', cost: 1, dmg: 7,  drain: 9, desc: '造成 7 傷害並吸血 9 點' },
    { id: 'overload',   type: 'skill', name: '能量過載', icon: '⚡', cost: 2, energyGain: 3, draw: 1, desc: '花 2 費：獲得 +3 能量並抽 1 張牌' },
    { id: 'vitalStrike',type: 'skill', name: '活力重刺', icon: '💚', cost: 2, heal: 9, block: 6, desc: '花 2 費：回血 9 並獲得 6 護盾' },
    { id: 'zeroThorn',  type: 'atk',   name: '零棘連刺', icon: '🏹', cost: 0, dmg: 8,  pierce: true, desc: '0 費：穿甲造成 8 傷害' },
    { id: 'echoSlash',  type: 'atk',   name: '回聲重斬', icon: '📯', cost: 2, dmg: 9,  hits: 3, desc: '造成 9×3 三段傷害（吃力量）' },
  ];

  const CURSE_CARD = { id: 'curse', type: 'curse', name: '虛弱詛咒', icon: '🕸️', cost: 1, exhaust: true, desc: '干擾牌：花 1 費將其消耗移除' };
  const BURN_CARD  = { id: 'burn',  type: 'curse', name: '龍炎灼傷', icon: '🔥', cost: 1, exhaust: true, burnEnd: 4, desc: '留在手牌結束回合扣 4 血；花 1 費消耗' };

  const ARTIFACT_DEFS = [
    { id: 'ember',    name: '熾火徽章', icon: '🔥', desc: '每場開局對敵人造成 8 傷害' },
    { id: 'vital',    name: '生命藥瓶', icon: '🧪', desc: '每場勝利立即恢復 10 生命' },
    { id: 'magnet',   name: '財寶磁石', icon: '🧲', desc: '每場戰鬥獎勵金幣 +12' },
    { id: 'vigor',    name: '活力耳環', icon: '💪', desc: '每場開局力量 +2' },
    { id: 'steel',    name: '鋼鐵盾牌', icon: '🛡️', desc: '每場開局獲得 10 點護盾' },
    { id: 'phoenix',  name: '鳳凰羽毛', icon: '🪶', desc: '每回合額外多抽 1 張牌' },
    { id: 'reactor',  name: '秘法核心', icon: '💎', desc: '每回合能量上限永久 +1（超強！）' },
    { id: 'thorns',   name: '荊棘護甲', icon: '🌵', desc: '每次遭敵人攻擊時反彈 4 點傷害' },
  ];

  /* ---------- 15 層進階關卡（含精英、中BOSS、雙階段最終BOSS） ---------- */
  const FLOORS = [
    { label: '普通戰', name: '影小鬼',       svg: 'imp',       hp: 30,  min: 6,  max: 9,  elite: false },
    { label: '普通戰', name: '地牢食屍鬼',   svg: 'ghoul',     hp: 42,  min: 8,  max: 11, elite: false, poisonBias: true },
    { label: '精英戰', name: '血刃刺客',     svg: 'assassin',  hp: 56,  min: 6,  max: 8,  elite: true,  multiHit: 2, campfireAfter: true },
    { label: '普通戰', name: '暗影弓手',     svg: 'archer',    hp: 62,  min: 11, max: 14, elite: false, vulnBias: true },
    { label: '中BOSS', name: '黑曜石巨像',   svg: 'golem',     hp: 102, min: 11, max: 16, elite: true,  heavyBlock: true, campfireAfter: true },
    { label: '普通戰', name: '劇毒術士',     svg: 'venomMage', hp: 72,  min: 9,  max: 13, elite: false, poisonBias: true },
    { label: '精英戰', name: '虛空死靈法師', svg: 'necro',     hp: 88,  min: 11, max: 15, elite: true,  curseBias: true, campfireAfter: true },
    { label: '普通戰', name: '煉獄重騎士',   svg: 'knight',    hp: 106, min: 14, max: 19, elite: false, heavyBlock: true },
    { label: '精英戰', name: '雙頭地獄犬',   svg: 'cerberus',  hp: 115, min: 5,  max: 7,  elite: true,  multiHit: 3, campfireAfter: true },
    { label: '精英戰', name: '星辰魔靈',     svg: 'reaper',     hp: 120, min: 13, max: 17, elite: true,  multiHit: 2, campfireAfter: true },
    { label: '普通戰', name: '霜狼獵手',     svg: 'archer',     hp: 132, min: 15, max: 20, elite: false },
    { label: '精英戰', name: '黑夜巫妖',     svg: 'necro',      hp: 145, min: 12, max: 16, elite: true,  curseBias: true, campfireAfter: true },
    { label: '普通戰', name: '煉獄巨劍手',   svg: 'knight',     hp: 152, min: 16, max: 21, elite: false, heavyBlock: true },
    { label: '精英戰', name: '暗影守衛',     svg: 'flameLord',  hp: 164, min: 14, max: 19, elite: true,  multiHit: 3, campfireAfter: true },
            { label: '最終BOSS', name: '深淵暗影龍王', svg: 'boss',    hp: 245, min: 13, max: 18, elite: true,  isFinalBoss: true },
  ];

  const TYPE_COLOR = {
    atk:   '#ff6b5e',
    blk:   '#5ec8ff',
    skill: '#c794ff',
    power: '#ffd36b',
    curse: '#64748b',
  };

  let G = null;
  let hardMode = localStorage.getItem('shadowSpireHard') === '1';
  let lastMapFloor = null;

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function cloneCard(c) {
    return { ...c };
  }

  function upgradeCardObj(c) {
    if (c.upgraded || c.type === 'curse') return false;
    c.upgraded = true;
    c.name = c.name + '+';
    if (c.dmg) c.dmg = Math.round(c.dmg * 1.4) + 1;
    if (c.block) c.block = Math.round(c.block * 1.4) + 1;
    if (c.poison) c.poison += 3;
    if (c.heal) c.heal += 5;
    if (c.str) c.str += 1;
    if (c.slam && c.cost > 0) c.cost -= 1;
    const parts = [];
    if (c.dmg) parts.push(`傷害 ${c.dmg}`);
    if (c.block) parts.push(`護盾 ${c.block}`);
    if (c.poison) parts.push(`中毒 ${c.poison}`);
    if (c.heal) parts.push(`回血 ${c.heal}`);
    if (c.str) parts.push(`力量 +${c.str}`);
    c.desc = `【已強化】${parts.join('・')}`;
    return true;
  }

  function makeStarterDeck() {
    const byId = (id) => cloneCard(CARD_DEFS.find((c) => c.id === id));
    return [
      byId('strike'), byId('strike'), byId('strike'), byId('strike'),
      byId('defend'), byId('defend'), byId('defend'), byId('defend'),
      byId('bash'), byId('venom'), byId('cleanse'), byId('soul'),
    ];
  }

  function freshState() {
    return {
      floor: 1,
      gold: 20,
      hero: { hp: 80, maxHp: 80, block: 0, strength: 0, vulnerable: 0, poison: 0, energy: 3, maxEnergy: 3 },
      masterDeck: makeStarterDeck(),
      hand: [], draw: [], discard: [], exhaust: [],
      enemy: null,
      artifacts: new Set(),
      inBattle: false,
      busy: false,
      over: false,
      modalOpen: false,
    };
  }

  function log(msg) {
    $('logBar').textContent = msg;
  }

  function pulseSprite(id, cls) {
    const el = $(id);
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 420);
  }

  /* ---------- 進階敵人意圖 AI（含多段連擊、施易傷、塞詛咒、BOSS 覺醒） ---------- */
  function nextIntent() {
    const e = G.enemy;
    const def = e.def;
    const r = Math.random();

    if (def.isFinalBoss && e.phase === 2 && r < 0.45) {
      return { type: 'multi', hits: 2, value: rand(11, 15) };
    }
    if (def.multiHit && r < 0.55) {
      return { type: 'multi', hits: def.multiHit, value: rand(e.min, e.max) };
    }
    if (def.curseBias && r < 0.35) {
      return { type: 'curse', value: rand(e.min - 3, e.max - 3) };
    }
    if (def.heavyBlock && r < 0.32) {
      return { type: 'blockBuff', block: rand(12, 18), str: 2 };
    }
    if (def.vulnBias && r < 0.34) {
      return { type: 'vulnAtk', value: rand(e.min, e.max), vuln: 2 };
    }
    if (def.poisonBias && r < 0.38) {
      return { type: 'poison', value: rand(3, 5) };
    }
    if (r < 0.62) return { type: 'attack', value: rand(e.min, e.max) };
    if (r < 0.80) return { type: 'block', value: rand(8, 14) };
    return { type: 'buff', value: rand(2, 4) };
  }

  function startFloor() {
    const def = FLOORS[G.floor - 1];
    const hpScale = hardMode ? 1.3 : 1;
    const dmgBonus = hardMode ? 3 : 0;
    const maxHp = Math.round(def.hp * hpScale);
    G.enemy = {
      def,
      name: def.name,
      svg: def.svg,
      maxHp,
      hp: maxHp,
      block: def.heavyBlock ? 12 : 0,
      strength: 0,
      poison: 0,
      vulnerable: 0,
      phase: 1,
      min: def.min + dmgBonus,
      max: def.max + dmgBonus,
      intent: null,
    };
    G.enemy.intent = nextIntent();

    G.hero.maxEnergy = 3 + (G.artifacts.has('reactor') ? 1 : 0);
    G.hero.block = 0;
    G.hero.strength = 0;
    G.hero.vulnerable = 0;
    G.hero.poison = 0;
    G.hand = [];
    G.discard = [];
    G.exhaust = [];
    G.draw = shuffle(G.masterDeck.map(cloneCard));
    G.inBattle = true;
    G.busy = false;

    if (G.artifacts.has('vigor')) G.hero.strength += 2;
    if (G.artifacts.has('steel')) G.hero.block += 10;
    if (G.artifacts.has('ember')) G.enemy.hp = Math.max(0, G.enemy.hp - 8);

    $('heroSprite').innerHTML = SVG_HERO;
    $('enemySprite').innerHTML = ENEMY_SVGS[G.enemy.svg] || ENEMY_SVGS.imp;
    log(`第 ${G.floor}/${FLOORS.length} 層【${def.label}】— ${G.enemy.name} 阻擋在前方！${hardMode ? '（高難）' : ''}`);
    startPlayerTurn(true);
  }

  function checkBossPhase2() {
    if (!G.enemy || !G.enemy.def.isFinalBoss || G.enemy.phase >= 2) return;
    if (G.enemy.hp > 0 && G.enemy.hp <= G.enemy.maxHp * 0.5) {
      G.enemy.phase = 2;
      G.enemy.poison = 0;
      G.enemy.vulnerable = 0;
      G.enemy.block += 25;
      G.enemy.strength += 4;
      G.discard.push(cloneCard(BURN_CARD), cloneCard(BURN_CARD));
      sfx.heavy();
      log('🔥 警告！深淵暗影龍王進入【二階段狂暴覺醒】：清負面、+25盾、+4力量並塞入 2 張灼傷牌！');
    }
  }

  function startPlayerTurn(isFirstTurn = false) {
    if (!G.inBattle || G.over) return;
    if (!isFirstTurn) G.hero.block = 0;
    G.hero.energy = G.hero.maxEnergy;

    if (G.hero.poison > 0) {
      G.hero.hp = Math.max(0, G.hero.hp - G.hero.poison);
      log(`☠️ 你因中毒受到 ${G.hero.poison} 點傷害`);
      G.hero.poison = Math.max(0, G.hero.poison - 1);
      if (G.hero.hp <= 0) {
        refresh();
        return endGame(false);
      }
    }

    const drawCount = G.artifacts.has('phoenix') ? 6 : 5;
    for (let i = 0; i < drawCount; i++) drawCard();
    G.busy = false;
    $('endTurnBtn').disabled = false;
    refresh();
    if (G.enemy.hp <= 0) winBattle();
  }

  function drawCard() {
    if (G.draw.length === 0) {
      if (G.discard.length === 0) return;
      G.draw = shuffle(G.discard);
      G.discard = [];
    }
    const card = G.draw.shift();
    if (card) G.hand.push(card);
  }

  function dealDamageToEnemy(baseDmg, isAttackCard = true, ignoreEnemyBlock = false) {
    if (!G.enemy || !G.inBattle) return 0;
    let dmg = baseDmg + (isAttackCard ? G.hero.strength : 0);
    if (isAttackCard && G.enemy.vulnerable > 0) dmg = Math.round(dmg * 1.5);
    dmg = Math.max(0, dmg);

    if (!ignoreEnemyBlock && G.enemy.block > 0) {
      const blocked = Math.min(G.enemy.block, dmg);
      G.enemy.block -= blocked;
      dmg -= blocked;
    }
    G.enemy.hp = Math.max(0, G.enemy.hp - dmg);
    pulseSprite('heroSprite', 'attacking');
    pulseSprite('enemySprite', 'hit');
    checkBossPhase2();
    return dmg;
  }

  function dealDamageToHero(amount) {
    let dmg = Math.max(0, amount);
    if (G.hero.vulnerable > 0) dmg = Math.round(dmg * 1.5);
    const blocked = Math.min(G.hero.block, dmg);
    G.hero.block -= blocked;
    const hpLoss = dmg - blocked;
    G.hero.hp = Math.max(0, G.hero.hp - hpLoss);
    if (hpLoss > 0) {
      sfx.hurt();
      pulseSprite('heroSprite', 'hit');
    } else {
      sfx.blk();
    }
    if (G.artifacts.has('thorns') && G.enemy && G.enemy.hp > 0) {
      G.enemy.hp = Math.max(0, G.enemy.hp - 4);
      checkBossPhase2();
    }
    return { blocked, hpLoss };
  }

  function playCard(index) {
    if (!G.inBattle || G.over || G.busy || G.modalOpen) return;
    const card = G.hand[index];
    if (!card) return;
    if (G.hero.energy < card.cost) {
      log('能量不足！');
      return;
    }

    G.hero.energy -= card.cost;
    G.hand.splice(index, 1);

    let msg = `打出【${card.name}】`;
    if (card.selfDmg) {
      G.hero.hp = Math.max(1, G.hero.hp - card.selfDmg);
      msg += `（自損 ${card.selfDmg} 血）`;
    }
    if (card.energyGain) {
      G.hero.energy += card.energyGain;
      sfx.skill();
      msg += `，能量 +${card.energyGain}`;
    }
    if (card.slam) {
      const dealt = dealDamageToEnemy(G.hero.block, true, false);
      sfx.heavy();
      msg += `，護盾反震造成 ${dealt} 傷害！`;
    } else if (card.dmg) {
      const hits = card.hits || 1;
      let totalDealt = 0;
      for (let i = 0; i < hits; i++) {
        if (G.enemy.hp <= 0) break;
        totalDealt += dealDamageToEnemy(card.dmg, true, !!card.pierce);
      }
      if (hits > 1 || card.dmg >= 18) sfx.heavy(); else sfx.atk();
      msg += hits > 1 ? `，${hits} 連擊共造成 ${totalDealt} 傷害` : `，造成 ${totalDealt} 傷害`;
    }
    if (card.block) {
      G.hero.block += card.block;
      if (!card.dmg) sfx.blk();
      msg += `，護盾 +${card.block}`;
    }
    if (card.cleanse) {
      G.hero.poison = 0;
      G.hero.vulnerable = 0;
      sfx.skill();
      msg += `，淨化負面狀態`;
    }
    if (card.str) {
      G.hero.strength += card.str;
      sfx.skill();
      msg += `，力量 +${card.str}`;
    }
    if (card.heal) {
      G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + card.heal);
      sfx.skill();
      msg += `，回血 +${card.heal}`;
    }
    if (card.drain) {
      G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + card.drain);
      msg += `，吸血 +${card.drain}`;
    }
    if (card.weak) {
      G.enemy.vulnerable += card.weak;
      msg += `，敵人易傷 +${card.weak}`;
    }
    if (card.poison) {
      G.enemy.poison += card.poison;
      if (!card.dmg) sfx.skill();
      msg += `，敵人中毒 +${card.poison}`;
    }
    if (card.doublePoison) {
      G.enemy.poison *= 2;
      sfx.heavy();
      msg += `，敵人中毒翻倍至 ${G.enemy.poison} 層！`;
    }
    if (card.draw) {
      for (let i = 0; i < card.draw; i++) drawCard();
      msg += `，抽 ${card.draw} 張牌`;
    }

    if (card.exhaust) G.exhaust.push(card);
    else G.discard.push(card);

    log(msg);
    refresh();
    if (G.enemy.hp <= 0) winBattle();
  }

  function endTurn() {
    if (!G.inBattle || G.over || G.busy) return;
    G.busy = true;
    $('endTurnBtn').disabled = true;

    // 留在手牌的「龍炎灼傷」觸發扣血
    let burnDmg = 0;
    while (G.hand.length > 0) {
      const c = G.hand.pop();
      if (c.burnEnd) burnDmg += c.burnEnd;
      G.discard.push(c);
    }
    if (burnDmg > 0) {
      dealDamageToHero(burnDmg);
      log(`🔥 手牌灼傷觸發，受到 ${burnDmg} 點傷害！`);
      refresh();
      if (G.hero.hp <= 0) return endGame(false);
    }
    refresh();
    setTimeout(enemyTurn, 260);
  }

  function enemyTurn() {
    if (!G.inBattle || G.over) return;

    G.enemy.block = 0;
    if (G.enemy.poison > 0) {
      const pDmg = G.enemy.poison;
      G.enemy.hp = Math.max(0, G.enemy.hp - pDmg);
      G.enemy.poison = Math.max(0, G.enemy.poison - 1);
      log(`☠️ ${G.enemy.name} 中毒扣血 ${pDmg}！`);
      checkBossPhase2();
      refresh();
      if (G.enemy.hp <= 0) return winBattle();
    }

    const it = G.enemy.intent;
    pulseSprite('enemySprite', 'attacking');
    if (it.type === 'attack') {
      const total = it.value + G.enemy.strength;
      const res = dealDamageToHero(total);
      log(`${G.enemy.name} 攻擊 ${total}（格擋 ${res.blocked}，扣血 ${res.hpLoss}）`);
    } else if (it.type === 'multi') {
      let totBlk = 0, totLoss = 0;
      for (let i = 0; i < it.hits; i++) {
        if (G.hero.hp <= 0) break;
        const r = dealDamageToHero(it.value + G.enemy.strength);
        totBlk += r.blocked; totLoss += r.hpLoss;
      }
      log(`⚔️ ${G.enemy.name} 發動 ${it.hits} 連擊！（格擋 ${totBlk}，扣血 ${totLoss}）`);
    } else if (it.type === 'vulnAtk') {
      const total = it.value + G.enemy.strength;
      const res = dealDamageToHero(total);
      G.hero.vulnerable += it.vuln;
      log(`🎯 ${G.enemy.name} 破甲射擊 ${total}（扣血 ${res.hpLoss}，施加 ${it.vuln} 易傷！）`);
    } else if (it.type === 'curse') {
      const total = Math.max(4, it.value + G.enemy.strength);
      const res = dealDamageToHero(total);
      G.discard.push(cloneCard(CURSE_CARD));
      sfx.curse();
      log(`🕸️ ${G.enemy.name} 攻擊 ${total}（扣血 ${res.hpLoss}）並塞入 1 張【虛弱詛咒】！`);
    } else if (it.type === 'block') {
      G.enemy.block += it.value;
      sfx.blk();
      log(`${G.enemy.name} 獲得 ${it.value} 點護盾`);
    } else if (it.type === 'blockBuff') {
      G.enemy.block += it.block;
      G.enemy.strength += it.str;
      sfx.blk();
      log(`${G.enemy.name} 鐵壁蓄力：+${it.block} 護盾、力量 +${it.str}`);
    } else if (it.type === 'buff') {
      G.enemy.strength += it.value;
      sfx.skill();
      log(`${G.enemy.name} 狂暴蓄力，力量 +${it.value}`);
    } else if (it.type === 'poison') {
      G.hero.poison += it.value;
      sfx.hurt();
      log(`☠️ ${G.enemy.name} 施放劇毒 +${it.value} 層！`);
    }

    if (G.enemy.vulnerable > 0) G.enemy.vulnerable--;
    if (G.hero.vulnerable > 0) G.hero.vulnerable--;
    G.enemy.intent = nextIntent();
    refresh();

    if (G.enemy.hp <= 0) return winBattle();
    if (G.hero.hp <= 0) return endGame(false);
    setTimeout(() => startPlayerTurn(false), 360);
  }

  function winBattle() {
    if (!G.inBattle) return;
    G.inBattle = false;
    G.busy = true;
    G.modalOpen = true;
    $('endTurnBtn').disabled = true;
    sfx.win();

    const def = FLOORS[G.floor - 1];
    const rewardGold = (def.elite ? rand(24, 34) : rand(14, 22)) + G.floor * 3 + (G.artifacts.has('magnet') ? 12 : 0);
    G.gold += rewardGold;
    const baseHeal = 8 + (G.artifacts.has('vital') ? 10 : 0);
    G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + baseHeal);
    log(`🏆 擊敗 ${G.enemy.name}！獲得 ${rewardGold} 金幣、戰後喘息回復 ${baseHeal} 生命`);
    refresh();

    setTimeout(() => {
      if (G.floor >= FLOORS.length) {
        endGame(true);
      } else {
        openRewardModal(rewardGold, def);
      }
    }, 420);
  }

  /* ---------- 戰利品選卡 ＋ 精英遺物 ---------- */
  function openRewardModal(rewardGold, floorDef) {
    const choices = shuffle(CARD_DEFS).slice(0, 3);
    if (G.floor >= 10) {
      const bonus = shuffle(CARD_DEFS).slice(0, 1)[0];
      if (bonus) choices.push({ ...bonus, name: `${bonus.name}*`, desc: `強化版：${bonus.desc}`, upgraded: false });
    }
    let gainedRelic = null;
    if (floorDef.elite) {
      const rem = ARTIFACT_DEFS.filter((a) => !G.artifacts.has(a.id));
      if (rem.length > 0) {
        gainedRelic = rem[rand(0, rem.length - 1)];
        G.artifacts.add(gainedRelic.id);
      }
    }

    $('modalTitle').textContent = `✨ 第 ${G.floor} 層勝利！`;
    $('modalDesc').textContent = `獲得 ${rewardGold} 金幣` + (gainedRelic ? ` ＋ 精英遺物【${gainedRelic.icon} ${gainedRelic.name}】` : '');

    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');

    const afterReward = () => {
      G.modalOpen = false;
      rc.classList.add('hidden');
      if (floorDef.campfireAfter) {
        openCampfireModal();
      } else {
        $('modalOverlay').classList.add('hidden');
        G.floor++;
        startFloor();
      }
    };

    choices.forEach((c) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'card';
      cardEl.style.margin = '0';
      cardEl.innerHTML = `
        <div class="card-inner" style="border-color:${TYPE_COLOR[c.type] || '#3c304e'}">
          <div class="cost-chip">✦ ${c.cost}</div>
          <div style="font-size:26px">${c.icon}</div>
          <strong>${c.name}</strong>
          <div style="font-size:11px;color:#cbd5e1">${c.desc}</div>
        </div>`;
      cardEl.onclick = () => {
        G.masterDeck.push(cloneCard(c));
        log(`獲得新卡【${c.name}】！`);
        afterReward();
      };
      rc.appendChild(cardEl);
    });

    $('modalBody').innerHTML = gainedRelic
      ? `<p class="modal-desc">遺物效果：${gainedRelic.icon} ${gainedRelic.name} — ${gainedRelic.desc}<br>請點擊上方任一張卡加入牌組（精簡牌組也可跳過）。</p>`
      : `<p class="modal-desc">請點擊上方任一張卡加入牌組，或跳過保持牌組精簡。</p>`;

    const okBtn = $('modalOkBtn');
    okBtn.textContent = floorDef.campfireAfter ? '跳過選卡 ➔ 進入營火' : '跳過選卡 ➔ 下一層';
    okBtn.onclick = afterReward;
    $('modalOverlay').classList.remove('hidden');
  }

  /* ---------- 營火／黑市策略抉擇（第 3 / 5 / 7 / 9 層後觸發） ---------- */
  function openCampfireModal() {
    G.modalOpen = true;
    $('modalTitle').textContent = '🔥 尖塔營火與神秘黑市';
    $('modalDesc').textContent = `目前生命 ${G.hero.hp}/${G.hero.maxHp} ｜ 持有金幣 ${G.gold}（三選一強化後進入第 ${G.floor + 1} 層）`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');

    const goNext = () => {
      $('modalOverlay').classList.add('hidden');
      rc.classList.add('hidden');
      G.modalOpen = false;
      G.floor++;
      startFloor();
    };

    const healAmt = Math.round(G.hero.maxHp * 0.5);
    const opts = [
      {
        title: '營火休息', icon: '🔥', color: '#22c55e',
        desc: `恢復 ${healAmt} 點生命（50% 最大生命）`,
        act: () => {
          G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + healAmt);
          log(`🔥 營火休息恢復了 ${healAmt} 生命！`);
          goNext();
        },
      },
      {
        title: '鐵砧鍛造', icon: '⚒️', color: '#f59e0b',
        desc: '永久強化牌組中 2 張未強化卡牌（傷害/護盾 +40%）',
        act: () => {
          const candidates = shuffle(G.masterDeck.filter((c) => !c.upgraded && c.type !== 'curse'));
          const upgraded = [];
          for (const c of candidates.slice(0, 2)) {
            if (upgradeCardObj(c)) upgraded.push(c.name);
          }
          log(upgraded.length ? `⚒️ 鍛造強化成功：${upgraded.join('、')}` : '所有卡牌皆已強化！');
          goNext();
        },
      },
      {
        title: '黑市遺物', icon: '💰', color: '#a855f7',
        desc: G.gold >= 35 ? '花費 35 金幣購買 1 件隨機強力遺物' : '金幣不足（需 35 金幣），改為最大生命 +10',
        act: () => {
          const rem = ARTIFACT_DEFS.filter((a) => !G.artifacts.has(a.id));
          if (G.gold >= 35 && rem.length > 0) {
            G.gold -= 35;
            const relic = rem[rand(0, rem.length - 1)];
            G.artifacts.add(relic.id);
            log(`💰 黑市購得遺物【${relic.icon} ${relic.name}】：${relic.desc}`);
          } else {
            G.hero.maxHp += 10;
            G.hero.hp += 10;
            log('💖 獲得生命祝福：最大生命 +10！');
          }
          goNext();
        },
      },
    ];

    opts.forEach((o) => {
      const el = document.createElement('div');
      el.className = 'card';
      el.style.margin = '0';
      el.innerHTML = `
        <div class="card-inner" style="border-color:${o.color}">
          <div style="font-size:30px;margin-top:6px">${o.icon}</div>
          <strong>${o.title}</strong>
          <div style="font-size:11px;color:#cbd5e1;line-height:1.4">${o.desc}</div>
        </div>`;
      el.onclick = o.act;
      rc.appendChild(el);
    });

    $('modalBody').innerHTML = `<p class="modal-desc">高層敵人具備多段連擊與詛咒，請謹慎抉擇你的成長路線！</p>`;
    const okBtn = $('modalOkBtn');
    okBtn.textContent = '直接前進 ➔ 下一層';
    okBtn.onclick = goNext;
    $('modalOverlay').classList.remove('hidden');
  }

  function openPileModal(kind) {
    if (!G) return;
    const list = kind === 'draw' ? G.draw : kind === 'discard' ? G.discard : G.exhaust;
    $('modalTitle').textContent = kind === 'draw' ? '抽牌堆' : kind === 'discard' ? '棄牌堆' : '消耗堆';
    $('modalDesc').textContent = `共 ${list.length} 張卡牌`;
    $('rewardCards').classList.add('hidden');
    $('modalBody').innerHTML = list.length
      ? `<div class="modal-desc">${list.map((c) => `${c.icon} ${c.name}`).join('　')}</div>`
      : '<div class="modal-desc">目前沒有卡牌</div>';
    const okBtn = $('modalOkBtn');
    G.modalOpen = true;
    okBtn.textContent = '關閉';
    okBtn.onclick = () => {
      G.modalOpen = false;
      $('modalOverlay').classList.add('hidden');
    };
    $('modalOverlay').classList.remove('hidden');
  }

  function endGame(win) {
    G.over = true;
    G.inBattle = false;
    $('endTitle').textContent = win ? `🏆 征服 ${FLOORS.length} 層深淵暗影龍王！` : '💀 探索失敗，你倒下了';
    $('endMark').textContent = win ? '👑' : '💀';
    const reached = win ? FLOORS.length : G.floor;
    const best = Math.max(Number(localStorage.getItem('shadowSpireBest') || 0), reached);
    localStorage.setItem('shadowSpireBest', String(best));
    $('endStats').textContent = `抵達第 ${G.floor} / ${FLOORS.length} 層 ｜ 金幣 ${G.gold} ｜ 牌組 ${G.masterDeck.length} 張 ｜ 遺物 ${G.artifacts.size} 件 ｜ 最佳紀錄：第 ${best} 層`;
    $('endOverlay').classList.remove('hidden');
  }

  /* ---------- 畫面渲染 ---------- */
  function refresh() {
    if (!G) return;
    const h = G.hero;
    $('goldVal').textContent = G.gold;
    $('heroHpText').textContent = `${h.hp} / ${h.maxHp}`;
    $('heroHpFill').style.width = `${clamp((h.hp / h.maxHp) * 100, 0, 100)}%`;
    $('heroBlock').textContent = `🛡 ${h.block}`;
    $('heroStrength').textContent = `⚔ ${h.strength}`;
    $('heroEnergy').textContent = `✦ ${h.energy}/${h.maxEnergy}`;

    const heroTags = [];
    if (h.poison > 0) heroTags.push(`<span class="buff p">☠ 毒 ${h.poison}</span>`);
    if (h.vulnerable > 0) heroTags.push(`<span class="buff v">🎯 易傷 ${h.vulnerable}</span>`);
    G.artifacts.forEach((id) => {
      const a = ARTIFACT_DEFS.find((x) => x.id === id);
      if (a) heroTags.push(`<span class="badge" title="${a.desc}">${a.icon} ${a.name}</span>`);
    });
    $('heroBuffs').innerHTML = heroTags.join('');

    if (G.enemy) {
      const def = FLOORS[G.floor - 1];
      $('stageLabel').textContent = `第 ${G.floor} / ${FLOORS.length} 層・${def.label}${hardMode ? ' 🔥' : ''}` + (G.enemy.phase === 2 ? '【二階段狂暴】' : '');
      $('enemyName').textContent = G.enemy.name;
      $('enemyHpText').textContent = `${G.enemy.hp} / ${G.enemy.maxHp}` + (G.enemy.block > 0 ? ` (🛡${G.enemy.block})` : '');
      $('enemyHpFill').style.width = `${clamp((G.enemy.hp / G.enemy.maxHp) * 100, 0, 100)}%`;

      const it = G.enemy.intent;
      if (it) {
        const s = G.enemy.strength;
        const map = {
          attack: `⚔️ 攻擊 ${it.value + s}`,
          multi: `⚔️ 連擊 ${it.value + s} × ${it.hits}`,
          vulnAtk: `🎯 破甲 ${it.value + s} + 易傷`,
          curse: `🕸️ 攻擊 ${Math.max(4, it.value + s)} + 詛咒`,
          block: `🛡️ 防禦 ${it.value}`,
          blockBuff: `🏰 盾 ${it.block} + 力量 +${it.str}`,
          buff: `💪 蓄力 +${it.value} 力量`,
          poison: `☠️ 施毒 ${it.value}`,
        };
        $('intentBadge').textContent = map[it.type] || '?';
      }

      const eTags = [];
      if (G.enemy.block > 0) eTags.push(`<span class="buff">🛡 盾 ${G.enemy.block}</span>`);
      if (G.enemy.strength > 0) eTags.push(`<span class="buff">⚔ 力量 ${G.enemy.strength}</span>`);
      if (G.enemy.vulnerable > 0) eTags.push(`<span class="buff v">🎯 易傷 ${G.enemy.vulnerable}</span>`);
      if (G.enemy.poison > 0) eTags.push(`<span class="buff p">☠ 中毒 ${G.enemy.poison}</span>`);
      $('enemyBuffs').innerHTML = eTags.join('');
    }

    $('drawCount').textContent = G.draw.length;
    $('discardCount').textContent = G.discard.length;
    $('exhaustCount').textContent = G.exhaust.length;

    const pMap = $('progressMap');
    if (lastMapFloor !== G.floor) {
      lastMapFloor = G.floor;
      pMap.innerHTML = '';
      for (let i = 1; i <= FLOORS.length; i++) {
      const f = FLOORS[i - 1];
      const d = document.createElement('div');
      d.className = 'map-dot' + (i < G.floor ? ' done' : i === G.floor ? ' current' : '');
      d.style.width = '24px';
      d.style.height = '24px';
      d.style.fontSize = '11px';
      d.textContent = f.isFinalBoss ? '🐉' : (i === 5 ? '👹' : (f.elite ? '⚔' : i));
      d.title = `第 ${i} 層：${f.name}（${f.label}）`;
      pMap.appendChild(d);
      }
    }

    const handEl = $('hand');
    handEl.innerHTML = '';
    const total = G.hand.length;
    G.hand.forEach((card, idx) => {
      const el = document.createElement('div');
      const rot = total > 1 ? (idx - (total - 1) / 2) * 4.5 : 0;
      const canPlay = G.inBattle && !G.busy && G.hero.energy >= card.cost;
      el.className = 'card';
      el.style.setProperty('--rot', rot);
      if (!canPlay) el.style.opacity = '0.48';
      el.innerHTML = `
        <div class="card-inner" style="border-color:${TYPE_COLOR[card.type] || '#3c304e'}">
          <div class="cost-chip">✦ ${card.cost}</div>
          <div style="font-size:26px;line-height:1">${card.icon}</div>
          <strong style="font-size:12.5px;color:${card.upgraded ? '#fde047' : '#efe7d8'}">${card.name}</strong>
          <div style="font-size:10.5px;color:#cbd5e1;line-height:1.35">${card.desc}</div>
        </div>`;
      el.onclick = () => playCard(idx);
      handEl.appendChild(el);
    });
  }

  function restart() {
    G = freshState();
    lastMapFloor = null;
    $('endOverlay').classList.add('hidden');
    $('modalOverlay').classList.add('hidden');
    startFloor();
  }

  $('endTurnBtn').onclick = endTurn;
  $('restartBtn').onclick = restart;
  $('muteBtn').onclick = () => {
    muted = !muted;
    $('muteBtn').textContent = muted ? '🔇' : '🔊';
  };
  $('hardBtn').onclick = () => {
    hardMode = !hardMode;
    localStorage.setItem('shadowSpireHard', hardMode ? '1' : '0');
    $('hardBtn').classList.toggle('active', hardMode);
    $('hardBtn').textContent = hardMode ? '🔥 高難' : '✨ 普通';
    log(hardMode ? '🔥 高難模式已啟用（敵人血量+30%、傷害+3）！重新開局。' : '✨ 普通模式已啟用！重新開局。');
    restart();
  };
  $('hardBtn').classList.toggle('active', hardMode);
  $('hardBtn').textContent = hardMode ? '🔥 高難' : '✨ 普通';
  $('drawPile').onclick = () => openPileModal('draw');
  $('discardPile').onclick = () => openPileModal('discard');
  $('exhaustPile').onclick = () => openPileModal('exhaust');

  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm') $('muteBtn').click();
    if (e.key.toLowerCase() === 'e') endTurn();
  });

  restart();
})();
