// Cyber Defense TD - 資安機房塔防
// 鎖定 1x DPR，使用離屏 Canvas 烘焙光暈

// ==================== 初始化 ====================
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const DPR = 1;

// 圖片資源
const glowImages = {};
let spritesLoaded = false;

// 遊戲狀態
let gameState = {
    running: false,
    paused: false,
    speed: 1,
    map: 1,
    gold: 1000,
    lives: 20,
    wave: 0,
    enemies: [],
    towers: [],
    projectiles: [],
    particles: [],
    selectedTower: null,
    enemySpawned: 0,
    enemiesKilled: 0,
    currentWave: null,
    waveActive: false,
    nextSpawnTime: 0,
    empCooldown: 0,
    empReady: true
};

// 塔的定義
const TOWER_TYPES = {
    firewall: {
        name: '防火牆塔',
        cost: 150,
        color: '#00d4ff',
        upgradeCost: { 1: 100, 2: 200, 3: 300 },
        damage: 0.3,
        attackSpeed: 60,
        range: 120,
        effect: 'slow',
        effectValue: 0.5,
        effectDuration: 120,
        level: 1,
        maxLevel: 3
    },
    waf: {
        name: 'WAF 雷射塔',
        cost: 200,
        color: '#00ff88',
        upgradeCost: { 1: 120, 2: 250, 3: 400 },
        damage: 20,
        attackSpeed: 8,
        range: 150,
        critChance: 0.3,
        critMultiplier: 2,
        level: 1,
        maxLevel: 3
    },
    edr: {
        name: 'EDR 飛彈塔',
        cost: 300,
        color: '#ff6600',
        upgradeCost: { 1: 150, 2: 300, 3: 500 },
        damage: 50,
        attackSpeed: 120,
        range: 250,
        aoe: 60,
        aoeDamage: 30,
        level: 1,
        maxLevel: 3
    },
    siem: {
        name: 'SIEM 雷達塔',
        cost: 400,
        color: '#aa44ff',
        upgradeCost: { 1: 200, 2: 350, 3: 600 },
        damage: 10,
        attackSpeed: 30,
        range: 180,
        effect: 'boost',
        effectValue: 0.5,
        effectDuration: 90,
        level: 1,
        maxLevel: 3,
        detectInvisible: true
    }
};

// 敵人類型
const ENEMY_TYPES = {
    crawler: {
        name: '爬蟲',
        health: 100,
        speed: 3,
        reward: 15,
        color: '#ff4444',
        size: 18
    },
    ransomware: {
        name: '勒索病毒',
        health: 300,
        speed: 1.5,
        reward: 35,
        armor: 0.5,
        color: '#ff0088',
        size: 22
    },
    invisible: {
        name: '0-Day',
        health: 80,
        speed: 2.5,
        reward: 25,
        color: '#6600ff',
        size: 16,
        invisible: true,
        visibleTime: 180
    },
    boss: {
        name: 'APT 魔王',
        health: 5000,
        speed: 1,
        reward: 500,
        armor: 0.8,
        color: '#ff0000',
        size: 35
    }
};

// 地圖定義
const MAPS = {
    1: {
        name: 'S 型通道',
        path: [
            {x: 0, y: 100},
            {x: 200, y: 100},
            {x: 200, y: 300},
            {x: 400, y: 300},
            {x: 400, y: 500},
            {x: 600, y: 500},
            {x: 600, y: 200},
            {x: 800, y: 200},
            {x: 800, y: 450},
            {x: 950, y: 450},
            {x: 950, y: 600}
        ],
        spawnPoint: {x: 0, y: 100},
        exitPoint: {x: 950, y: 600}
    },
    2: {
        name: '雙入口匯流機房',
        path: [
            {x: 0, y: 150},
            {x: 150, y: 150},
            {x: 150, y: 450},
            {x: 350, y: 450},
            {x: 350, y: 200},
            {x: 550, y: 200},
            {x: 550, y: 500},
            {x: 750, y: 500},
            {x: 750, y: 300},
            {x: 950, y: 300},
            {x: 950, y: 100},
            {x: 800, y: 100},
            {x: 800, y: 600}
        ],
        spawnPoints: [
            {x: 0, y: 150},
            {x: 0, y: 450}
        ],
        exitPoint: {x: 800, y: 600}
    }
};

// 音效
let audioCtx = null;
let muted = false;

