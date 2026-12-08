/* Shadow Spire — 完整肉鴿版
 * 分叉地圖・難度選擇(4檔)・局外成長(元升級)・隨機事件・精英/守門人/寶藏/營火/商店・商店購買
 * 雙階段BOSS・多段連擊・詛咒狀態牌・30+張卡・14遺物・多種敵人 */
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
    page: () => tone(720, 0.06, 'sine', 0.03, 620),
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
    slime: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="38" ry="8" fill="rgba(0,0,0,0.4)"/>
      <path d="M24 96 Q20 46 60 42 Q100 46 96 96 Z" fill="#0ea5e9" stroke="#0c4a6e" stroke-width="3.5"/>
      <circle cx="48" cy="72" r="6" fill="#f0f9ff"/><circle cx="72" cy="72" r="6" fill="#f0f9ff"/>
      <circle cx="48" cy="73" r="2.5" fill="#0c4a6e"/><circle cx="72" cy="73" r="2.5" fill="#0c4a6e"/>
      <path d="M50 86 Q60 92 70 86" fill="none" stroke="#0c4a6e" stroke-width="3" stroke-linecap="round"/>
      <circle cx="40" cy="56" r="5" fill="rgba(255,255,255,0.5)"/>
    </svg>`,
    bandit: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="32" ry="7" fill="rgba(0,0,0,0.45)"/>
      <path d="M36 100 L44 44 L76 44 L84 100 Z" fill="#78350f" stroke="#3b1d09" stroke-width="3"/>
      <circle cx="60" cy="36" r="17" fill="#d6bfa3" stroke="#3b1d09" stroke-width="3"/>
      <rect x="42" y="30" width="36" height="8" rx="2" fill="#1f2937"/>
      <circle cx="52" cy="40" r="3" fill="#1f2937"/><circle cx="68" cy="40" r="3" fill="#1f2937"/>
      <polygon points="20,60 40,52 36,72" fill="#94a3b8" stroke="#1f2937" stroke-width="2.5"/>
      <rect x="78" y="52" width="10" height="30" rx="3" fill="#a16207" stroke="#3b1d09" stroke-width="2"/>
    </svg>`,
    bat: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="30" ry="6" fill="rgba(0,0,0,0.4)"/>
      <path d="M60 60 L18 40 L30 62 L14 70 L40 78 Z" fill="#4c1d95" stroke="#1e1b4b" stroke-width="3"/>
      <path d="M60 60 L102 40 L90 62 L106 70 L80 78 Z" fill="#4c1d95" stroke="#1e1b4b" stroke-width="3"/>
      <ellipse cx="60" cy="66" rx="18" ry="22" fill="#6d28d9" stroke="#1e1b4b" stroke-width="3"/>
      <polygon points="50,48 46,34 58,46" fill="#6d28d9" stroke="#1e1b4b" stroke-width="2.5"/>
      <polygon points="70,48 74,34 62,46" fill="#6d28d9" stroke="#1e1b4b" stroke-width="2.5"/>
      <circle cx="53" cy="60" r="4" fill="#fbbf24"/><circle cx="67" cy="60" r="4" fill="#fbbf24"/>
      <polygon points="54,74 58,82 62,74" fill="#f8fafc"/>
    </svg>`,
    spider: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="108" rx="34" ry="7" fill="rgba(0,0,0,0.45)"/>
      <g stroke="#3f1d0e" stroke-width="3.5" fill="none">
        <path d="M42 66 L20 46 M42 72 L14 66 M44 80 L22 90 M78 66 L100 46 M78 72 L106 66 M76 80 L98 90"/>
      </g>
      <ellipse cx="60" cy="72" rx="26" ry="22" fill="#7c2d12" stroke="#3f1d0e" stroke-width="3.5"/>
      <circle cx="60" cy="52" r="13" fill="#9a3412" stroke="#3f1d0e" stroke-width="3"/>
      <circle cx="55" cy="50" r="3" fill="#f87171"/><circle cx="65" cy="50" r="3" fill="#f87171"/>
      <circle cx="51" cy="55" r="2" fill="#f87171"/><circle cx="69" cy="55" r="2" fill="#f87171"/>
    </svg>`,
    wraith: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="110" rx="30" ry="6" fill="rgba(0,0,0,0.35)"/>
      <path d="M34 96 Q30 40 60 30 Q90 40 86 96 Q76 84 68 96 Q60 84 52 96 Q44 84 34 96 Z" fill="#0f172a" stroke="#312e81" stroke-width="3"/>
      <path d="M40 44 Q60 26 80 44 Q72 56 60 54 Q48 56 40 44 Z" fill="#1e293b"/>
      <circle cx="51" cy="48" r="4.5" fill="#67e8f9"/><circle cx="69" cy="48" r="4.5" fill="#67e8f9"/>
      <path d="M52 64 Q60 70 68 64" fill="none" stroke="#67e8f9" stroke-width="2.5"/>
    </svg>`,
    hydra: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="110" rx="42" ry="8" fill="rgba(0,0,0,0.5)"/>
      <ellipse cx="60" cy="92" rx="36" ry="16" fill="#166534" stroke="#052e16" stroke-width="3.5"/>
      <path d="M40 88 Q30 50 24 34" fill="none" stroke="#16a34a" stroke-width="10" stroke-linecap="round"/>
      <path d="M60 86 Q60 46 60 28" fill="none" stroke="#16a34a" stroke-width="10" stroke-linecap="round"/>
      <path d="M80 88 Q90 50 96 34" fill="none" stroke="#16a34a" stroke-width="10" stroke-linecap="round"/>
      <circle cx="24" cy="30" r="9" fill="#22c55e" stroke="#052e16" stroke-width="2.5"/>
      <circle cx="60" cy="24" r="10" fill="#22c55e" stroke="#052e16" stroke-width="2.5"/>
      <circle cx="96" cy="30" r="9" fill="#22c55e" stroke="#052e16" stroke-width="2.5"/>
      <circle cx="21" cy="28" r="2.5" fill="#fde047"/><circle cx="57" cy="22" r="2.5" fill="#fde047"/><circle cx="93" cy="28" r="2.5" fill="#fde047"/>
    </svg>`,
    lich: `<svg viewBox="0 0 120 120">
      <ellipse cx="60" cy="110" rx="36" ry="8" fill="rgba(0,0,0,0.55)"/>
      <path d="M30 102 L44 40 L76 40 L90 102 Z" fill="#0f2f2f" stroke="#041414" stroke-width="3.5"/>
      <path d="M38 42 Q60 14 82 42 Z" fill="#134e4a" stroke="#041414" stroke-width="3"/>
      <circle cx="60" cy="40" r="16" fill="#e7e5e4" stroke="#041414" stroke-width="3"/>
      <circle cx="53" cy="40" r="4.5" fill="#22d3ee"/><circle cx="67" cy="40" r="4.5" fill="#22d3ee"/>
      <path d="M52 50 L58 46 L64 50 L70 46" fill="none" stroke="#041414" stroke-width="2.5"/>
      <circle cx="26" cy="52" r="9" fill="#22d3ee" stroke="#041414" stroke-width="2.5"/>
      <circle cx="94" cy="52" r="9" fill="#22d3ee" stroke="#041414" stroke-width="2.5"/>
    </svg>`,
  };

  /* ---------- 卡牌池（22 種可收集卡 + 2 種負面狀態牌） ---------- */
  const CARD_DEFS = [
    { id: 'strike',     type: 'atk',   name: '斬擊',     icon: '🗡️', cost: 1, dmg: 6,  desc: '造成 6 點傷害' },
    { id: 'bash',       type: 'atk',   name: '破甲重擊', icon: '🪓', cost: 2, dmg: 11, weak: 2, desc: '造成 11 傷害，施加 2 層易傷' },
    { id: 'poke',       type: 'atk',   name: '疾刺',     icon: '⚡', cost: 1, dmg: 5,  draw: 1, desc: '造成 5 傷害，抽 1 張牌' },
    { id: 'flurry',     type: 'atk',   name: '連環突刺', icon: '⚔️', cost: 1, dmg: 4,  hits: 3, desc: '造成 4×3 三段傷害（吃滿力量）' },
    { id: 'defend',     type: 'blk',   name: '防禦',     icon: '🛡️', cost: 1, block: 7, desc: '獲得 7 點護盾' },
    { id: 'shieldBash', type: 'atk',   name: '盾衝',     icon: '🧱', cost: 2, dmg: 8,  block: 8, desc: '造成 8 傷害並獲得 8 護盾' },
    { id: 'bodySlam',   type: 'atk',   name: '鐵壁反震', icon: '💥', cost: 1, slam: true, desc: '造成等同「當前護盾值」的傷害' },
    { id: 'fireball',   type: 'atk',   name: '火球術',   icon: '🔥', cost: 2, dmg: 15, desc: '造成 15 點傷害' },
    { id: 'thunder',    type: 'atk',   name: '雷霆裁決', icon: '🌩️', cost: 3, dmg: 28, desc: '造成 28 點高額傷害' },
    { id: 'heal',       type: 'skill', name: '聖光癒',   icon: '💚', cost: 2, heal: 12, exhaust: true, desc: '恢復 12 生命（消耗）' },
    { id: 'cleanse',    type: 'blk',   name: '淨化聖盾', icon: '✨', cost: 1, block: 11, cleanse: true, desc: '獲得 11 護盾並清除自身中毒與易傷' },
    { id: 'rage',       type: 'power', name: '狂暴戰意', icon: '💢', cost: 1, str: 3,  exhaust: true, desc: '本場力量 +3（消耗）' },
    { id: 'bloodPact',  type: 'power', name: '血祭狂怒', icon: '🩸', cost: 0, selfDmg: 4, energyGain: 2, str: 2, exhaust: true, desc: '0費：自損4血，獲+2能量、力量+2（消耗）' },
    { id: 'adrenaline', type: 'skill', name: '腎上腺素', icon: '💉', cost: 0, energyGain: 2, draw: 2, exhaust: true, desc: '0費：獲得 +2 能量並抽 2 張牌（消耗）' },
    { id: 'weaken',     type: 'skill', name: '洞察破綻', icon: '🎯', cost: 1, dmg: 5,  weak: 3, desc: '造成 5 傷害，施加 3 層易傷' },
    { id: 'venom',      type: 'skill', name: '劇毒匕首', icon: '🧪', cost: 1, dmg: 4,  poison: 5, desc: '造成 4 傷害並施加 5 層中毒' },
    { id: 'catalyst',   type: 'skill', name: '劇毒引爆', icon: '☠️', cost: 1, doublePoison: true, exhaust: true, desc: '使敵人中毒層數翻倍！（消耗）' },
    { id: 'quake',      type: 'atk',   name: '裂地重斬', icon: '🌋', cost: 2, dmg: 20, exhaust: true, desc: '造成 20 傷害（消耗）' },
    { id: 'fortify',    type: 'blk',   name: '鋼鐵壁壘', icon: '🏰', cost: 2, block: 16, desc: '獲得 16 點護盾' },
    { id: 'bulwark',    type: 'blk',   name: '保命要壘', icon: '🛡️', cost: 2, block: 22, draw: 1, desc: '應急保命：獲得 22 護盾並抽 1 張' },
    { id: 'secondWind', type: 'power', name: '回春調息', icon: '🌿', cost: 1, blockPerTurn: 3, heal: 4, exhaust: true, desc: '保命：立即回 4 血，且之後每回合 +3 護盾（消耗）' },
    { id: 'pierce',     type: 'atk',   name: '穿甲魔箭', icon: '🏹', cost: 2, dmg: 16, pierce: true, desc: '無視護盾造成 16 傷害' },
    { id: 'soul',       type: 'atk',   name: '噬魂斬',   icon: '👻', cost: 1, dmg: 8,  drain: 5, desc: '造成 8 傷害並吸血 5 點' },
    { id: 'storm',      type: 'skill', name: '靈風連擊', icon: '🌪️', cost: 0, dmg: 4,  draw: 2, desc: '0 費：造成 4 傷害並抽 2 張牌' },
    { id: 'doubleEdge', type: 'atk',   name: '雙刃劍',   icon: '🗡️', cost: 1, dmg: 14, selfDmg: 3, desc: '造成 14 傷害，但自損 3 血' },
    { id: 'rally',      type: 'power', name: '戰吼鼓舞', icon: '📣', cost: 1, str: 1, block: 5, draw: 1, desc: '力量+1、護盾+5、抽 1 張（本場）' },
    { id: 'mirror',     type: 'blk',   name: '鏡像反制', icon: '🪞', cost: 1, block: 5, reflect: 4, desc: '獲得 5 護盾，本回合反彈 4 傷害' },
    { id: 'ritual',     type: 'power', name: '黑暗儀式', icon: '📖', cost: 1, energyPerTurn: 1, exhaust: true, desc: '之後每回合 +1 能量（消耗）' },
    { id: 'metallic',   type: 'blk',   name: '金屬化',   icon: '🔩', cost: 1, blockPerTurn: 4, exhaust: true, desc: '之後每回合開局 +4 護盾（消耗）' },
    { id: 'intangible', type: 'skill', name: '無形之軀', icon: '🌫️', cost: 2, intangible: 2, exhaust: true, desc: '2 回合内所受傷害減至 1（消耗）' },
    { id: 'relicStrike',type: 'atk',   name: '遺物重擊', icon: '🔮', cost: 2, dmg: 10, gainGold: 8, desc: '造成 10 傷害並獲得 8 金幣' },
    { id: 'feed',       type: 'atk',   name: '吞噬',     icon: '🦈', cost: 1, dmg: 9, maxHpGain: 2, exhaust: true, desc: '造成 9 傷害，本場最大生命 +2（消耗）' },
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
    { id: 'coffee',   name: '永動咖啡', icon: '☕', desc: '每場戰鬥第一回合能量 +2' },
    { id: 'pinecone', name: '尖刺松果', icon: '🌰', desc: '每場開局對敵人施加 3 層中毒' },
    { id: 'clockwork',name: '發條齒輪', icon: '⚙️', desc: '每場戰鬥第 3 回合開始额外抽 2 張牌' },
    { id: 'charm',    name: '魅惑護符', icon: '📿', desc: '每次獲得金幣额外 +20%' },
    { id: 'bandage',  name: '繃帶',     icon: '🩹', desc: '戰鬥外每層额外恢復 3 生命' },
    { id: 'd6',       name: '幸运骰子', icon: '🎲', desc: '精英/商店金幣奖励翻倍' },
    { id: 'orb',      name: '均衡寶珠', icon: '🔮', desc: '每场勝利後随机 1 張手牌永久+1升級傾向（最大生命+3）' },
  ];

  /* ---------- 敵人圖鑑（依行為標籤生成意圖） ---------- */
  const ENEMY_DEFS = {
    imp:      { name: '影小鬼',       svg: 'imp',       hp: 30,  min: 6,  max: 9 },
    slime:    { name: '史莱姆',       svg: 'slime',     hp: 34,  min: 5,  max: 8,  splitBias: true },
    bat:      { name: '血蝠群',       svg: 'bat',       hp: 26,  min: 4,  max: 6,  multiHit: 2 },
    bandit:   { name: '攞路山賊',     svg: 'bandit',    hp: 40,  min: 7,  max: 10, goldBias: true },
    ghoul:    { name: '地牢食屍鬼',   svg: 'ghoul',     hp: 42,  min: 8,  max: 11, poisonBias: true },
    spider:   { name: '墓穴巨蛛',     svg: 'spider',    hp: 38,  min: 6,  max: 9,  poisonBias: true, webBias: true },
    archer:   { name: '暗影弓手',     svg: 'archer',    hp: 48,  min: 8,  max: 11, vulnBias: true },
    assassin: { name: '血刃刺客',     svg: 'assassin',  hp: 56,  min: 6,  max: 8,  elite: true, multiHit: 2 },
    venomMage:{ name: '劇毒術士',     svg: 'venomMage', hp: 72,  min: 9,  max: 13, poisonBias: true },
    wraith:   { name: '哀嚎亡魂',     svg: 'wraith',    hp: 64,  min: 8,  max: 11, curseBias: true, drainBias: true },
    necro:    { name: '虛空死靈法師', svg: 'necro',     hp: 88,  min: 11, max: 15, elite: true, curseBias: true },
    knight:   { name: '煉獄重騎士',   svg: 'knight',    hp: 90,  min: 10, max: 14, heavyBlock: true },
    golem:    { name: '黑曜石巨像',   svg: 'golem',     hp: 102, min: 11, max: 16, elite: true, heavyBlock: true },
    cerberus: { name: '雙頭地獄犬',   svg: 'cerberus',  hp: 115, min: 5,  max: 7,  elite: true, multiHit: 3 },
    hydra:    { name: '沼澤九頭蛇',   svg: 'hydra',     hp: 120, min: 8,  max: 11, elite: true, multiHit: 3, poisonBias: true },
    lich:     { name: '霜寒巫妖',     svg: 'lich',      hp: 110, min: 10, max: 14, elite: true, curseBias: true, vulnBias: true },
    bossGate: { name: '深淵守門人',   svg: 'knight',    hp: 150, min: 12, max: 16, elite: true, heavyBlock: true, isGate: true },
    boss:     { name: '深淵暗影龍王', svg: 'boss',      hp: 210, min: 13, max: 18, elite: true, isFinalBoss: true },
  };

  /* ---------- 難度配置（影醒之前皆可選，影響敵人强度與獎勵） ---------- */
  const DIFFS = {
    dawn:  { key:'dawn',  name: '晨曦・輕鬆', icon:'🌱', hpMul:0.82, atkMul:0.82, goldMul:0.9,  desc:'敵人较弱，適合熟悉系統' },
    normal:{ key:'normal',name: '標準・平衡', icon:'⚔️', hpMul:1.0,  atkMul:1.0,  goldMul:1.0,  desc:'設計師預設的平衡體驗' },
    abyss: { key:'abyss', name: '深淵・困難', icon:'🔥', hpMul:1.22, atkMul:1.16, goldMul:1.25, startCurse:1, desc:'敵人更硬更痛，開局附带 1 張詛咒' },
    death: { key:'death', name: '死亡・夢魘', icon:'💀', hpMul:1.5,  atkMul:1.35, goldMul:1.5,  startCurse:2, permadeath:true, desc:'殘酷難度、HP上限-10，資源一次（永久死亡）' },
  };

  /* ---------- 局外成長（元升級）— 以完成局數解锁的永久强化 ---------- */
  const META_DEFS = [
    { id:'mhp',   name:'靈魂耐久', icon:'❤️', desc:'起始最大生命 +6',            costs:[2,4,6,8],  step:6 },
    { id:'mgold', name:'先祖寶庫', icon:'💰', desc:'起始金幣 +25',                costs:[1,3,5],     step:25 },
    { id:'mcard', name:'初階武技', icon:'🃏', desc:'初始牌組多 1 張強化羣卡',        costs:[3,6],       step:1 },
    { id:'mrelic',name:'命運行囊', icon:'🎁', desc:'每局開始隨機獲得 1 件遺物',      costs:[8],         step:1 },
    { id:'mheal', name:'戰地急救', icon:'⛑️', desc:'每场戰鬥胜利後多回 3 生命',      costs:[2,4,6],     step:3 },
    { id:'mshop', name:'商人入脈', icon:'🏷️', desc:'商店所有商品 -15% 價格',          costs:[3,5],       step:1 },
  ];


  const TYPE_COLOR = {
    atk:   '#ff6b5e',
    blk:   '#5ec8ff',
    skill: '#c794ff',
    power: '#ffd36b',
    curse: '#64748b',
  };
  const TYPE_LABEL = { atk: '攻擊', blk: '防禦', skill: '技能', power: '能力', curse: '詛咒' };

  let G = null;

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
    c.desc = '【已強化】' + c.desc.replace(/\d+/, (m) => {
      if (c.dmg) return c.dmg;
      if (c.block) return c.block;
      return m;
    });
    return true;
  }

  function metaLv(id) {
    return (META && META[id]) || 0;
  }

  function makeStarterDeck() {
    const byId = (id) => cloneCard(CARD_DEFS.find((c) => c.id === id));
    const deck = [
      byId('strike'), byId('strike'), byId('strike'), byId('strike'),
      byId('defend'), byId('defend'), byId('defend'), byId('defend'),
      byId('bash'), byId('venom'), byId('cleanse'), byId('soul'), byId('bulwark'),
    ];
    // 元升級：初始牌組多 N 張強化羣卡（斬擊+）
    const extra = metaLv('mcard');
    for (let i = 0; i < extra; i++) {
      const c = byId('strike');
      upgradeCardObj(c);
      deck.push(c);
    }
    return deck;
  }

  function freshState(diffKey) {
    const diff = DIFFS[diffKey] || DIFFS.normal;
    const startHp = 80 + metaLv('mhp') * 6 - (diff.key === 'death' ? 10 : 0);
    const st = {
      diff,
      run: G ? (G.run || 1) : 1,
      floor: 1,
      depth: 1,
      maxDepth: 15,
      gold: 20 + metaLv('mgold') * 25,
      hero: { hp: startHp, maxHp: startHp, block: 0, strength: 0, vulnerable: 0, poison: 0, energy: 3, maxEnergy: 3, intangible: 0, reflect: 0, blockPerTurn: 0, energyPerTurn: 0 },
      masterDeck: makeStarterDeck(),
      hand: [], draw: [], discard: [], exhaust: [],
      enemy: null,
      enemyList: [],
      target: 0,
      artifacts: new Set(),
      node: null,
      turnCount: 0,
      inBattle: false,
      busy: false,
      over: false,
    };
    // 难度：開局附帶詛咒牌
    for (let i = 0; i < (diff.startCurse || 0); i++) st.masterDeck.push(cloneCard(CURSE_CARD));
    st.storySeen = {};
    return st;
  }

  /* ===================================================================
     劇情系統：世界觀、角色、各層旁白、BOSS 對話、多結局
     =================================================================== */
  const LORE = {
    premise: `千年前，一座黑塔自地平線升起，世人稱它為 <b style="color:#f4d68a">Shadow 尖塔</b>。塔頂封印著「<b style="color:#f4d68a">深淵之眼</b>」——凝視即瘋狂、甦醒即終末的力量。相傳每百年，尖塔會試煉一名攀塔者：通過者得償所願，失敗者化為塔中陰影。<br><br>今夜，你踏碎了塔門的塵封。你為何而來？又願意為此付出多少？`,
  };
  const HEROES = {
    ash:   { icon: '🗡️', name: '亞修・灰燼', title: '復仇劍士',
      bio: '尖塔燃盡了我的故鄉與妹妹。這一次，我要讓它連同塔頂的偽神，一起燒成灰。' },
    lian:  { icon: '🕯️', name: '莉安・燼心', title: '贖罪牧師',
      bio: '我曾是侍奉尖塔的祭司，親手鬆開了封印的裂縫。贖罪只有一條路——把黑暗封回它該在的地方。' },
    vagab: { icon: '🎭', name: '旅人・無名', title: '貪婪尋寶人',
      bio: '財寶？秘密？長生？尖塔什麼都有。我只是個愛撿便宜旅人——別問我代價，我付得起。' },
  };
  const MENTOR = { icon: '🏮', name: '提燈幽影', line: '又一個不知死活攀上來的靈魂……罷了。我提著盞燈，替你照亮到塔頂最後一階。記住：塔會試探你的貪婪，也會放大你的恐懼。' };

  const ACT_OF = (d) => d <= 5 ? 1 : d <= 10 ? 2 : 3;
  const ACT_NAMES = { 1: '第一幕・石造底層', 2: '第二幕・血月迴廊', 3: '第三幕・深淵頂層' };

  // 各層「第一次抵達」時的剧情旁白（推進世界觀與動機）
  const STORY = {
    1: { who: MENTOR, text: '鐵門在身後轟然閉合。你聽見頭頂傳來沉穩的心跳，像整座塔本身在呼吸。攀塔者，別回頭——往上，別回頭。' },
    2: { who: MENTOR, text: '牆上的燭火無風自滅。你明白了：尖塔不歡迎生者。它會派出被它吞噬的亡魂，試探你的成色。' },
    3: { who: MENTOR, text: '空氣開始腐臭——是血的味道。越往上，被尖塔吞噬的強者越多，它們的怨念凝成了守關的魔物。' },
    5: { who: MENTOR, text: '底層已被你踩在腳下。抬頭，血月正懸在迴廊盡頭。真正的試煉，現在才要開始。' },
    6: { who: MENTOR, text: '血月之下，時間在這裡是黏稠的。你開始聽見自己的腳步聲，從未來某處傳回——那是失敗的你。' },
    8: { who: MENTOR, text: '一具屍體靠在牆邊，胸前插著你似曾相識的兵刃。提燈幽影低聲說：『每個攀塔者，最後都會遇見自己。』' },
    10:{ who: MENTOR, text: '深淵之門現出輪廓。門後傳來妹妹——不，是你心底最深渴望的声音。尖塔讀取了你，正用你最想要的東西設局。' },
    12:{ who: MENTOR, text: '頂層的階梯由白骨鋪成。再無退路。你所殺的一切、所捨的一切，都在為你鋪向塔頂。' },
    13:{ who: MENTOR, text: '守門人在頂階甬道等你。它是尖塔的最後一道锁，也是深淵之眼的看守。過了它，你將直面『渴望本身』。' },
    14:{ who: MENTOR, text: '門開了。深淵暗影龍王盤踞於渴望與瘋狂之間。它睜開眼的瞬間，你會看見自己最想要的一切。別相信眼睛。' },
  };

  const FINAL_BOSS_LINES = {
    phase1: '你們這些攀塔者，從不問我究竟是什麼——只顧揮劍。我是你們每個人心底的渴望。越想要，就越像我。',
    phase2: '好……好！你竟敢直視我、還不肯跪下！那就睜大眼睛看清楚——我，就是你拚命想成為的東西！',
  };

  // 依英雄與難度，決定結局文案（三幕式收束）
  function buildEnding(win, diff) {
    const h = G.heroChar || HEROES.ash;
    if (!win) {
      return { mark: '💀', title: '你倒在了攀登的路上',
        text: `「${h.name}」的提燈熄滅了。尖塔又吞下了一個靈魂，牆上多了一道新的影子。但你聽見——遠處，又有新的腳步聲踏碎了塵封。也許下一世，你會做出不同的選擇。<br><br><i>死亡不是終結，只是重新開始。回到主菜单，再次攀塔。</i>` };
    }
    const winTexts = {
      ash:   `龍王崩解成灰燼，故鄉的仇、妹妹的怨，終於隨著塔頂的風散盡。你收劍而立——复仇已了，但你还活著。往後的路，要為什麼而走？`,
      lian:  `深淵之眼重新閉合，裂縫被你以血封回。你不再是那個鬆開封印的罪人。晨光穿透塔尖，這是百年來，尖塔第一次有了光。`,
      vagab: `你將「深淵之眼」揣進懷裡，它低語著要給你無限的財富與秘密。你笑了——終於有个東西，比你更貪婪。你得著了渴望，也永遠成了尖塔新的主人。`,
    };
    return { mark: '👑', title: `深淵之眼，已被你${diff.key === 'death' ? '以噩夢之姿征服' : '征服'}`,
      text: `${winTexts[h.id] || winTexts.ash}<br><br><i>「${h.name}」・${h.title}，攀塔者傳說再添一頁。</i>` };
  }

  // 通用劇情對話框：用主彈窗呈現，可選「下一段」連結多句
  function showStory(o) {
    hideTopbar();
    $('rewardCards').classList.add('hidden');
    $('modalTitle').innerHTML = o.title || '';
    $('modalDesc').innerHTML = '';
    const who = o.who;
    const avatar = who ? `<div style="display:flex;align-items:center;justify-content:center;gap:10px;margin:4px 0 14px">
        <div style="font-size:40px;line-height:1;filter:drop-shadow(0 2px 6px rgba(0,0,0,.6))">${who.icon}</div>
        <div style="text-align:left"><div style="color:#f4d68a;font-weight:700;letter-spacing:1px">${who.name}</div>
        <div style="font-size:.72rem;color:#9aa3b8">${who.title || ''}</div></div></div>` : '';
    $('modalBody').innerHTML = `<div class="story-box" style="text-align:left;font-size:.92rem;line-height:1.75;color:#e6e9f2;background:linear-gradient(180deg,#221b30,#181224);border:1px solid #3a2f4d;border-radius:12px;padding:14px 16px;margin:6px 0 4px;box-shadow:inset 0 0 24px rgba(0,0,0,.35)">${avatar}${o.text}</div>`;
    const ok = $('modalOkBtn');
    ok.textContent = o.nextBtn ? o.nextBtn : '繼續 ➔';
    ok.onclick = o.onNext ? o.onNext : () => { $('modalOverlay').classList.add('hidden'); showMap(); };
    $('modalOverlay').classList.remove('hidden');
  }

  // 抵達地圖前：若該層有未讀剧情，先播剧情再進地圖
  function maybeStoryThenMap() {
    if (G.storySeen && G.storySeen[G.depth]) { showMap(); return; }
    const st = STORY[G.depth];
    if (!st) { showMap(); return; }
    if (G.storySeen) G.storySeen[G.depth] = true;
    sfx.page && sfx.page();
    showStory({
      title: `${ACT_NAMES[ACT_OF(G.depth)]}・第 ${G.depth} 層`,
      who: st.who, text: st.text, nextBtn: '繼續前行 ➔',
      onNext: () => { $('modalOverlay').classList.add('hidden'); showMap(); },
    });
  }

  /* ---------- 金幣/回血辅助（考慮遗物與元升級） ---------- */
  /* 金幣即時同步到頂欄 + 目前彈窗描述 */
  function syncGold() {
    const gv = $('goldVal'); if (gv) gv.textContent = G.gold;
    const md = $('modalDesc');
    if (md && !G.inBattle && /金幣/.test(md.textContent || '')) md.textContent = (md.textContent || '').replace(/金幣\s*\d+/, '金幣 ' + G.gold);
  }

  function addGold(amount) {
    let g = amount;
    if (G.artifacts.has('charm')) g = Math.round(g * 1.2);
    G.gold += g;
    syncGold();
    return g;
  }

  function relicHeal() {
    // 重新平衡：每場戰鬥後基礎回血 8 → 12，讓長局不致於純粹消耗致死
    return 12 + (metaLv('mheal') * 3) + (G.artifacts.has('vital') ? 10 : 0);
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

  /* 傷害/效果飄字 + 命中閃光 */
  function floatOn(targetId, text, kind) {
    const host = $(targetId) || $('enemyArea');
    if (!host || !document.body) return;
    try {
      const s = host.getBoundingClientRect();
      const f = document.createElement('div');
      f.className = 'float-num ' + (kind || '');
      f.textContent = text;
      f.style.left = (s.left + s.width * 0.5 + (Math.random() * 26 - 13)) + 'px';
      f.style.top = (s.top + s.height * 0.30) + 'px';
      document.body.appendChild(f);
      setTimeout(() => { if (f && f.parentNode) f.parentNode.removeChild(f); }, 900);
    } catch (e) {}
  }
  function sparkOn(targetId) {
    const host = $(targetId);
    if (!host) return;
    host.classList.remove('spark'); void host.offsetWidth; host.classList.add('spark');
    setTimeout(() => host.classList.remove('spark'), 320);
  }
  function floatOnEnemy(i, text, kind) { floatOn('enemySlot' + i, text, kind); sparkOn('esSprite' + i); }
  function floatOnHero(text, kind) { floatOn('heroSprite', text, kind); }

  /* ---------- 進階敵人意圖 AI（含多段連擊、施易傷、塞詛咒、BOSS 覺醒） ---------- */
  function nextIntent(forced) {
    const e = forced || currentTarget();
    if (!e) return { type: 'attack', value: 0 };
    const def = e.def;
    const r = Math.random();

    if (def.isFinalBoss && e.phase === 2 && r < 0.45) {
      return { type: 'multi', hits: 2, value: rand(11, 15) };
    }
    if (def.webBias && r < 0.22) {
      return { type: 'web', value: rand(4, 7) };   // 蛛网：攻擊+塞灼傷（占手）
    }
    if (def.drainBias && r < 0.28) {
      return { type: 'drain', value: rand(e.min, e.max) };  // 吸血攻擊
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
    if (def.poisonBias && r < 0.40) {
      return { type: 'poison', value: rand(3, 6) };
    }
    if (r < 0.62) return { type: 'attack', value: rand(e.min, e.max) };
    if (r < 0.80) return { type: 'block', value: rand(8, 14) };
    return { type: 'buff', value: rand(2, 4) };
  }

  /* ---------- 常量配置：節點類型 / 敵人生成池 ---------- */
  const NODE_TYPES = {
    battle:   { label: '普通戰', icon: '⚔️', color: '#e2e8f0', note: '一般敵人・穩定金幣與選卡' },
    elite:    { label: '精英戰', icon: '👹', color: '#ef4444', note: '高風險高回報・必掉落遗物' },
    shop:     { label: '商店',   icon: '🎒', color: '#38bdf8', note: '金幣買卡/遗物/服血/去牌' },
    camp:     { label: '營火',   icon: '🔥', color: '#22c55e', note: '服血 / 鍛造升級 / -remove 牌' },
    event:    { label: '神秘事件', icon: '❓', color: '#c794ff', note: '风险与回报的抉擇' },
    treasure: { label: '寶藏室', icon: '💎', color: '#fbbf24', note: '免费金幣與可能遗物' },
    boss:     { label: 'BOSS',  icon: '👹', color: '#f97316', note: '守門人 / 終極BOSS' },
  };
  const NORMAL_POOL = {
    1: ['imp', 'slime'], 2: ['imp', 'bat'], 3: ['slime', 'bandit', 'bat'], 4: ['bandit', 'spider', 'archer'],
    5: ['archer', 'ghoul', 'venomMage'], 6: ['archer', 'venomMage', 'spider'], 7: ['wraith', 'venomMage', 'knight'],
    8: ['wraith', 'knight', 'archer'], 9: ['knight', 'wraith', 'venomMage'], 10: ['knight', 'wraith'],
    11: ['knight', 'wraith'], 12: ['wraith', 'knight'], 13: ['knight', 'wraith'], 14: ['wraith'],
  };
  const ELITE_POOL = {
    3: ['assassin'], 4: ['assassin'], 5: ['golem', 'necro'], 6: ['necro', 'hydra'], 7: ['hydra', 'lich', 'necro'],
    8: ['golem', 'lich', 'hydra'], 9: ['lich', 'cerberus', 'necro'], 10: ['cerberus', 'lich', 'hydra'],
    11: ['cerberus', 'lich'], 12: ['lich', 'cerberus'], 13: ['cerberus', 'lich'], 14: ['lich'],
  };
  const BOSS_POOL = { combos: { 14: [['imp', 'imp'], ['bat', 'slime']] }, 15: ['boss'] };

  /* ----------  encounter 生成（依节点类型+深度+難度） ---------- */
  function makeEnemy(key, depth) {
    const d = ENEMY_DEFS[key];
    const df = G.diff;
    // 重新平衡：敵人 HP 縮放由 +9%/層降到 +4.5%/層（避免高層變牆）
    const hp = Math.max(8, Math.round(d.hp * (1 + 0.045 * (depth - 1)) * df.hpMul));
    // 重新平衡：敵人傷害不再隨樓層縮放（只吃難度倍率），避免高層多敵疊傷秒人
    const min = Math.max(2, Math.round(d.min * df.atkMul));
    const max = Math.max(min, Math.round(d.max * df.atkMul));
    return { def: d, name: d.name, svg: d.svg, maxHp: hp, hp, block: 0, strength: 0, poison: 0, vulnerable: 0, phase: 1, min, max, intent: null };
  }
  function pickEnemyKey(pool, depth) {
    let keys = (pool && (pool[depth] || (pool.combos && pool.combos[depth]))) || ['imp'];
    if (Array.isArray(keys[0])) keys = keys[rand(0, keys.length - 1)];
    return keys[rand(0, keys.length - 1)];
  }

  function generateEncounter(node) {
    const d = node.depth;
    const kind = (node.kind === 'elite' || node.kind === 'boss') ? node.kind : 'normal';
    const R = { normal: NORMAL_POOL, elite: ELITE_POOL, boss: BOSS_POOL }[kind];
    if (!R) { node.enemies = [makeEnemy('imp', d)]; return; }
    if (kind === 'boss') {
      const key = d >= G.maxDepth ? 'boss' : 'bossGate';
      node.enemies = key === 'boss' && Math.random() < 0.5 ? [makeEnemy('imp', d), makeEnemy('imp', d)] : [makeEnemy(key, d)];
      return;
    }
    // 重新平衡：限制同時敵人數量，高層不再 50% 双敵人（避免疊傷秒人）
    const combos = d >= 7 ? 0.30 : d >= 4 ? 0.22 : 0.12;
    node.enemies = Math.random() < combos ? [makeEnemy(pickEnemyKey(R, d), d), makeEnemy(pickEnemyKey(R, d), d)] : [makeEnemy(pickEnemyKey(R, d), d)];
  }

  function enemyLabel(node) {
    if (node.kind === 'boss') return node.depth >= G.maxDepth ? '🐉 終極BOSS' : '👹 守門人';
    return node.kind === 'elite' ? '精英' : '普通';
  }

  const NODE_FLAVOR = {
    battle: ['被塔吞噬的亡魂擋住了去路——避不開了。', '前方有呼救聲，但那可能是誘餌。', '血腥味提示：這裡剛發生過戰鬥。'],
    elite: ['一股強大的怨念盤踞於此，但它的遺物令人眼饞。', '高風險、高回報——強者留下的遺產。', '傳聞這層的精英，從無人生還。'],
    shop: ['燭光下，一個看不清面目的商人向你招手。', '他似乎不急著賺錢，更像在收集故事。', '「活著進來，活著出去，就赚了。」'],
    camp: ['一簇安全的火光——尖塔裡難得的喘息。', '你可以在這裡療傷、鍛造，或捨去什麼。', '坐下來，別睡太深。'],
    event: ['一道岔路，與一個選擇。每個選擇都有代價。', '牆上刻著前人留下的警告，也留下誘惑。', '有些事，聽起來太好，以至於不像真的。'],
    treasure: ['無守衛的寶箱？要嘛是運氣，要嘛是陷阱。', '金光從縫隙滲出，你吞了口口水。', '不用戰鬥的意外之財。'],
    boss: ['守門人擋住了通往塔頂的路。必經之一戰。', '它不說話，只是把門關得更緊。'],
  };
  function pickFlavor(kind) { const a = NODE_FLAVOR[kind]; return a && a.length ? a[rand(0, a.length - 1)] : ''; }

  /* ---------- 分叉地圖：每層生成 2~3 個可选节点（风险/回报取舍） ---------- */
  function nextChoices() {
    const d = G.depth;
    if (d >= G.maxDepth) return [{ key: 'boss', kind: 'boss', label: '終極BOSS', icon: '🐉', color: '#f97316', note: '深淵暗影龍王' }];
    if (d === G.maxDepth - 1) return [{ key: 'boss', kind: 'boss', label: '守門人', icon: '👹', color: '#f97316', note: 'BOSS 前哨・必經精英' }];
    if (d === 1) return [{ key: 'battle', kind: 'battle', label: '初戰', icon: '⚔️', color: '#e2e8f0', note: '热身・必經' }];
    if (d === G.maxDepth - 2) return [{ key: 'camp', kind: 'camp', label: '山頂營火', icon: '🔥', color: '#22c55e', note: 'BOSS 前休整・必經' }];
    const BOSS_D = [G.maxDepth - 1, G.maxDepth];
    let ks = [];
    if (BOSS_D.includes(d + 1)) {
      ks = ['camp', 'event'];
    } else {
      const roll = Math.random();
      if (roll < 0.4) ks = ['battle', 'elite', 'shop'];
      else if (roll < 0.65) ks = ['elite', 'event'];
      else if (roll < 0.82) ks = ['battle', 'camp'];
      else if (roll < 0.9) ks = ['treasure'];
      else ks = ['battle', 'event', 'camp'];
    }
    ks = shuffle(ks).slice(0, 3);
    return ks.map((k) => ({ ...NODE_TYPES[k], key: k, kind: k }));
  }

  function showMap() {
    if (G.over) return;
    G.inBattle = false;
    G.busy = false;
    G.enemy = null;
    const choices = nextChoices();
    $('modalTitle').textContent = `🗺️ 第 ${G.depth} 層・選擇道路`;
    $('modalDesc').textContent = `生命 ${G.hero.hp}/${G.hero.maxHp} ｜ 金幣 ${G.gold} ｜ 距頂層還有 ${G.maxDepth - G.depth} 層（共 ${G.maxDepth} 層）`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');
    $('modalBody').innerHTML = `<p class="modal-desc">⚔️普通戰・👹精英(高風險高回報+遗物)・🎒商店・🔥營火(回血/鍛造/升級)・❓事件・💎寶藏・👹守門人(BOSS前必經)<br><span style="color:#8b93a8;font-size:.92em">💡 血少就繞開精英、多選營火與寶藏。牌組越精簡越強。</span> <span style="cursor:pointer;color:#9aa3b8;text-decoration:underline" onclick="window.__showHelp && window.__showHelp('map')">📖 玩法說明</span></p>`;
    choices.forEach((ch) => {
      const el = document.createElement('div');
      el.className = 'card';
      el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:${ch.color}"><div style="font-size:34px;margin-top:6px">${ch.icon}</div><strong>${ch.label}</strong><div style="font-size:11px;color:#cbd5e1;line-height:1.4">${ch.note}</div><div style="font-size:10px;color:#8b93a8;font-style:italic;line-height:1.35;padding:0 6px;margin-top:2px">「${pickFlavor(ch.kind)}」</div></div>`;
      el.onclick = () => { $('rewardCards').classList.add('hidden'); $('modalOverlay').classList.add('hidden'); enterNode(ch); };
      rc.appendChild(el);
    });
    const ok = $('modalOkBtn');
    ok.textContent = '查看目前牌組/遗物';
    ok.onclick = () => { $('rewardCards').classList.add('hidden'); showMasterDeck(); };
    $('modalOverlay').classList.remove('hidden');
  }

  function showMasterDeck() {
    $('modalTitle').textContent = '🃏 目前牌組與遗物';
    const counts = {};
    G.masterDeck.forEach((c) => { const k = c.name; counts[k] = counts[k] || { c, n: 0 }; counts[k].n++; });
    const cardStr = Object.values(counts).map((x) => `${x.c.icon} ${x.c.name}${x.n > 1 ? ' ×' + x.n : ''}`).join('　');
    const relics = [...G.artifacts].map((id) => { const a = ARTIFACT_DEFS.find((x) => x.id === id); return a ? `${a.icon} ${a.name}` : ''; }).join('　') || '（尚無遗物）';
    $('rewardCards').classList.add('hidden');
    $('modalBody').innerHTML = `<div class="modal-desc"><b>牌組（${G.masterDeck.length} 張）</b><br>${cardStr}<br><br><b>遗物</b><br>${relics}</div>`;
    const ok = $('modalOkBtn');
    ok.textContent = '返回地圖';
    ok.onclick = () => showMap();
    $('modalOverlay').classList.remove('hidden');
  }

  function enterNode(ch) {
    G.node = { kind: ch.kind, depth: G.depth };
    if (ch.kind === 'camp') { openCampfireModal(); return; }
    if (ch.kind === 'shop') { openShop(); return; }
    if (ch.kind === 'event') { runEvent(); return; }
    if (ch.kind === 'treasure') { doTreasure(); return; }
    generateEncounter(G.node);
    G.enemyList = G.node.enemies;
    G.target = 0;
    startBattle();
  }

  function doTreasure() {
    const gold = rand(45, 80) + G.depth * 3;
    addGold(gold);
    const rem = ARTIFACT_DEFS.filter((a) => !G.artifacts.has(a.id));
    let relicMsg = '';
    let got = null;
    if (rem.length && Math.random() < 0.7) { got = rem[rand(0, rem.length - 1)]; G.artifacts.add(got.id); relicMsg = `<br>🎁 還發現遗物：<b>${got.icon} ${got.name}</b> — ${got.desc}`; }
    $('rewardCards').classList.add('hidden');
    $('modalTitle').textContent = '💎 寶藏室';
    $('modalDesc').textContent = `你撬開了一隻古舊宝箱，獲得 ${gold} 金幣！${relicMsg}`;
    $('modalBody').innerHTML = `<p class="modal-desc">不用戰鬥的意外之財。選擇路線時，寶藏是穩定的金幣來源。</p>`;
    const ok = $('modalOkBtn');
    ok.textContent = '繼續前進 ➔';
    ok.onclick = () => advanceFloor();
    $('modalOverlay').classList.remove('hidden');
  }

  function advanceFloor() {
    $('modalOverlay').classList.add('hidden');
    $('rewardCards').classList.add('hidden');
    if (G.artifacts.has('bandage')) G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + 3);
    G.depth++;
    maybeStoryThenMap();
  }

  /* ---------- 開場：難度選擇 / 返回主菜单 ---------- */
  function openDifficultyMenu() {
    G = null;
    hideTopbar();
    $('modalTitle').textContent = '⚔️ Shadow Spire・Shadow 尖塔';
    $('modalDesc').innerHTML = `一個關於「渴望與代價」的卡牌肉鴿。<span style="cursor:pointer;color:#9aa3b8;text-decoration:underline" onclick="window.__showPrologue && window.__showPrologue()">重看序章・換攀塔者</span>`;
    $('rewardCards').classList.add('hidden');
    $('modalBody').innerHTML = storyHubHtml();
    const ok = $('modalOkBtn');
    ok.textContent = '⚔️ 開始攀塔・選擇難度';
    ok.onclick = () => showDifficultyChoices();
    $('modalOverlay').classList.remove('hidden');
  }

  function storyHubHtml() {
    const h = STORE.lastHero ? HEROES[STORE.lastHero] : null;
    const wins = STORE.wins || 0, runs = STORE.runs || 0, best = STORE.best || 0, pts = STORE.pts || 0;
    return `<div class="story-box" style="text-align:left;font-size:.85rem;line-height:1.6;color:#d7dbe8">
      <div style="color:#f4d68a;font-weight:700;margin-bottom:4px">🏮 提燈幽影：</div>
      ${h ? `「${h.name}」，你又要上了嗎？還記得你為何而來嗎——<i style="color:#b9c0d4">${h.bio}</i>` : `選一位攀塔者，聽聽他為何而戰，再選難度。`}.
      <div style="margin-top:8px;opacity:.75">歷史：完成 <b>${runs}</b> 局・通關 <b>${wins}</b> 次・最深 <b>${best}</b> 層・灵魂精華 <b style="color:#fde047">${pts}</b></div>
    </div>`;
  }

  // 序章：世界觀 + 選英雄（決定動機與結局）
  function showPrologue() {
    G = null;
    hideTopbar();
    $('rewardCards').classList.add('hidden');
    $('modalTitle').textContent = '📖 序章・為何而戰';
    $('modalDesc').innerHTML = '';
    $('modalBody').innerHTML = `<div class="story-box" style="text-align:left;font-size:.9rem;line-height:1.75;color:#e6e9f2;background:linear-gradient(180deg,#221b30,#181224);border:1px solid #3a2f4d;border-radius:12px;padding:14px 16px;margin-bottom:8px">${LORE.premise}</div>
      <p style="text-align:center;color:#9aa3b8;font-size:.82rem;margin:2px 0 0">選擇你的攀塔者（影響開场動機與通關結局）：</p>`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');
    Object.values(HEROES).forEach((h) => {
      const el = document.createElement('div');
      el.className = 'card';
      el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:#a855f7"><div style="font-size:32px;margin-top:6px">${h.icon}</div><strong>${h.name}</strong><div style="font-size:11px;color:#f4d68a">${h.title}</div><div style="font-size:10.5px;color:#cbd5e1;line-height:1.4;padding:0 4px">「${h.bio}」</div></div>`;
      el.onclick = () => chooseHero(h.id);
      rc.appendChild(el);
    });
    const ok = $('modalOkBtn');
    ok.textContent = STORE.lastHero ? '沿用上次角色 ➔' : '不選，用復仇劍士 ➔';
    ok.onclick = () => chooseHero(STORE.lastHero || 'ash');
    $('modalOverlay').classList.remove('hidden');
  }
  try { window.__showPrologue = showPrologue; } catch (e) {}

  /* ---------- 玩法說明（隨時可開）---------- */
  function showHelp(from) {
    $('rewardCards').classList.add('hidden');
    $('modalTitle').textContent = '📖 玩法說明・如何在尖塔活下来';
    $('modalDesc').textContent = '第一次玩？花 30 秒看完，存活率會差很多。';
    $('modalBody').innerHTML = `
      <div class="help-box">
        <div class="help-sec"><b>🎯 目標</b><br>一路往上攻到第 15 層擊殺 BOSS。生命归零就失敗（金幣不帶過下一局，但「灵魂精華」與永久強化會保留）。</div>
        <div class="help-sec"><b>⚔️ 戰鬥流程</b><br>你的每回合有 <b>✦ 能量</b>（一開始 3 點），打出卡牌需消耗能量，用完按【結束回合】。敵人頭上有<b>意圖圖示</b>：⚔️=下回合要打你幾點、⚔️×2=連擊、🛡️=要加盾、💪=要加力量、☠️=下毒、🎯=破甲。</div>
        <div class="help-sec"><b>🛡️ 護盾 vs 生命</b><br>【護盾】只撐一回合，結束會被清空，會先吸收傷害。<b>每回合一定要留牌加盾</b>，別只輸出。血量見底就先防禦、別硬拼。</div>
        <div class="help-sec"><b>🃏 牌組越瘦越強</b><br>肉鴿核心：<b>少而精</b>。能用營火/商店「移除卡牌」就把初始弱牌刪掉，牌堆越穩、關鍵牌越容易抽到。選卡時不一定要拿。</div>
        <div class="help-sec"><b>🔥 營火怎麼選</b><br>🔥休息回 50% 血、⚒️鍛造升級一張牌、🏋️+8 最大生命、⛏️移除一張牌。<b>BOSS 前優先回血</b>。</div>
        <div class="help-sec"><b>🗺️ 選路取舋</b><br>普通戰穩定金幣、精英高風險但必掉<b>遗物</b>、寶藏免戰拿錢、商店花錢變强。血少就繞開精英、多走營火/寶藏。</div>
        <div class="help-sec"><b>💡 新手秘訣</b><br>先殺血量少的敵人（減少每回合疊傷）；力量（💪）會加到每一張攻擊牌上，很強；中毒/易傷是高傷捷徑。死了別灰心，用精華買永久強化再挑战。</div>
      </div>`;
    const ok = $('modalOkBtn');
    ok.textContent = '明白了 ➔';
    ok.onclick = () => {
      $('modalOverlay').classList.add('hidden');
      if (from === 'map') showMap();
    };
    $('modalOverlay').classList.remove('hidden');
  }
  try { window.__showHelp = showHelp; } catch (e) {}


  function chooseHero(id) {
    STORE.lastHero = id; saveStore();
    showDifficultyChoices();
  }

  function showDifficultyChoices() {
    hideTopbar();
    const h = HEROES[STORE.lastHero] || HEROES.ash;
    $('rewardCards').classList.add('hidden');
    $('modalTitle').textContent = `⚔️ ${h.name}・選擇本次攀塔的難度`;
    $('modalDesc').innerHTML = `難度越高、敵人越強、金幣與结算精華越多。<br><span style="opacity:.8">動機：「${h.bio}」</span>`;
    $('modalBody').innerHTML = `<p class="modal-desc">🕯️ 局外成長：<b>${STORE.pts || 0}</b> 灵魂精華（開局前可花精華買永久強化，跨局保留）<br><span style="cursor:pointer;color:#9aa3b8;text-decoration:underline" onclick="window.__showHelp && window.__showHelp()">📖 不確定怎麼玩？看玩法說明</span></p>`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');
    Object.values(DIFFS).forEach((d) => {
      const el = document.createElement('div');
      el.className = 'card';
      el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:${d.key==='death'?'#ef4444':d.key==='abyss'?'#f97316':d.key==='dawn'?'#22c55e':'#a855f7'}"><div style="font-size:30px;margin-top:6px">${d.icon}</div><strong>${d.name}</strong><div style="font-size:11px;color:#cbd5e1;line-height:1.4">${d.desc}</div></div>`;
      el.onclick = () => startNewRun(d.key);
      rc.appendChild(el);
    });
    const ok = $('modalOkBtn');
    ok.textContent = '🧬 局外成長商店';
    ok.onclick = () => openMetaShop();
    $('modalOverlay').classList.remove('hidden');
  }

  function startNewRun(diffKey) {
    G = freshState(diffKey);
    G.heroChar = HEROES[STORE.lastHero] || HEROES.ash;
    // 命運行囊：开局随机遗物
    if (metaLv('mrelic') >= 1) {
      const rem = ARTIFACT_DEFS.slice();
      const r = rem[rand(0, rem.length - 1)];
      G.artifacts.add(r.id);
    }
    STORE.runs = (STORE.runs || 0) + 1; saveStore();
    showTopbar();
    $('endOverlay').classList.add('hidden');
    $('modalOverlay').classList.add('hidden');
    log(`歡迎來到 Shadow 尖塔・${G.diff.name}！選擇你的探索路線。`);
    refresh();
    // 開场：英雄動機独白 → 塔內剧情 → 地圖
    const h = G.heroChar;
    showStory({
      title: `開場白・${h.name}`,
      who: h, text: `「${h.bio}」<br><br>「${G.diff.name}」的路，你選了。尖塔不會因為你有正當的理由，就放過你。`,
      nextBtn: '踏入尖塔 ➔',
      onNext: () => { $('modalOverlay').classList.add('hidden'); G.storySeen[1] = true; maybeStoryThenMap(); },
    });
  }

  /* ---------- 開始一場戰役（支持多敵） ---------- */
  function startBattle() {
    G.hero.maxEnergy = 3 + (G.artifacts.has('reactor') ? 1 : 0);
    Object.assign(G.hero, { block: 0, strength: 0, vulnerable: 0, poison: 0, intangible: 0, reflect: 0, blockPerTurn: 0, energyPerTurn: 0 });
    G.hand = []; G.discard = []; G.exhaust = [];
    G.draw = shuffle(G.masterDeck.map(cloneCard));
    G.inBattle = true; G.busy = false; G.turnCount = 0;
    G.enemyList.forEach((e) => { e.intent = nextIntent(e); });
    G.target = G.enemyList.findIndex((e) => e.hp > 0); if (G.target < 0) G.target = 0;

    if (G.artifacts.has('vigor')) G.hero.strength += 2;
    if (G.artifacts.has('steel')) G.hero.block += 10;
    if (G.artifacts.has('ember') && G.enemyList[0]) G.enemyList[0].hp = Math.max(0, G.enemyList[0].hp - 8);
    if (G.artifacts.has('pinecone') && G.enemyList[0]) G.enemyList[0].poison += 3;

    $('heroSprite').innerHTML = SVG_HERO;
    const _ea = $('enemyArea'); if (_ea) _ea._n = -1; // 強制重建敵人 DOM
    renderEnemyArea();
    log(`第 ${G.depth}/${G.maxDepth} 層【${enemyLabel(G.node)}】— ${G.enemyList.map((e) => e.name).join('、')} 出現！`);
    if (!G.tutBattle) {
      G.tutBattle = true;
      setTimeout(() => log('💡 提示：敵人頭上的⚔️數字＝下回合要打你幾點。留能量打【防禦】加盾，血量見底就先守！'), 1400);
    }
    startPlayerTurn(true);
    showBossIntroIfNeeded();
  }

  // BOSS / 守門人開場對話（用頂部日誌帶出台詞，不阻斷戰鬥）
  function showBossIntroIfNeeded() {
    const node = G.node || {};
    if (node.kind !== 'boss') return;
    const h = G.heroChar || HEROES.ash;
    if (node.depth >= G.maxDepth) {
      setTimeout(() => log('🐉 深淵暗影龍王：『' + FINAL_BOSS_LINES.phase1 + '』'), 500);
      setTimeout(() => log(`🗡️ ${h.name}：『我聽不見你的誘惑。我來，只為${h.id === 'vagab' ? '拿走屬於我的那份' : h.id === 'lian' ? '把黑暗封回深淵' : '讓你在灰燼中閉眼'}。』`), 2600);
    } else {
      setTimeout(() => log('👹 守門人：『攀塔者……你還沒有準備好。』'), 500);
    }
  }

  /* 当前战斗敌人列表（多態） */
  function getEnemies() { return G.enemyList || []; }

  function aliveEnemies() { return getEnemies().filter((e) => e.hp > 0); }
  function currentTarget() {
    const list = getEnemies();
    if (!list[G.target] || list[G.target].hp <= 0) {
      const idx = list.findIndex((e) => e.hp > 0);
      if (idx >= 0) G.target = idx;
    }
    return list[G.target];
  }

  function checkBossPhase2(e) {
    e = e || currentTarget();
    if (!e || !e.def.isFinalBoss || e.phase >= 2) return;
    if (e.hp > 0 && e.hp <= e.maxHp * 0.5) {
      e.phase = 2;
      e.poison = 0; e.vulnerable = 0;
      e.block += 25; e.strength += 4;
      G.discard.push(cloneCard(BURN_CARD), cloneCard(BURN_CARD));
      sfx.heavy();
      log('🔥 ' + FINAL_BOSS_LINES.phase2);
      setTimeout(() => log('⚠️ 龍王清除了負面、+25護盾、+4力量，並向你牌堆塞入 2 張【灼傷】！'), 2400);
    }
  }

  function startPlayerTurn(isFirstTurn = false) {
    if (!G.inBattle || G.over) return;
    if (!isFirstTurn) G.hero.block = 0;
    G.turnCount++;
    G.hero.intangible = Math.max(0, G.hero.intangible - 1);
    G.hero.reflect = 0;
    G.hero.energy = G.hero.maxEnergy + G.hero.energyPerTurn;
    if (G.hero.blockPerTurn > 0) G.hero.block += G.hero.blockPerTurn;
    if (isFirstTurn && G.artifacts.has('coffee')) G.hero.energy += 2;

    if (G.hero.poison > 0) {
      G.hero.hp = Math.max(0, G.hero.hp - G.hero.poison);
      log(`☠️ 你因中毒受到 ${G.hero.poison} 點傷害`);
      G.hero.poison = Math.max(0, G.hero.poison - 1);
      if (G.hero.hp <= 0) { refresh(); return endGame(false); }
    }

    let drawCount = 5 + (G.artifacts.has('phoenix') ? 1 : 0);
    if (G.artifacts.has('clockwork') && G.turnCount >= 3) drawCount += 2;
    for (let i = 0; i < drawCount; i++) drawCard();
    G.busy = false;
    $('endTurnBtn').disabled = false;
    refresh();
    if (aliveEnemies().length === 0) winBattle();
  }

  function drawCard() {
    if (G.hand.length >= 10) return;
    if (G.draw.length === 0) {
      if (G.discard.length === 0) return;
      G.draw = shuffle(G.discard);
      G.discard = [];
    }
    const card = G.draw.shift();
    if (card) G.hand.push(card);
  }

  function dealDamageToEnemy(baseDmg, isAttackCard = true, ignoreEnemyBlock = false) {
    const e = currentTarget();
    if (!e || !G.inBattle) return 0;
    let dmg = baseDmg + (isAttackCard ? G.hero.strength : 0);
    if (isAttackCard && e.vulnerable > 0) dmg = Math.round(dmg * 1.5);
    dmg = Math.max(0, dmg);
    if (!ignoreEnemyBlock && e.block > 0) {
      const blocked = Math.min(e.block, dmg);
      e.block -= blocked; dmg -= blocked;
    }
    e.hp = Math.max(0, e.hp - dmg);
    pulseSprite('heroSprite', 'attacking');
    if (dmg > 0) floatOnEnemy(G.target, '-' + dmg, 'dmg');
    else floatOnEnemy(G.target, '格擋', 'blk');
    // 命中動畫作用在獨立的 es-sprite 節點（refresh 只重繪 hp 條），不會被蓋掉
    const hitSlot = $('enemySlot' + G.target);
    setSpriteFx(hitSlot, 'hit', true);
    if (hitSlot && hitSlot.children[1]) sparkOn(hitSlot.children[1].id);
    checkBossPhase2(e);
    return dmg;
  }

  function dealDamageToHero(amount) {
    let dmg = Math.max(0, amount);
    if (G.hero.vulnerable > 0) dmg = Math.round(dmg * 1.5);
    if (G.hero.intangible > 0) dmg = Math.min(dmg, 1);
    const blocked = Math.min(G.hero.block, dmg);
    G.hero.block -= blocked;
    const hpLoss = dmg - blocked;
    G.hero.hp = Math.max(0, G.hero.hp - hpLoss);
    if (hpLoss > 0) { sfx.hurt(); pulseSprite('heroSprite', 'hit'); floatOnHero('-' + hpLoss, 'dmg'); sparkOn('heroSprite'); }
    else { sfx.blk(); floatOnHero('格擋 ' + blocked, 'blk'); }
    const e = currentTarget();
    const reflect = (G.artifacts.has('thorns') ? 4 : 0) + (G.hero.reflect || 0);
    if (reflect > 0 && e && e.hp > 0) {
      e.hp = Math.max(0, e.hp - reflect);
      checkBossPhase2(e);
    }
    return { blocked, hpLoss };
  }

  function playCard(index) {
    if (!G.inBattle || G.over || G.busy) return;
    const card = G.hand[index];
    if (!card) return;
    if (G.hero.energy < card.cost) {
      log('能量不足！');
      return;
    }

    G.hero.energy -= card.cost;
    G.hand.splice(index, 1);
    const E = currentTarget();

    let msg = `打出【${card.name}】`;
    if (card.selfDmg) {
      G.hero.hp = Math.max(1, G.hero.hp - card.selfDmg);
      msg += `（自損 ${card.selfDmg} 血）`;
    }
    if (card.energyGain) { G.hero.energy += card.energyGain; sfx.skill(); msg += `，能量 +${card.energyGain}`; }
    if (card.energyPerTurn) { G.hero.energyPerTurn += card.energyPerTurn; sfx.skill(); msg += `，之後每回合能量 +${card.energyPerTurn}`; }
    if (card.blockPerTurn) { G.hero.blockPerTurn += card.blockPerTurn; sfx.blk(); msg += `，之後每回合護盾 +${card.blockPerTurn}`; }
    if (card.intangible) { G.hero.intangible += card.intangible; sfx.skill(); msg += `，無形之軀 ${card.intangible} 回合` ; }
    if (card.gainGold) { const g = addGold(card.gainGold); sfx.skill(); msg += `，獲得 ${g} 金幣`; }
    if (card.maxHpGain) { G.hero.maxHp += card.maxHpGain; G.hero.hp += card.maxHpGain; msg += `，最大生命 +${card.maxHpGain}`; }
    if (card.slam) {
      const dealt = dealDamageToEnemy(G.hero.block, true, false);
      sfx.heavy();
      msg += `，護盾反震造成 ${dealt} 傷害！`;
    } else if (card.dmg) {
      const hits = card.hits || 1;
      let totalDealt = 0;
      for (let i = 0; i < hits; i++) {
        if (!currentTarget() || currentTarget().hp <= 0) break;
        totalDealt += dealDamageToEnemy(card.dmg, true, !!card.pierce);
      }
      if (hits > 1 || card.dmg >= 18) sfx.heavy(); else sfx.atk();
      msg += hits > 1 ? `，${hits} 連擊共造成 ${totalDealt} 傷害` : `，造成 ${totalDealt} 傷害`;
    }
    if (card.block) { G.hero.block += card.block; if (!card.dmg) sfx.blk(); floatOnHero('🛡 +' + card.block, 'blk'); msg += `，護盾 +${card.block}`; }
    if (card.reflect) { G.hero.reflect += card.reflect; msg += `，本回合反彈 ${card.reflect}`; }
    if (card.cleanse) { G.hero.poison = 0; G.hero.vulnerable = 0; sfx.skill(); floatOnHero('淨化', 'heal'); msg += `，淨化負面狀態`; }
    if (card.str) { G.hero.strength += card.str; sfx.skill(); floatOnHero('💪 +' + card.str, 'buff'); msg += `，力量 +${card.str}`; }
    if (card.heal) { G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + card.heal); sfx.skill(); floatOnHero('+' + card.heal, 'heal'); msg += `，回血 +${card.heal}`; }
    if (card.drain) { G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + card.drain); floatOnHero('+' + card.drain, 'heal'); msg += `，吸血 +${card.drain}`; }
    if (E) {
      if (card.weak) { E.vulnerable += card.weak; floatOnEnemy(getEnemies().indexOf(E), '🎯+' + card.weak, 'debuff'); msg += `，敵人易傷 +${card.weak}`; }
      if (card.poison) { E.poison += card.poison; if (!card.dmg) sfx.skill(); floatOnEnemy(getEnemies().indexOf(E), '☠+' + card.poison, 'debuff'); msg += `，敵人中毒 +${card.poison}`; }
      if (card.doublePoison) { E.poison *= 2; sfx.heavy(); floatOnEnemy(getEnemies().indexOf(E), '☠×2', 'debuff'); msg += `，敵人中毒翻倍至 ${E.poison} 層！`; }
    }
    if (card.draw) { for (let i = 0; i < card.draw; i++) drawCard(); msg += `，抽 ${card.draw} 張牌`; }

    if (card.exhaust) G.exhaust.push(card);
    else G.discard.push(card);

    log(msg);
    refresh();
    if (aliveEnemies().length === 0) winBattle();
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

  function enemyActOne(e) {
    G.target = getEnemies().indexOf(e);
    const idx = G.target;
    const it = e.intent || nextIntent();
    pulseEnemyAttack(idx);
    if (it.type === 'attack') {
      const total = it.value + e.strength;
      const res = dealDamageToHero(total);
      log(`${e.name} 攻擊 ${total}（格擋 ${res.blocked}，扣血 ${res.hpLoss}）`);
    } else if (it.type === 'multi') {
      let totBlk = 0, totLoss = 0;
      for (let i = 0; i < it.hits; i++) {
        if (G.hero.hp <= 0) break;
        const r = dealDamageToHero(it.value + e.strength);
        totBlk += r.blocked; totLoss += r.hpLoss;
      }
      log(`⚔️ ${e.name} 發動 ${it.hits} 連擊！（格擋 ${totBlk}，扣血 ${totLoss}）`);
    } else if (it.type === 'vulnAtk') {
      const total = it.value + e.strength;
      const res = dealDamageToHero(total);
      G.hero.vulnerable += it.vuln;
      log(`🎯 ${e.name} 破甲射擊 ${total}（扣血 ${res.hpLoss}，施加 ${it.vuln} 易傷！）`);
    } else if (it.type === 'drain') {
      const total = it.value + e.strength;
      const res = dealDamageToHero(total);
      e.hp = Math.min(e.maxHp, e.hp + res.hpLoss);
      log(`🩸 ${e.name} 吸血攻擊 ${total}，自身回血 ${res.hpLoss}！`);
    } else if (it.type === 'curse') {
      const total = Math.max(4, it.value + e.strength);
      const res = dealDamageToHero(total);
      G.discard.push(cloneCard(CURSE_CARD));
      sfx.curse();
      log(`🕸️ ${e.name} 攻擊 ${total}（扣血 ${res.hpLoss}）並塞入 1 張【虛弱詛咒】！`);
    } else if (it.type === 'web') {
      const total = Math.max(3, it.value + e.strength);
      const res = dealDamageToHero(total);
      G.discard.push(cloneCard(BURN_CARD));
      sfx.curse();
      log(`🕸️ ${e.name} 蛛網偷襲 ${total}，並塞入 1 張【灼傷】佔手！`);
    } else if (it.type === 'block') {
      e.block += it.value; sfx.blk();
      log(`${e.name} 獲得 ${it.value} 點護盾`);
    } else if (it.type === 'blockBuff') {
      e.block += it.block; e.strength += it.str; sfx.blk();
      log(`${e.name} 鐵壁蓄力：+${it.block} 護盾、力量 +${it.str}`);
    } else if (it.type === 'buff') {
      e.strength += it.value; sfx.skill();
      log(`${e.name} 狂暴蓄力，力量 +${it.value}`);
    } else if (it.type === 'poison') {
      G.hero.poison += it.value; sfx.hurt();
      log(`☠️ ${e.name} 施放劇毒 +${it.value} 層！`);
    }
  }

  function enemyTurn() {
    if (!G.inBattle || G.over) return;
    const list = getEnemies();
    // 毒结算 & 清盾
    for (const e of list) {
      if (e.hp <= 0) continue;
      e.block = 0;
      if (e.poison > 0) {
        e.hp = Math.max(0, e.hp - e.poison);
        log(`☠️ ${e.name} 中毒扣血 ${e.poison}！`);
        e.poison = Math.max(0, e.poison - 1);
        checkBossPhase2(e);
      }
    }
    refresh();
    if (aliveEnemies().length === 0) return winBattle();

    // 所有存活依序行動
    for (const e of aliveEnemies()) {
      if (G.hero.hp <= 0) break;
      enemyActOne(e);
    }

    if (G.hero.vulnerable > 0) G.hero.vulnerable--;
    for (const e of list) { if (e.vulnerable > 0) e.vulnerable--; e.intent = nextIntent(); }
    G.target = aliveEnemies().length ? getEnemies().findIndex((x) => x.hp > 0) : G.target;
    refresh();

    if (aliveEnemies().length === 0) return winBattle();
    if (G.hero.hp <= 0) return endGame(false);
    setTimeout(() => startPlayerTurn(false), 360);
  }

  function winBattle() {
    if (!G.inBattle) return;
    G.inBattle = false;
    G.busy = true;
    $('endTurnBtn').disabled = true;
    sfx.win();

    const node = G.node || { kind: 'battle', depth: G.depth };
    let base = node.kind === 'elite' ? rand(30, 42) : node.kind === 'boss' ? rand(45, 65) : rand(18, 26);
    if (G.artifacts.has('d6') && (node.kind === 'elite' || node.kind === 'boss')) base *= 2;
    const rewardGold = addGold(base + G.depth * 2);
    const baseHeal = relicHeal();
    G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + baseHeal);
    log(`🏆 擊敗 ${getEnemies().map((e) => e.name).join('、')}！獲得 ${rewardGold} 金幣、回血 ${baseHeal}`);
    refresh();

    setTimeout(() => {
      if (node.kind === 'boss' && node.depth >= G.maxDepth) endGame(true);
      else openRewardModal(rewardGold, node);
    }, 420);
  }

  function cardHtml(c) {
    return `<div class="card-inner" style="border-color:${TYPE_COLOR[c.type] || '#3c304e'}"><div class="cost-chip">✦ ${c.cost}</div><div style="font-size:26px">${c.icon}</div><strong>${c.name}</strong><div style="font-size:11px;color:#cbd5e1">${c.desc}</div></div>`;
  }

  /* ---------- 戰利品選卡 ＋ 精英/守門人遗物 ---------- */
  function openRewardModal(rewardGold, node) {
    const choices = shuffle(CARD_DEFS).slice(0, 3);
    let gainedRelic = null;
    if (node.kind === 'elite' || node.kind === 'boss') {
      const rem = ARTIFACT_DEFS.filter((a) => !G.artifacts.has(a.id));
      if (rem.length > 0) { gainedRelic = rem[rand(0, rem.length - 1)]; G.artifacts.add(gainedRelic.id); }
    }

    $('modalTitle').textContent = `✨ 第 ${G.depth} 層・${enemyLabel(node)}勝利！`;
    $('modalDesc').textContent = `獲得 ${rewardGold} 金幣` + (gainedRelic ? ` ＋ 遗物【${gainedRelic.icon} ${gainedRelic.name}】` : '');

    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');

    choices.forEach((c) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'card';
      cardEl.style.margin = '0';
      cardEl.innerHTML = cardHtml(c);
      cardEl.onclick = () => { G.masterDeck.push(cloneCard(c)); log(`獲得新卡【${c.name}】！`); advanceFloor(); };
      rc.appendChild(cardEl);
    });

    $('modalBody').innerHTML = gainedRelic
      ? `<p class="modal-desc">遗物效果：${gainedRelic.icon} ${gainedRelic.name} — ${gainedRelic.desc}<br>點擊上方任一張卡加入牌組（精簡牌組可跳過）。</p>`
      : `<p class="modal-desc">點擊上方任一張卡加入牌組，或跳過保持牌組精簡。</p>`;

    const okBtn = $('modalOkBtn');
    okBtn.textContent = '跳過選卡 ➔ 繼續前進';
    okBtn.onclick = () => advanceFloor();
    $('modalOverlay').classList.remove('hidden');
  }

  /* ---------- 營火（多选项，一次只能做一件事） ---------- */
  function openCampfireModal() {
    const healAmt = Math.round(G.hero.maxHp * 0.5);
    $('modalTitle').textContent = '🔥 尖塔營火';
    $('modalDesc').textContent = `生命 ${G.hero.hp}/${G.hero.maxHp} ｜ 金幣 ${G.gold}｜（一次只能選一項）`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');

    const opts = [
      { title: '休息', icon: '🔥', color: '#22c55e', desc: `恢復 ${healAmt} 生命（最大生命 50%）`,
        act: () => { G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + healAmt); log(`🔥 休息恢復 ${healAmt} 生命`); advanceFloor(); } },
      { title: '鍛造', icon: '⚒️', color: '#f59e0b', desc: '隨機永久強化 1 張未強化卡牌',
        act: () => {
          const cand = shuffle(G.masterDeck.filter((c) => !c.upgraded && c.type !== 'curse'));
          let done = null;
          for (const c of cand) { if (upgradeCardObj(c)) { done = c.name; break; } }
          log(done ? `⚒️ 鍛造強化：${done}` : '所有卡牌皆已強化');
          advanceFloor();
        } },
      { title: '深蹲歷練', icon: '🏋️', color: '#38bdf8', desc: '最大生命 +8（永久）',
        act: () => { G.hero.maxHp += 8; G.hero.hp += 8; log('🏋️ 歷練：最大生命 +8'); advanceFloor(); } },
      { title: '挖掘·去牌', icon: '⛏️', color: '#a855f7', desc: '從牌組移除 1 張牌（精簡牌組）',
        act: () => { openRemoveCard(() => advanceFloor()); } },
    ];

    opts.forEach((o) => {
      const el = document.createElement('div');
      el.className = 'card'; el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:${o.color}"><div style="font-size:30px;margin-top:6px">${o.icon}</div><strong>${o.title}</strong><div style="font-size:11px;color:#cbd5e1;line-height:1.4">${o.desc}</div></div>`;
      el.onclick = o.act;
      rc.appendChild(el);
    });
    $('modalBody').innerHTML = `<p class="modal-desc">營火是回血、變强與精簡牌組的關鍵抉擇點。BOSS 前建議先回血。</p>`;
    const okBtn = $('modalOkBtn');
    okBtn.textContent = '什麼都不做 ➔ 前進';
    okBtn.onclick = () => advanceFloor();
    $('modalOverlay').classList.remove('hidden');
  }

  /* 從牌組選一張移除 */
  function openRemoveCard(done) {
    $('modalTitle').textContent = '⛏️ 選擇要移除的卡牌';
    $('modalDesc').textContent = `牌組共 ${G.masterDeck.length} 張`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');
    G.masterDeck.forEach((c, i) => {
      const el = document.createElement('div');
      el.className = 'card'; el.style.margin = '0';
      el.innerHTML = cardHtml(c);
      el.onclick = () => { const name = G.masterDeck[i].name; G.masterDeck.splice(i, 1); log(`移除卡牌【${name}】`); rc.classList.add('hidden'); done(); };
      rc.appendChild(el);
    });
    const ok = $('modalOkBtn');
    ok.textContent = '取消';
    ok.onclick = () => { rc.classList.add('hidden'); done(); };
  }

  /* ---------- 商店（金幣买卡/遗物/服血/去牌） ---------- */
  function shopPrice(p) {
    return metaLv('mshop') >= 1 ? Math.round(p * 0.85) : p;
  }
  function openShop() {
    const cards = shuffle(CARD_DEFS).slice(0, 3);
    const rem = ARTIFACT_DEFS.filter((a) => !G.artifacts.has(a.id));
    const relic = rem.length ? rem[rand(0, rem.length - 1)] : null;
    $('modalTitle').textContent = '🎒 雲游商人';
    $('modalDesc').textContent = `金幣 ${G.gold} — 在花掉之前它只是數字；買卡/遗物/药水或移除牌才能變强（金幣不帶過下一局）。買完點右下【離開商店】前進。`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');

    const buyCard = (c, cost) => {
      const el = document.createElement('div');
      el.className = 'card'; el.style.margin = '0';
      el.innerHTML = cardHtml(c) + `<div style="text-align:center;margin-top:4px;color:#fde047">💰 ${cost}</div>`;
      el.onclick = () => {
        if (G.gold < cost) { log('金幣不足！'); return; }
        G.gold -= cost; G.masterDeck.push(cloneCard(c)); log(`購入【${c.name}】`);
        el.style.opacity = '0.4'; el.onclick = null;
        syncGold();
      };
      rc.appendChild(el);
    };
    cards.forEach((c) => buyCard(c, shopPrice(rand(45, 65) + c.cost * 8)));
    if (relic) {
      const cost = shopPrice(rand(120, 150));
      const el = document.createElement('div');
      el.className = 'card'; el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:#a855f7"><div style="font-size:30px;margin-top:6px">${relic.icon}</div><strong>${relic.name}</strong><div style="font-size:11px;color:#cbd5e1">${relic.desc}</div><div style="text-align:center;margin-top:4px;color:#fde047">💰 ${cost}</div></div>`;
      el.onclick = () => {
        if (G.gold < cost) { log('金幣不足！'); return; }
        G.gold -= cost; G.artifacts.add(relic.id); log(`購入遗物【${relic.name}】`);
        el.style.opacity = '0.4'; el.onclick = null; syncGold();
      };
      rc.appendChild(el);
    }
    const healCost = shopPrice(45);
    const hEl = document.createElement('div');
    hEl.className = 'card'; hEl.style.margin = '0';
    hEl.innerHTML = `<div class="card-inner" style="border-color:#22c55e"><div style="font-size:30px;margin-top:6px">🧪</div><strong>服血藥水</strong><div style="font-size:11px;color:#cbd5e1">回復 30 生命</div><div style="text-align:center;margin-top:4px;color:#fde047">💰 ${healCost}</div></div>`;
    hEl.onclick = () => { if (G.gold < healCost) { log('金幣不足！'); return; } G.gold -= healCost; G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + 30); log('使服血藥水 +30'); hEl.style.opacity = '0.4'; hEl.onclick = null; syncGold(); refresh(); };
    rc.appendChild(hEl);
    const rmCost = shopPrice(70);
    const rEl = document.createElement('div');
    rEl.className = 'card'; rEl.style.margin = '0';
    rEl.innerHTML = `<div class="card-inner" style="border-color:#a855f7"><div style="font-size:30px;margin-top:6px">⛏️</div><strong>移除卡牌</strong><div style="font-size:11px;color:#cbd5e1">從牌組移除 1 張</div><div style="text-align:center;margin-top:4px;color:#fde047">💰 ${rmCost}</div></div>`;
    rEl.onclick = () => { if (G.gold < rmCost) { log('金幣不足！'); return; } G.gold -= rmCost; openRemoveCard(() => { $('modalBody').innerHTML = `<p class="modal-desc">已移除一張卡牌！金幣 ${G.gold}，可繼續購物或離開。</p>`; }); };
    rc.appendChild(rEl);

    $('modalBody').innerHTML = `<p class="modal-desc">精簡牌組（移除初始弱卡）是肉鴿變强的核心手段之一。</p>`;
    const ok = $('modalOkBtn');
    ok.textContent = '離開商店 ➔ 前進';
    ok.onclick = () => advanceFloor();
    $('modalOverlay').classList.remove('hidden');
  }

  /* ---------- 隨機事件（风险/回报） ---------- */
  const EVENTS = [
    { t: '🩸 血之祭壇', d: '一座古老祭壇低語：以血換力量…', o: [
      { l: '獻祭 8 生命，最大生命永久 +12', f: () => { if (G.hero.hp <= 8) { log('生命太低，無法獻祭！'); return false; } G.hero.hp -= 8; G.hero.maxHp += 12; G.hero.hp += 12; return '最大生命 +12！'; } },
      { l: '默默離開', f: () => '你離開了祭壇。' } ] },
    { t: '🎲 赌徒的骰盅', d: '一個蒙面賭徒邀你一擲（70 金入注）…', o: [
      { l: '下注 70（五五開：赢 150 / 输光）', f: () => { if (G.gold < 70) { log('金幣不足！'); return false; } if (Math.random() < 0.5) { addGold(80); return '🎉 贏了！淨賺 80 金幣'; } G.gold -= 70; return '😱 輸了 70 金幣…'; } },
      { l: '不赌，離開', f: () => '謹慎也是一種智慧。' } ] },
    { t: '⚗️ 不明藥水', d: '架上剩兩瓶藥水，標示不清…', o: [
      { l: '紅色（60% 回 25，40% 扣 12）', f: () => { if (Math.random() < 0.6) { G.hero.hp = Math.min(G.hero.maxHp, G.hero.hp + 25); return '红色药回血 25！'; } G.hero.hp = Math.max(1, G.hero.hp - 12); return '红色药有毒！扣 12'; } },
      { l: '藍色（必得最大生命 +6）', f: () => { G.hero.maxHp += 6; G.hero.hp += 6; return '最大生命 +6'; } },
      { l: '不碰', f: () => '你決定不冒险。' } ] },
    { t: '🗑️ 廢棄卡牌堆', d: '你在一堆枯骨中翻找可用的卡牌…', o: [
      { l: '翻找（得 1 張隨機卡，80% 中 5 血毒針）', f: () => { const c = CARD_DEFS[rand(0, CARD_DEFS.length - 1)]; G.masterDeck.push(cloneCard(c)); if (Math.random() < 0.8) { G.hero.hp = Math.max(1, G.hero.hp - 5); return `得到【${c.name}】但被毒針扎到 -5`; } return `幸運地得到【${c.name}】！`; } },
      { l: '離開', f: () => '你不想弄髒手。' } ] },
    { t: '🛖 流浪鍛造師', d: '一位老鍛造師願意幫你免費磨利一張卡…', o: [
      { l: '接受（隨機強化 1 張卡）', f: () => { const cand = shuffle(G.masterDeck.filter((c) => !c.upgraded && c.type !== 'curse')); for (const c of cand) { if (upgradeCardObj(c)) return `強化了【${c.name}】！`; } return '你的卡都已強化了。'; } },
      { l: '花 30 金購買最大生命 +10', f: () => { if (G.gold < 30) { log('金幣不足'); return false; } G.gold -= 30; G.hero.maxHp += 10; G.hero.hp += 10; return '購買生命祝福 +10'; } } ] },
  ];
  function runEvent() {
    const ev = EVENTS[rand(0, EVENTS.length - 1)];
    $('modalTitle').textContent = ev.t;
    $('modalDesc').textContent = ev.d;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');
    ev.o.forEach((opt) => {
      const el = document.createElement('div');
      el.className = 'card'; el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:#c794ff"><div style="font-size:22px;margin-top:8px">❓</div><div style="font-size:12px;color:#e9d5ff;line-height:1.4">${opt.l}</div></div>`;
      el.onclick = () => {
        const r = opt.f();
        if (r === false) return;
        $('modalBody').innerHTML = `<p class="modal-desc">${r}</p>`;
        rc.classList.add('hidden');
        const ok = $('modalOkBtn');
        ok.textContent = '繼續前進 ➔';
        ok.onclick = () => advanceFloor();
        refresh();
      };
      rc.appendChild(el);
    });
    $('modalBody').innerHTML = `<p class="modal-desc">事件充滿风险與機遇，選擇前看清描述。</p>`;
    const ok = $('modalOkBtn');
    ok.textContent = '跳過此事件 ➔';
    ok.onclick = () => advanceFloor();
    $('modalOverlay').classList.remove('hidden');
  }

  /* ---------- 局外成長（元升級商店） ---------- */
  function openMetaShop() {
    $('modalTitle').textContent = '🧬 局外成長・靈魂精華';
    $('modalDesc').textContent = `可用靈魂精華：${STORE.pts || 0}（完成局數/推進深度獲得）`;
    const rc = $('rewardCards');
    rc.innerHTML = '';
    rc.classList.remove('hidden');
    META_DEFS.forEach((m) => {
      const lv = metaLv(m.id);
      const maxed = lv >= m.costs.length;
      const cost = maxed ? null : m.costs[lv];
      const el = document.createElement('div');
      el.className = 'card'; el.style.margin = '0';
      el.innerHTML = `<div class="card-inner" style="border-color:${maxed ? '#22c55e' : '#38bdf8'}"><div style="font-size:28px;margin-top:6px">${m.icon}</div><strong>${m.name}</strong><div style="font-size:10px;color:#94a3b8">Lv ${lv}/${m.costs.length}</div><div style="font-size:11px;color:#cbd5e1;line-height:1.35">${m.desc}</div><div style="text-align:center;margin-top:3px;color:${maxed ? '#22c55e' : '#fde047'}">${maxed ? '✓ 已滿級' : '升級需 ' + cost + ' 精華'}</div></div>`;
      el.onclick = () => {
        if (maxed) { log('已升到頂了！'); return; }
        if ((STORE.pts || 0) < cost) { log('靈魂精華不足！'); return; }
        STORE.pts -= cost; STORE.meta = STORE.meta || {}; STORE.meta[m.id] = lv + 1; saveStore();
        log(`解鎖 ${m.name} Lv ${lv + 1}！`);
        openMetaShop();
      };
      rc.appendChild(el);
    });
    $('modalBody').innerHTML = `<p class="modal-desc">這些強化跨局永久保留。每次探索結束（勝或敗）都會積累靈魂精華。</p>`;
    const ok = $('modalOkBtn');
    ok.textContent = '← 返回難度選擇';
    ok.onclick = () => showDifficultyChoices();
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
    okBtn.textContent = '關閉';
    okBtn.onclick = () => $('modalOverlay').classList.add('hidden');
    $('modalOverlay').classList.remove('hidden');
  }

  function endGame(win) {
    if (G.over) return;
    G.over = true;
    G.inBattle = false;
    // 结算灵魂精华（跨局货币）
    let pts = Math.max(0, G.depth - 2) + (win ? 25 : 0);
    pts += Math.round((G.diff.key === 'death' ? 2 : G.diff.key === 'abyss' ? 1.5 : G.diff.key === 'dawn' ? 0.6 : 1) * pts);
    STORE.pts = (STORE.pts || 0) + pts;
    if (win) STORE.wins = (STORE.wins || 0) + 1;
    STORE.best = Math.max(STORE.best || 0, G.depth);
    saveStore();
    const ed = buildEnding(win, G.diff);
    $('endTitle').textContent = ed.title;
    $('endMark').textContent = ed.mark;
    $('endStats').innerHTML = `${ed.text}<br><br><span style="opacity:.85">抵達第 ${G.depth} / ${G.maxDepth} 層 ｜ 金幣 ${G.gold} ｜ 牌組 ${G.masterDeck.length} 張 ｜ 遗物 ${G.artifacts.size} 件</span><br>本局獲得 <b style="color:#fde047">${pts}</b> 灵魂精華（累計 ${STORE.pts}，可于主菜单购买永久强化）`;
    $('restartBtn').textContent = '返回主菜单';
    hideTopbar();
    $('endOverlay').classList.remove('hidden');
  }

  /* ---------- 多敵人渲染 ---------- */
  var setSpriteFx = function(el, cls, on) {
    if (!el) return;
    if (on) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 420); }
    else el.classList.remove(cls);
  };
  var pulseEnemyHit = function(i) { setSpriteFx($('enemySlot' + i), 'hit', true); };
  var pulseEnemyAttack = function(i) { setSpriteFx($('enemySlot' + i), 'attacking', true); };

  var IMAP = {
    attack: (it, s) => `⚔️${it ? it.value + s : ''}`, multi: (it, s) => `⚔️${it ? it.value + s : ''}×${it ? it.hits : ''}`,
    vulnAtk: (it, s) => `🎯${it ? it.value + s : ''}`, curse: (it, s) => `🕸️${it ? Math.max(4, it.value + s) : ''}`,
    web: (it, s) => `🕸️${it ? it.value + s : ''}`, drain: (it, s) => `🩸${it ? it.value + s : ''}`,
    block: (it) => `🛡️${it ? it.value : ''}`, blockBuff: (it) => `🏰+${it ? it.str : ''}`, buff: (it) => `💪+${it ? it.value : ''}`, poison: (it) => `☠️${it ? it.value : ''}`,
  };

  // 只在開戰／敵人數量改變時重建 DOM，其餘就地更新（保留命中動畫）
  var renderEnemyArea = function() {
    const area = $('enemyArea');
    if (!area) return;
    const list = getEnemies();
    if (area._n === list.length && area.children.length === list.length) { updateEnemyArea(); return; }
    area._n = list.length;
    area.innerHTML = '';
    list.forEach((e, i) => {
      const slot = document.createElement('div');
      slot.className = 'enemy-slot';
      slot.id = 'enemySlot' + i;
      slot.innerHTML = `<div class="intent-badge small">—</div>
        <div class="es-sprite" id="esSprite${i}">${ENEMY_SVGS[e.svg] || ''}</div>
        <div class="es-name"></div>
        <div class="es-hpbar"><span></span></div>
        <div class="es-hp"></div>
        <div class="es-tags"></div>`;
      slot.onclick = () => { const cur = getEnemies()[i]; if (cur && cur.hp > 0 && G.inBattle) { G.target = i; updateEnemyArea(); } };
      area.appendChild(slot);
    });
    updateEnemyArea();
  };

  var updateEnemyArea = function() {
    const area = $('enemyArea');
    if (!area || !area.children.length) { renderEnemyArea(); return; }
    const list = getEnemies();
    if (area._n !== list.length || area.children.length !== list.length) { renderEnemyArea(); return; }
    list.forEach((e, i) => {
      const slot = area.children[i];
      if (!slot) return;
      const dead = e.hp <= 0;
      slot.style.opacity = dead ? '0.28' : '1';
      const it = e.intent, s = e.strength;
      const badge = slot.querySelector('.intent-badge');
      if (badge) {
        badge.style.opacity = (!dead && it) ? '1' : '.25';
        badge.textContent = (!dead && it && IMAP[it.type]) ? IMAP[it.type](it, s) : ((!dead && it) ? '?' : '—');
      }
      const nm = slot.querySelector('.es-name');
      if (nm) nm.textContent = (e.def.isFinalBoss && e.phase === 2 ? '🔥' : '') + e.name;
      const bar = slot.querySelector('.es-hpbar > span'); if (bar) bar.style.width = clamp((e.hp / e.maxHp) * 100, 0, 100) + '%';
      const hp = slot.querySelector('.es-hp'); if (hp) hp.textContent = `${e.hp}/${e.maxHp}`;
      const tags = []; if (e.block > 0) tags.push('🛡' + e.block); if (e.strength > 0) tags.push('⚔' + e.strength); if (e.vulnerable > 0) tags.push('🎯' + e.vulnerable); if (e.poison > 0) tags.push('☠' + e.poison);
      const tg = slot.querySelector('.es-tags'); if (tg) tg.textContent = tags.join(' ');
      slot.classList.toggle('targeting', i === G.target && !dead);
    });
  };

  var hideTopbar = function() { const p = $('topbar'); if (p) p.style.visibility = 'hidden'; };
  var showTopbar = function() { const p = $('topbar'); if (p) p.style.visibility = 'visible'; };

  /* ---------- 畫面渲染 ---------- */
  var refresh = function() {
    if (!G) return;
    const h = G.hero;
    $('goldVal').textContent = G.gold;
    $('heroHpText').textContent = `${h.hp} / ${h.maxHp}`;
    $('heroHpFill').style.width = `${clamp((h.hp / h.maxHp) * 100, 0, 100)}%`;
    $('heroBlock').textContent = `🛡 護盾 ${h.block}`;
    $('heroStrength').textContent = `💪 力量 ${h.strength}`;
    $('heroStrength').style.outline = h.strength ? '1px solid #ff8a7a' : '';
    $('heroEnergy').textContent = `✦ 能量 ${h.energy}/${h.maxEnergy}`;
    const vEl = $('heroVuln'), pEl = $('heroPoison');
    if (vEl) { vEl.textContent = `🎯 易傷 ${h.vulnerable}`; vEl.style.outline = h.vulnerable ? '1px solid #c794ff' : ''; }
    if (pEl) { pEl.textContent = `☠ 中毒 ${h.poison}`; pEl.style.outline = h.poison ? '1px solid #a4f2ba' : ''; }

    const heroTags = [];
    if (h.intangible > 0) heroTags.push(`<span class="buff">🌫️ 無形 ${h.intangible}</span>`);
    if (h.reflect > 0) heroTags.push(`<span class="buff">🪞 反傷 ${h.reflect}</span>`);
    G.artifacts.forEach((id) => {
      const a = ARTIFACT_DEFS.find((x) => x.id === id);
      if (a) heroTags.push(`<span class="badge" title="${a.desc}">${a.icon}</span>`);
    });
    $('heroBuffs').innerHTML = heroTags.join('');

    if (G.enemy && G.inBattle) {
      $('stageLabel').textContent = `第 ${G.depth} / ${G.maxDepth} 層・${enemyLabel(G.node)} ・ ${G.diff.name}`;
    }
    if (G.inBattle) renderEnemyArea();

    $('drawCount').textContent = G.draw.length;
    $('discardCount').textContent = G.discard.length;
    $('exhaustCount').textContent = G.exhaust.length;

    // 深度进度条（1..maxDepth）
    const pMap = $('progressMap');
    pMap.innerHTML = '';
    for (let i = 1; i <= G.maxDepth; i++) {
      const d = document.createElement('div');
      d.className = 'map-dot' + (i < G.depth ? ' done' : i === G.depth ? ' current' : '');
      d.style.width = '20px'; d.style.height = '20px'; d.style.fontSize = '10px';
      d.textContent = i >= G.maxDepth - 1 ? '🐉' : (i === 1 ? '起' : i);
      d.title = `第 ${i} 層`;
      pMap.appendChild(d);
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
          <div class="type-badge" style="background:${TYPE_COLOR[card.type] || '#3c304e'}">${TYPE_LABEL[card.type] || ''}</div>
          <div style="font-size:26px;line-height:1">${card.icon}</div>
          <strong style="font-size:12.5px;color:${card.upgraded ? '#fde047' : '#efe7d8'}">${card.name}</strong>
          <div style="font-size:10.5px;color:#cbd5e1;line-height:1.35">${card.desc}</div>
          ${card.dmg ? `<div class="card-stats">⚔ ${card.dmg}${G.hero.strength ? '+' + G.hero.strength : ''}${card.hits ? ' ×' + card.hits : ''} 傷</div>` : (card.block ? `<div class="card-stats">🛡 ${card.block} 盾</div>` : '')}
        </div>`;
      el.onclick = () => playCard(idx);
      handEl.appendChild(el);
    });
  };

  /* ---------- 本地存檔（局外成长） ---------- */
  let STORE = { pts: 0, meta: {}, wins: 0, runs: 0, best: 0 };
  const META = STORE.meta;
  var loadStore = function() {
    try {
      const s = JSON.parse(localStorage.getItem('ss_store') || '{}');
      STORE.pts = s.pts || 0; STORE.wins = s.wins || 0; STORE.runs = s.runs || 0; STORE.best = s.best || 0;
      // 保持 META === STORE.meta 同一物件參照
      Object.keys(STORE.meta).forEach((k) => delete STORE.meta[k]);
      Object.assign(STORE.meta, s.meta || {});
    } catch (e) {}
  };
  var saveStore = function() { try { localStorage.setItem('ss_store', JSON.stringify(STORE)); } catch (e) {} }

  var toMainMenu = function() {
    $('endOverlay').classList.add('hidden');
    $('modalOverlay').classList.add('hidden');
    openDifficultyMenu();
  };

  $('endTurnBtn').onclick = endTurn;
  $('restartBtn').onclick = () => toMainMenu();
  $('muteBtn').onclick = () => { muted = !muted; $('muteBtn').textContent = muted ? '🔇' : '🔊'; };
  $('drawPile').onclick = () => openPileModal('draw');
  $('discardPile').onclick = () => openPileModal('discard');
  $('exhaustPile').onclick = () => openPileModal('exhaust');

  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm') $('muteBtn').click();
    if (e.key.toLowerCase() === 'e') endTurn();
    if (e.key >= '1' && e.key <= '9') playCard(parseInt(e.key, 10) - 1);
  });

  (function __init() { loadStore(); openDifficultyMenu(); })();
})();