function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playSound(type) {
    if (muted || !audioCtx) return;
    
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    switch(type) {
        case 'shoot':
            oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.1);
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.1);
            break;
        case 'explosion':
            oscillator.type = 'sawtooth';
            oscillator.frequency.setValueAtTime(200, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(50, audioCtx.currentTime + 0.3);
            gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.3);
            break;
        case 'damage':
            oscillator.type = 'square';
            oscillator.frequency.setValueAtTime(150, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.15);
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.15);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.15);
            break;
        case 'emp':
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(200, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.5);
            gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.5);
            break;
    }
}

// ==================== 圖片烘焙 ====================
function createGlowImage(color) {
    const size = 40;
    const canvas = document.createElement('canvas');
    canvas.width = size * 2;
    canvas.height = size * 2;
    const ctx = canvas.getContext('2d');
    
    const centerX = size;
    const centerY = size;
    
    // 內部實心
    const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, size);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.5, color + '80');
    gradient.addColorStop(1, 'transparent');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(centerX, centerY, size, 0, Math.PI * 2);
    ctx.fill();
    
    return canvas;
}

function loadSprites() {
    // 烘焙各種顏色的光暈
    Object.keys(TOWER_TYPES).forEach(type => {
        glowImages[type] = createGlowImage(TOWER_TYPES[type].color);
    });
    
    spritesLoaded = true;
}

// ==================== 遊戲對象創建 ====================
function createEnemy(type, wave = 1) {
    const template = ENEMY_TYPES[type];
    const enemy = {
        ...template,
        id: Date.now() + Math.random(),
        health: template.health * (1 + wave * 0.2),
        maxHealth: template.health * (1 + wave * 0.2),
        x: MAPS[gameState.map].spawnPoint.x,
        y: MAPS[gameState.map].spawnPoint.y,
        targetIndex: 0,
        frozen: 0,
        slowed: 0,
        boosted: 0,
        visibleTime: 0,
        hitFlash: 0,
        targetSpawn: 0
    };
    
    // 地圖2的雙入口
    if (gameState.map === 2) {
        enemy.x = MAPS[2].spawnPoints[enemy.targetSpawn].x;
        enemy.y = MAPS[2].spawnPoints[enemy.targetSpawn].y;
        enemy.targetSpawn++;
    }
    
    return enemy;
}

function createTower(type, x, y) {
    const template = TOWER_TYPES[type];
    return {
        ...template,
        id: Date.now() + Math.random(),
        x: x,
        y: y,
        level: 1,
        cooldown: 0,
        angle: 0,
        target: null,
        boostTimer: 0
    };
}

function createProjectile(tower, target) {
    return {
        x: tower.x,
        y: tower.y,
        target: target,
        damage: tower.damage,
        speed: 8,
        isLaser: tower.type === 'waf',
        isExplosion: tower.type === 'edr',
        aoe: tower.aoe,
        aoeDamage: tower.aoeDamage,
        crit: false,
        critMultiplier: tower.critMultiplier,
        critChance: tower.critChance,
        trail: []
    };
}

function createParticle(x, y, color) {
    return {
        x: x,
        y: y,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        life: 30,
        color: color,
        size: Math.random() * 4 + 2
    };
}

// ==================== 波次定義 ====================
function getWaveConfig(wave) {
    const configs = [];
    
    for (let i = 1; i <= 10; i++) {
        if (i === 5 || i === 10) {
            configs.push({ type: 'boss', count: 1, delay: 200 });
        } else if (i % 3 === 0) {
            configs.push({ type: 'invisible', count: 3, delay: 40 });
        } else if (i % 2 === 0) {
            configs.push({ type: 'ransomware', count: 4, delay: 30 });
        } else {
            configs.push({ type: 'crawler', count: 5, delay: 25 });
        }
    }
    
    return configs[wave - 1] || { type: 'crawler', count: 5, delay: 25 };
}

// ==================== 地圖路徑計算 ====================
function getMapPath() {
    return MAPS[gameState.map].path;
}

function getMapSpawnPoints() {
    return MAPS[gameState.map].spawnPoint || MAPS[gameState.map].spawnPoints;
}

function getMapExitPoint() {
    return MAPS[gameState.map].exitPoint;
}

function getWaypoint(enemy) {
    const path = getMapPath();
    
    if (gameState.map === 2) {
        const spawnPoints = getMapSpawnPoints();
        if (enemy.targetSpawn < spawnPoints.length) {
            return spawnPoints[enemy.targetSpawn];
        }
    }
    
    if (enemy.targetIndex >= path.length) return getMapExitPoint();
    return path[enemy.targetIndex];
}

// ==================== 繪製函數 ====================
function drawShadow(x, y, size, color) {
    const gradient = ctx.createRadialGradient(x, y + size * 0.5, 0, x, y + size * 0.5, size);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
    gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.1)');
    gradient.addColorStop(1, 'transparent');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(x, y + size * 0.5, size * 0.8, size * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawTower(tower) {
    ctx.save();
    ctx.translate(tower.x, tower.y);
    
    // 底座陰影
    drawShadow(0, 0, 25, tower.color);
    
    // 光暈
    ctx.drawImage(glowImages[tower.type], -20, -20, 40, 40);
    
    // 底座
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 20);
    gradient.addColorStop(0, '#444');
    gradient.addColorStop(1, '#222');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    
    // 頂部裝飾
    ctx.fillStyle = tower.color;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    
    // 砲管旋轉
    ctx.rotate(tower.angle);
    
    // 砲管
    const barrelGradient = ctx.createLinearGradient(0, 0, 25, 0);
    barrelGradient.addColorStop(0, '#555');
    barrelGradient.addColorStop(0.5, '#333');
    barrelGradient.addColorStop(1, '#666');
    
    ctx.fillStyle = barrelGradient;
    ctx.fillRect(0, -4, 22, 8);
    
    // 砲管發光
    ctx.fillStyle = tower.color;
    ctx.fillRect(0, -4, 4, 8);
    
    // 等級標記
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Lv' + tower.level, 0, -22);
    
    // 升級高亮
    if (tower.level < tower.maxLevel) {
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
    }
    
    ctx.restore();
}

function drawEnemy(enemy) {
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    
    // 受擊閃白
    if (enemy.hitFlash > 0) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(255, 255, 255, ${enemy.hitFlash / 10})`;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.size, 0, Math.PI * 2);
        ctx.fill();
        enemy.hitFlash = 0;
    }
    
    // 不可見效果
    if (enemy.invisible && !enemy.visibleTime) {
        ctx.globalAlpha = 0.3;
    }
    
    // 腳下陰影
    drawShadow(0, 0, enemy.size, enemy.color);
    
    // 敵人主體
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, enemy.size);
    gradient.addColorStop(0, enemy.color);
    gradient.addColorStop(0.7, enemy.color + 'aa');
    gradient.addColorStop(1, enemy.color + '44');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, enemy.size, 0, Math.PI * 2);
    ctx.fill();
    
    // 眼睛
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-4, -2, 3, 0, Math.PI * 2);
    ctx.arc(4, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    
    // 血條
    const barWidth = enemy.size * 2;
    const barHeight = 4;
    const barY = -enemy.size - 10;
    const healthPercent = enemy.health / enemy.maxHealth;
    
    // 血條背景
    ctx.fillStyle = '#333';
    ctx.fillRect(-barWidth / 2, barY, barWidth, barHeight);
    
    // 血條內容
    const healthGradient = ctx.createLinearGradient(-barWidth / 2, 0, barWidth / 2, 0);
    healthGradient.addColorStop(0, '#ff0000');
    healthGradient.addColorStop(0.3, '#ff8800');
    healthGradient.addColorStop(0.6, '#ffff00');
    healthGradient.addColorStop(1, '#00ff00');
    
    ctx.fillStyle = healthGradient;
    ctx.fillRect(-barWidth / 2, barY, barWidth * healthPercent, barHeight);
    
    // 狀態效果
    if (enemy.frozen > 0) {
        ctx.fillStyle = 'rgba(0, 212, 255, 0.5)';
        ctx.fillRect(-barWidth / 2, barY - 6, barWidth * healthPercent, 2);
    }
    if (enemy.slowed > 0) {
        ctx.fillStyle = 'rgba(0, 255, 136, 0.5)';
        ctx.fillRect(-barWidth / 2, barY - 4, barWidth * healthPercent, 2);
    }
    
    // 0-Day 隱形標記
    if (enemy.invisible) {
        ctx.fillStyle = '#ff00ff';
        ctx.font = '8px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('?', 0, 4);
    }
    
    // SIEM 探測高亮
    if (enemy.visibleTime > 0) {
        ctx.strokeStyle = '#ff00ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, enemy.size + 5, 0, Math.PI * 2);
        ctx.stroke();
    }
    
    ctx.restore();
}

function drawProjectile(projectile) {
    if (projectile.isLaser) {
        // 雷射效果
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#00ff88';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(projectile.x, projectile.y);
        ctx.lineTo(projectile.target.x, projectile.target.y);
        ctx.stroke();
        ctx.shadowBlur = 0;
        
        // 雷射尾跡
        ctx.strokeStyle = 'rgba(0, 255, 136, 0.3)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(projectile.x, projectile.y);
        ctx.lineTo(projectile.target.x, projectile.target.y);
        ctx.stroke();
    } else if (projectile.isExplosion) {
        // 飛彈飛行
        ctx.fillStyle = '#ff6600';
        ctx.beginPath();
        ctx.arc(projectile.x, projectile.y, 5, 0, Math.PI * 2);
        ctx.fill();
        
        // 尾跡
        ctx.fillStyle = 'rgba(255, 102, 0, 0.5)';
        ctx.beginPath();
        ctx.arc(projectile.x - 2, projectile.y + 2, 3, 0, Math.PI * 2);
        ctx.arc(projectile.x - 4, projectile.y + 4, 2, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // 一般子彈
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(projectile.x, projectile.y, 3, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#00d4ff';
        ctx.beginPath();
        ctx.arc(projectile.x, projectile.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawParticle(particle) {
    ctx.fillStyle = particle.color;
    ctx.globalAlpha = particle.life / 30;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
}

function drawRange(tower) {
    if (!tower) return;
    
    ctx.strokeStyle = tower.color;
    ctx.globalAlpha = 0.3;
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tower.x, tower.y, tower.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
}

function drawMap() {
    // 地板
    ctx.fillStyle = '#0a0a15';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 機房格子
    for (let x = 0; x < canvas.width; x += 50) {
        for (let y = 0; y < canvas.height; y += 50) {
            if ((x + y) % 100 === 0) {
                ctx.fillStyle = '#151525';
                ctx.fillRect(x, y, 50, 50);
            }
        }
    }
    
    // 路徑
    const path = getMapPath();
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 60;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    
    for (let i = 1; i < path.length; i++) {
        const prev = path[i - 1];
        const curr = path[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        
        ctx.quadraticCurveTo(prev.x + (curr.x - prev.x) / 2, prev.y, midX, midY);
    }
    
    ctx.lineTo(path[path.length - 1].x, path[path.length - 1].y);
    ctx.stroke();
    
    // 路徑邊框
    ctx.strokeStyle = '#2a2a4a';
    ctx.lineWidth = 65;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);
    
    for (let i = 1; i < path.length; i++) {
        const prev = path[i - 1];
        const curr = path[i];
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        
        ctx.quadraticCurveTo(prev.x + (curr.x - prev.x) / 2, prev.y, midX, midY);
    }
    
    ctx.lineTo(path[path.length - 1].x, path[path.length - 1].y);
    ctx.stroke();
    ctx.setLineDash([]);
}

function drawEMP() {
    // EMP 冷卻指示器
    if (gameState.empCooldown > 0) {
        document.getElementById('emp-btn').classList.add('on-cooldown');
    } else {
        document.getElementById('emp-btn').classList.remove('on-cooldown');
    }
}

// ==================== 遊戲邏輯 ====================
function update(deltaTime) {
    if (!gameState.running || gameState.paused) return;
    
    // 縮放時間
    const timeScale = gameState.speed;
    const scaledDelta = deltaTime * timeScale;
    
    // EMP 冷卻
    if (gameState.empCooldown > 0) {
        gameState.empCooldown -= scaledDelta;
        if (gameState.empCooldown <= 0) {
            gameState.empCooldown = 0;
            gameState.empReady = true;
        }
        document.getElementById('emp-timer').textContent = Math.ceil(gameState.empCooldown / 60);
    }
    
    // 波次邏輯
    if (!gameState.waveActive) {
        // 檢查是否可以發射下一波
        if (gameState.enemySpawned < gameState.currentWave.count) {
            if (Date.now() >= gameState.nextSpawnTime) {
                spawnEnemy(gameState.currentWave.type);
                gameState.nextSpawnTime = Date.now() + gameState.currentWave.delay * 1000;
            }
        } else if (gameState.enemies.length === 0) {
            // 下一波
            if (gameState.wave < 10) {
                startNextWave();
            } else {
                endGame(true);
            }
        }
    }
    
    // 更新敵人
    for (let i = gameState.enemies.length - 1; i >= 0; i--) {
        const enemy = gameState.enemies[i];
        
        // 狀態效果時間
        if (enemy.frozen > 0) enemy.frozen -= scaledDelta;
        if (enemy.slowed > 0) enemy.slowed -= scaledDelta;
        if (enemy.boosted > 0) enemy.boosted -= scaledDelta;
        
        // 不可見時間
        if (enemy.invisible) {
            enemy.visibleTime -= scaledDelta;
            if (enemy.visibleTime <= 0) {
                enemy.invisible = false;
            }
        }
        
        // 移動
        const speed = enemy.speed * (1 - (enemy.slowed * 0.5));
        if (enemy.frozen > 0) {
            // 凍結時間內不動
        } else {
            const target = getWaypoint(enemy);
            const dx = target.x - enemy.x;
            const dy = target.y - enemy.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 5) {
                enemy.targetIndex++;
                if (gameState.map === 2 && enemy.targetSpawn >= getMapSpawnPoints().length) {
                    enemy.targetIndex = 0;
                }
            } else {
                enemy.x += (dx / dist) * speed;
                enemy.y += (dy / dist) * speed;
            }
        }
        
        // 檢查是否到終點
        if (enemy.targetIndex >= getMapPath().length) {
            gameState.lives--;
            updateUI();
            gameState.enemies.splice(i, 1);
            
            if (gameState.lives <= 0) {
                endGame(false);
            }
        }
    }
    
    // 更新塔
    for (const tower of gameState.towers) {
        // 冷卻
        if (tower.cooldown > 0) {
            tower.cooldown -= scaledDelta;
            continue;
        }
        
        // 檢測目標
        let target = null;
        let minDist = tower.range;
        
        for (const enemy of gameState.enemies) {
            const dx = enemy.x - tower.x;
            const dy = enemy.y - tower.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist <= tower.range) {
                // 檢查是否可見
                if (enemy.invisible && !tower.detectInvisible) continue;
                
                target = enemy;
                minDist = dist;
                break;
            }
        }
        
        if (target) {
            // 旋轉砲管
            tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
            
            // 攻擊
            if (tower.type === 'waf' || tower.type === 'firewall') {
                // 立即攻擊
                const damage = tower.damage;
                const isCrit = Math.random() < tower.critChance;
                const finalDamage = isCrit ? damage * tower.critMultiplier : damage;
                
                target.health -= finalDamage;
                playSound('damage');
                
                if (target.health <= 0) {
                    killEnemy(target);
                }
                
                // 持續傷害
                if (tower.type === 'firewall') {
                    setTimeout(() => {
                        if (target.health > 0 && tower.cooldown <= 0) {
                            target.health -= tower.damage;
                            if (target.health <= 0) killEnemy(target);
                        }
                    }, 1000);
                }
                
                tower.cooldown = tower.attackSpeed;
            }
        }
        
        // SIEM 強化效果
        if (tower.type === 'siem') {
            // 強化周圍防禦塔
            for (const otherTower of gameState.towers) {
                if (otherTower === tower) continue;
                const dx = otherTower.x - tower.x;
                const dy = otherTower.y - tower.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                
                if (dist < tower.range) {
                    otherTower.boostTimer = tower.effectDuration;
                }
            }
        }
    }
    
    // 更新射擊塔
    for (const tower of gameState.towers) {
        if (tower.type === 'waf' || tower.type === 'firewall') continue;
        
        if (tower.cooldown > 0) {
            tower.cooldown -= scaledDelta;
            continue;
        }
        
        let target = null;
        let minDist = tower.range;
        
        for (const enemy of gameState.enemies) {
            const dx = enemy.x - tower.x;
            const dy = enemy.y - tower.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist <= tower.range) {
                if (enemy.invisible && !tower.detectInvisible) continue;
                target = enemy;
                minDist = dist;
                break;
            }
        }
        
        if (target) {
            tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
            
            // 增加攻速
            let attackSpeed = tower.attackSpeed;
            if (tower.boostTimer > 0) {
                attackSpeed *= 0.5;
            }
            
            tower.cooldown = attackSpeed;
            
            // 發射
            const projectile = createProjectile(tower, target);
            if (tower.type === 'waf') {
                // 雷射直接傷害
            } else {
                gameState.projectiles.push(projectile);
                playSound('shoot');
            }
        }
    }
    
    // 更新子彈
    for (let i = gameState.projectiles.length - 1; i >= 0; i--) {
        const proj = gameState.projectiles[i];
        const target = proj.target;
        
        if (!target || target.health <= 0) {
            gameState.projectiles.splice(i, 1);
            continue;
        }
        
        if (proj.isLaser) {
            // 雷射直接造成傷害
            target.health -= proj.damage;
            playSound('damage');
            if (target.health <= 0) {
                killEnemy(target);
            }
            gameState.projectiles.splice(i, 1);
        } else if (proj.isExplosion) {
            // 飛彈追蹤
            const dx = target.x - proj.x;
            const dy = target.y - proj.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < 10) {
                // 爆炸
                gameState.projectiles.splice(i, 1);
                playSound('explosion');
                
                // AOE 傷害
                for (const enemy of gameState.enemies) {
                    const distToEnemy = Math.sqrt(
                        Math.pow(enemy.x - proj.x, 2) + Math.pow(enemy.y - proj.y, 2)
                    );
                    
                    if (distToEnemy <= proj.aoe) {
                        enemy.health -= proj.aoeDamage;
                        enemy.hitFlash = 5;
                        
                        // 粒子效果
                        for (let j = 0; j < 8; j++) {
                            gameState.particles.push(
                                createParticle(enemy.x, enemy.y, '#ff6600')
                            );
                        }
                        
                        if (enemy.health <= 0) {
                            killEnemy(enemy);
                        }
                    }
                }
            } else {
                proj.x += (dx / dist) * proj.speed;
                proj.y += (dy / dist) * proj.speed;
            }
        }
    }
    
    // 更新粒子
    for (let i = gameState.particles.length - 1; i >= 0; i--) {
        const p = gameState.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) {
            gameState.particles.splice(i, 1);
        }
    }
}

function spawnEnemy(type) {
    const enemy = createEnemy(type, gameState.wave);
    gameState.enemies.push(enemy);
    gameState.enemySpawned++;
}

function killEnemy(enemy) {
    gameState.gold += enemy.reward;
    gameState.enemiesKilled++;
    updateUI();
}

function startNextWave() {
    gameState.wave++;
    gameState.waveActive = true;
    gameState.enemySpawned = 0;
    
    const waveConfig = getWaveConfig(gameState.wave);
    gameState.currentWave = waveConfig;
    
    document.getElementById('wave-display').textContent = gameState.wave;
    updateUI();
}

function activateEMP() {
    if (!gameState.empReady || !gameState.running || gameState.paused) return;
    
    initAudio();
    playSound('emp');
    
    // 冷卻
    gameState.empCooldown = 60;
    gameState.empReady = false;
    
    // 定身敵人
    for (const enemy of gameState.enemies) {
        enemy.frozen = 180; // 3秒
        enemy.x -= 10; // 推開一點
    }
    
    // 範圍傷害
    for (const tower of gameState.towers) {
        const aoe = tower.type === 'edr' ? tower.aoe : 60;
        for (const enemy of gameState.enemies) {
            const dist = Math.sqrt(
                Math.pow(enemy.x - tower.x, 2) + Math.pow(enemy.y - tower.y, 2)
            );
            
            if (dist <= aoe) {
                enemy.health -= tower.damage * 0.5;
                enemy.hitFlash = 10;
                if (enemy.health <= 0) {
                    killEnemy(enemy);
                }
            }
        }
    }
    
    // 粒子效果
    for (const tower of gameState.towers) {
        for (let i = 0; i < 15; i++) {
            gameState.particles.push(
                createParticle(tower.x, tower.y, '#00d4ff')
            );
        }
    }
    
    updateUI();
}

// ==================== UI 更新 ====================
function updateUI() {
    document.getElementById('gold-display').textContent = Math.floor(gameState.gold);
    document.getElementById('lives-display').textContent = gameState.lives;
    document.getElementById('wave-display').textContent = gameState.wave;
    
    // 更新塔價格
    for (const type in TOWER_TYPES) {
        const tower = TOWER_TYPES[type];
        const costEl = document.getElementById(type + '-cost');
        if (costEl) {
            costEl.textContent = Math.floor(tower.cost);
        }
    }
}

// ==================== 主循環 ====================
let lastTime = 0;
function gameLoop(timestamp) {
    const deltaTime = timestamp - lastTime;
    lastTime = timestamp;
    
    // 更新
    update(deltaTime);
    
    // 繪製
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    drawMap();
    
    // 繪製塔
    for (const tower of gameState.towers) {
        drawTower(tower);
        if (gameState.selectedTower === tower) {
            drawRange(tower);
        }
    }
    
    // 繪製敵人
    for (const enemy of gameState.enemies) {
        drawEnemy(enemy);
    }
    
    // 繪製子彈
    for (const proj of gameState.projectiles) {
        drawProjectile(proj);
    }
    
    // 繪製粒子
    for (const p of gameState.particles) {
        drawParticle(p);
    }
    
    // EMP 效果
    drawEMP();
    
    // 選中的塔
    if (gameState.selectedTower) {
        const tower = gameState.selectedTower;
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 5]);
        ctx.beginPath();
        ctx.arc(tower.x, tower.y, tower.range, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
    }
    
    // 選擇的建築區域
    if (gameState.selectedTower) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(
            Math.floor(gameState.mouseX / 25) * 25,
            Math.floor(gameState.mouseY / 25) * 25,
            25, 25
        );
        ctx.setLineDash([]);
    }
    
    requestAnimationFrame(gameLoop);
}

// ==================== 事件處理 ====================
function setupEventListeners() {
    // 建塔選擇
    document.querySelectorAll('.tower-slot').forEach(slot => {
        slot.addEventListener('click', () => {
            const towerType = slot.dataset.tower;
            gameState.selectedTower = TOWER_TYPES[towerType];
            
            // 更新 UI
            document.querySelectorAll('.tower-slot').forEach(s => s.classList.remove('selected'));
            slot.classList.add('selected');
            
            // 顯示成本
            document.getElementById('tooltip').style.display = 'block';
            document.getElementById('tooltip').textContent = `點擊空地建築 ${gameState.selectedTower.name} (💰${gameState.selectedTower.cost})`;
        });
    });
    
    // 地圖選擇
    document.getElementById('map1-btn').addEventListener('click', () => {
        gameState.map = 1;
        document.getElementById('map1-btn').classList.add('active');
        document.getElementById('map2-btn').classList.remove('active');
        resetGame();
    });
    
    document.getElementById('map2-btn').addEventListener('click', () => {
        gameState.map = 2;
        document.getElementById('map2-btn').classList.add('active');
        document.getElementById('map1-btn').classList.remove('active');
        resetGame();
    });
    
    // 開始遊戲
    document.getElementById('start-btn').addEventListener('click', startGame);
    
    // 速度控制
    document.getElementById('speed-1x').addEventListener('click', () => {
        gameState.speed = 1;
        document.getElementById('speed-1x').classList.add('active');
        document.getElementById('speed-2x').classList.remove('active');
    });
    
    document.getElementById('speed-2x').addEventListener('click', () => {
        gameState.speed = 2;
        document.getElementById('speed-2x').classList.add('active');
        document.getElementById('speed-1x').classList.remove('active');
    });
    
    document.getElementById('pause-btn').addEventListener('click', () => {
        gameState.paused = !gameState.paused;
        document.getElementById('pause-btn').textContent = gameState.paused ? '繼續' : '暫停';
    });
    
    // 靜音
    document.getElementById('mute-btn').addEventListener('click', () => {
        muted = !muted;
        document.getElementById('mute-btn').textContent = muted ? '🔇 聲音' : '🔊 聲音';
    });
    
    // EMP
    document.getElementById('emp-btn').addEventListener('click', activateEMP);
    
    // 提前出兵
    document.getElementById('advance-wave').addEventListener('click', () => {
        if (gameState.gold >= 100 && !gameState.waveActive) {
            gameState.gold -= 100;
            const waveConfig = getWaveConfig(gameState.wave);
            gameState.enemySpawned = waveConfig.count;
            gameState.nextSpawnTime = 0;
            updateUI();
        }
    });
    
    // 遊戲畫布點擊
    canvas.addEventListener('click', (e) => {
        if (!gameState.running) return;
        
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // 檢查是否點擊塔
        for (const tower of gameState.towers) {
            const dist = Math.sqrt(Math.pow(tower.x - x, 2) + Math.pow(tower.y - y, 2));
            if (dist < 25) {
                // 處理塔的點擊（升級/出售）
                handleTowerClick(tower);
                return;
            }
        }
        
        // 建築新塔
        if (gameState.selectedTower) {
            buildTower(x, y);
        }
    });
    
    // 鼠標移動
    canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        gameState.mouseX = e.clientX - rect.left;
        gameState.mouseY = e.clientY - rect.top;
        
        // 顯示提示
        if (gameState.selectedTower) {
            document.getElementById('tooltip').style.display = 'block';
            document.getElementById('tooltip').textContent = `位置: (${Math.floor(gameState.mouseX / 25) * 25}, ${Math.floor(gameState.mouseY / 25) * 25})`;
        }
    });
    
    canvas.addEventListener('mouseleave', () => {
        document.getElementById('tooltip').style.display = 'none';
    });
    
    // 遊戲結束按鈕
    document.getElementById('restart-btn').addEventListener('click', () => {
        resetGame();
        startGame();
    });
    
    document.getElementById('next-level-btn').addEventListener('click', () => {
        gameState.map = gameState.map === 1 ? 2 : 1;
        document.getElementById('map1-btn').classList.toggle('active', gameState.map === 1);
        document.getElementById('map2-btn').classList.toggle('active', gameState.map === 2);
        resetGame();
        startGame();
    });
}

function handleTowerClick(tower) {
    initAudio();
    
    // 升級
    if (tower.level < tower.maxLevel && gameState.gold >= tower.upgradeCost[tower.level]) {
        gameState.gold -= tower.upgradeCost[tower.level];
        tower.level++;
        tower.damage *= 1.3;
        tower.range *= 1.1;
        updateUI();
        playSound('damage');
    }
    // 出售
    else {
        gameState.gold += Math.floor(tower.cost * 0.7);
        const index = gameState.towers.indexOf(tower);
        gameState.towers.splice(index, 1);
        updateUI();
    }
}

function buildTower(x, y) {
    // 檢查位置是否可建
    const gridX = Math.floor(x / 25) * 25;
    const gridY = Math.floor(y / 25) * 25;
    
    // 檢查是否在路徑上
    const path = getMapPath();
    for (let i = 0; i < path.length - 1; i++) {
        const p1 = path[i];
        const p2 = path[i + 1];
        
        if (isPointInRect(gridX, gridY, 25, p1.x, p1.y, p2.x - p1.x, p2.y - p1.y)) {
            return;
        }
    }
    
    // 檢查是否已有塔
    for (const tower of gameState.towers) {
        const dist = Math.sqrt(Math.pow(tower.x - gridX, 2) + Math.pow(tower.y - gridY, 2));
        if (dist < 25) {
            return;
        }
    }
    
    // 建築
    if (gameState.gold >= gameState.selectedTower.cost) {
        gameState.gold -= gameState.selectedTower.cost;
        const tower = createTower(gameState.selectedTower.type, gridX + 12.5, gridY + 12.5);
        tower.level = 1;
        gameState.towers.push(tower);
        updateUI();
        
        // 粒子效果
        for (let i = 0; i < 10; i++) {
            gameState.particles.push(
                createParticle(tower.x, tower.y, gameState.selectedTower.color)
            );
        }
    }
}

function isPointInRect(px, py, size, rectX, rectY, rectW, rectH) {
    const left = Math.min(rectX, rectX + rectW);
    const right = Math.max(rectX, rectX + rectW);
    const top = Math.min(rectY, rectY + rectH);
    const bottom = Math.max(rectY, rectY + rectH);
    
    return px >= left && px <= right && py >= top && py <= bottom;
}

// ==================== 遊戲控制 ====================
function startGame() {
    initAudio();
    
    gameState.running = true;
    gameState.paused = false;
    gameState.selectedTower = null;
    
    document.getElementById('game-over').classList.add('hidden');
    
    // 啟動第一波
    startNextWave();
}

function resetGame() {
    gameState = {
        running: false,
        paused: false,
        speed: 1,
        map: gameState.map,
        gold: 1000,
        lives: 20,
        wave: 0,
        enemies: [],
        towers: [],
        projectiles: [],
        particles: [],
        selectedTower: null,
        enemySpawned: 0,
        enemiesKilled: 0,
        currentWave: null,
        waveActive: false,
        nextSpawnTime: 0,
        empCooldown: 0,
        empReady: true
    };
    
    document.getElementById('wave-display').textContent = '0';
    document.getElementById('speed-1x').classList.add('active');
    document.getElementById('speed-2x').classList.remove('active');
    
    updateUI();
}

function endGame(won) {
    gameState.running = false;
    
    const gameOverEl = document.getElementById('game-over');
    const titleEl = document.getElementById('game-over-title');
    const msgEl = document.getElementById('game-over-msg');
    const restartBtn = document.getElementById('restart-btn');
    const nextBtn = document.getElementById('next-level-btn');
    
    if (won) {
        titleEl.textContent = '🎉 勝利！';
        titleEl.style.color = '#00ff88';
        msgEl.textContent = `恭喜！通過第 ${gameState.wave} 波防禦！`;
        restartBtn.classList.add('hidden');
        nextBtn.classList.remove('hidden');
    } else {
        titleEl.textContent = '💀 遊戲結束';
        titleEl.style.color = '#ff4444';
        msgEl.textContent = '機房已被入侵！';
        restartBtn.classList.remove('hidden');
        nextBtn.classList.add('hidden');
    }
    
    gameOverEl.classList.remove('hidden');
}

// ==================== 初始化 ====================
window.onload = function() {
    // 鎖定 1x DPR
    canvas.width = 800;
    canvas.height = 600;
    
    // 加載資源
    loadSprites();
    
    // 設置事件
    setupEventListeners();
    
    // 啟動遊戲循環
    requestAnimationFrame(gameLoop);
};
