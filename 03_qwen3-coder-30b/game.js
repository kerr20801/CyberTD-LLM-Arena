// Cyber Defense TD Game
// 游戏变量
let canvas = document.getElementById('gameCanvas');
let ctx = canvas.getContext('2d');
let gameWidth = canvas.width;
let gameHeight = canvas.height;

// 游戏状态
let gameState = {
    gold: 500,
    lives: 20,
    wave: 1,
    waveInProgress: false,
    waveStarted: false,
    speed: 1,
    paused: false,
    muted: false,
    selectedTower: null,
    selectedTowerData: null,
    mouse: { x: 0, y: 0 },
    lastTime: 0,
    towerMenuActive: false,
    currentMap: 1,
    gameOver: false,
    victory: false,
    message: null,
    messageTimer: 0
};

// 音效
let sounds = {
    fire: null,
    explosion: null,
    upgrade: null,
    sell: null,
    click: null,
    waveStart: null,
    enemyHit: null,
    enemyDeath: null,
    emp: null
};

// 游戏对象
let towers = [];
let enemies = [];
let bullets = [];
let particles = [];
let paths = [];
let map = null;

// 塔类型定义
const TOWER_TYPES = {
    firewall: {
        name: "防火牆塔",
        cost: 50,
        baseDamage: 10,
        baseRange: 100,
        baseFireRate: 1000, // 毫秒
        color: "#4A90E2",
        icon: "🛡️",
        description: "範圍減速+持續傷害"
    },
    waf: {
        name: "WAF 雷射塔",
        cost: 75,
        baseDamage: 25,
        baseRange: 150,
        baseFireRate: 200, // 毫秒
        color: "#50C878",
        icon: "⚡",
        description: "高射速單體點射"
    },
    edr: {
        name: "EDR 飛彈塔",
        cost: 100,
        baseDamage: 50,
        baseRange: 200,
        baseFireRate: 1500, // 毫秒
        color: "#FF6347",
        icon: "💥",
        description: "遠程範圍爆炸"
    },
    siem: {
        name: "SIEM 雷達塔",
        cost: 125,
        baseDamage: 0,
        baseRange: 120,
        baseFireRate: 2000, // 毫秒
        color: "#9370DB",
        icon: "👁️",
        description: "強化周圍防禦塔"
    }
};

// 敵人类型定义
const ENEMY_TYPES = {
    crawler: {
        name: "爬蟲小兵",
        health: 50,
        maxHealth: 50,
        speed: 1.5,
        reward: 10,
        color: "#FF4500",
        size: 15,
        icon: "🕷️"
    },
    ransomware: {
        name: "勒索病毒重裝兵",
        health: 200,
        maxHealth: 200,
        speed: 1,
        reward: 25,
        color: "#8B4513",
        size: 25,
        icon: "🦠"
    },
    zeroDay: {
        name: "0-Day 隱形怪",
        health: 150,
        maxHealth: 150,
        speed: 2,
        reward: 30,
        color: "#800080",
        size: 20,
        icon: "👻",
        invisible: true
    },
    boss: {
        name: "APT 魔王 BOSS",
        health: 1000,
        maxHealth: 1000,
        speed: 0.8,
        reward: 100,
        color: "#FF0000",
        size: 40,
        icon: "🐉"
    }
};

// 路徑點
const MAP_PATHS = {
    1: [
        {x: 100, y: 300},
        {x: 300, y: 300},
        {x: 300, y: 100},
        {x: 500, y: 100},
        {x: 500, y: 300},
        {x: 700, y: 300}
    ],
    2: [
        {x: 100, y: 200},
        {x: 300, y: 200},
        {x: 300, y: 400},
        {x: 500, y: 400},
        {x: 500, y: 200},
        {x: 700, y: 200}
    ]
};

// 地圖配置
const MAP_CONFIG = {
    1: {
        name: "經典S型機房通道",
        width: 800,
        height: 600,
        path: MAP_PATHS[1],
        spawnPoint: {x: 100, y: 300},
        exitPoint: {x: 700, y: 300}
    },
    2: {
        name: "雙入口匯流機房",
        width: 800,
        height: 600,
        path: MAP_PATHS[2],
        spawnPoint: {x: 100, y: 200},
        exitPoint: {x: 700, y: 200}
    }
};

// 初始化游戏
function initGame() {
    // 设置画布尺寸
    canvas.width = gameWidth;
    canvas.height = gameHeight;
    
    // 初始化地图
    map = MAP_CONFIG[gameState.currentMap];
    paths = map.path;
    
    // 初始化音效
    initSounds();
    
    // 绑定事件
    setupEventListeners();
    
    // 开始游戏循环
    requestAnimationFrame(gameLoop);
}

// 初始化音效
function initSounds() {
    // 由于浏览器安全策略，需要用户交互才能播放音频
    // 这里创建一个简单的音效系统，但实际播放需要用户点击
    try {
        // 预创建音频上下文（用于兼容性）
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const audioContext = new AudioContext();
    } catch (e) {
        console.log("音频上下文创建失败:", e);
    }
}

// 绑定事件监听器
function setupEventListeners() {
    // 鼠标移动
    canvas.addEventListener('mousemove', handleMouseMove);
    
    // 鼠标点击
    canvas.addEventListener('click', handleMouseClick);
    
    // 键盘事件
    document.addEventListener('keydown', handleKeyDown);
    
    // UI按钮
    document.getElementById('speedButton').addEventListener('click', toggleSpeed);
    document.getElementById('pauseButton').addEventListener('click', togglePause);
    document.getElementById('muteButton').addEventListener('click', toggleMute);
    document.getElementById('empButton').addEventListener('click', useEMP);
    document.getElementById('map1').addEventListener('click', () => selectMap(1));
    document.getElementById('map2').addEventListener('click', () => selectMap(2));
    document.getElementById('upgradeButton').addEventListener('click', upgradeTower);
    document.getElementById('sellButton').addEventListener('click', sellTower);
}

// 处理鼠标移动
function handleMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    gameState.mouse.x = e.clientX - rect.left;
    gameState.mouse.y = e.clientY - rect.top;
}

// 处理鼠标点击
function handleMouseClick(e) {
    if (gameState.gameOver || gameState.victory || gameState.paused) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // 检查是否点击了塔
    let clickedTower = null;
    for (let tower of towers) {
        const dx = x - tower.x;
        const dy = y - tower.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < tower.size) {
            clickedTower = tower;
            break;
        }
    }
    
    if (clickedTower) {
        // 点击了塔，显示信息面板
        showTowerInfo(clickedTower);
        return;
    }
    
    // 检查是否在地面上点击
    if (isOnGround(x, y)) {
        // 如果有选择的塔类型，则建造塔
        if (gameState.selectedTower) {
            buildTower(x, y, gameState.selectedTower);
        }
    }
}

// 检查是否在地面上
function isOnGround(x, y) {
    // 简单的地面检测（这里假设地面是整个画布）
    return true;
}

// 建造塔
function buildTower(x, y, type) {
    const towerType = TOWER_TYPES[type];
    if (gameState.gold < towerType.cost) {
        showMessage("金幣不足！");
        return;
    }
    
    // 检查是否已有塔
    for (let tower of towers) {
        const dx = x - tower.x;
        const dy = y - tower.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance < 30) {
            showMessage("此位置已有塔！");
            return;
        }
    }
    
    // 检查是否在路径上
    if (isOnPath(x, y)) {
        showMessage("不能在路徑上建造！");
        return;
    }
    
    // 花费金币
    gameState.gold -= towerType.cost;
    updateUI();
    
    // 创建塔
    const tower = {
        type: type,
        x: x,
        y: y,
        level: 1,
        damage: towerType.baseDamage,
        range: towerType.baseRange,
        fireRate: towerType.baseFireRate,
        lastShot: 0,
        size: 20,
        color: towerType.color
    };
    
    towers.push(tower);
    
    // 播放建造音效
    playSound('click');
    
    // 取消选择
    gameState.selectedTower = null;
    hideTowerInfo();
}

// 检查是否在路径上
function isOnPath(x, y) {
    for (let i = 0; i < paths.length - 1; i++) {
        const start = paths[i];
        const end = paths[i + 1];
        
        // 检查点是否在两点之间的线上
        const distance = distanceToLineSegment(start, end, {x: x, y: y});
        if (distance < 30) {
            return true;
        }
    }
    return false;
}

// 计算点到线段的距离
function distanceToLineSegment(start, end, point) {
    const A = point.x - start.x;
    const B = point.y - start.y;
    const C = end.x - start.x;
    const D = end.y - start.y;
    
    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    if (lenSq !== 0) param = dot / lenSq;
    
    let xx, yy;
    
    if (param < 0) {
        xx = start.x;
        yy = start.y;
    } else if (param > 1) {
        xx = end.x;
        yy = end.y;
    } else {
        xx = start.x + param * C;
        yy = start.y + param * D;
    }
    
    const dx = point.x - xx;
    const dy = point.y - yy;
    return Math.sqrt(dx * dx + dy * dy);
}

// 显示塔的信息面板
function showTowerInfo(tower) {
    const towerType = TOWER_TYPES[tower.type];
    const upgradeCost = tower.level * 50;
    
    document.getElementById('towerInfo').style.display = 'flex';
    document.getElementById('towerNameDisplay').textContent = towerType.name;
    document.getElementById('towerLevel').textContent = tower.level;
    document.getElementById('upgradeCost').textContent = upgradeCost;
    gameState.selectedTowerData = tower;
}

// 隐藏塔的信息面板
function hideTowerInfo() {
    document.getElementById('towerInfo').style.display = 'none';
    gameState.selectedTowerData = null;
}

// 升级塔
function upgradeTower() {
    if (!gameState.selectedTowerData) return;
    
    const tower = gameState.selectedTowerData;
    const upgradeCost = tower.level * 50;
    
    if (gameState.gold < upgradeCost) {
        showMessage("金幣不足！");
        return;
    }
    
    gameState.gold -= upgradeCost;
    tower.level++;
    
    // 提升塔属性
    const towerType = TOWER_TYPES[tower.type];
    tower.damage += 5;
    tower.range += 10;
    tower.fireRate = Math.max(100, tower.fireRate - 100);
    
    updateUI();
    showTowerInfo(tower);
    
    playSound('upgrade');
}

// 出售塔
function sellTower() {
    if (!gameState.selectedTowerData) return;
    
    const tower = gameState.selectedTowerData;
    const sellValue = TOWER_TYPES[tower.type].cost * 0.7;
    
    gameState.gold += Math.floor(sellValue);
    updateUI();
    
    // 移除塔
    towers = towers.filter(t => t !== tower);
    hideTowerInfo();
    
    playSound('sell');
}

// 切换地图
function selectMap(mapId) {
    gameState.currentMap = mapId;
    map = MAP_CONFIG[mapId];
    paths = map.path;
    
    // 更新UI
    document.getElementById('map1').classList.toggle('active', mapId === 1);
    document.getElementById('map2').classList.toggle('active', mapId === 2);
    
    // 重置游戏状态
    resetGame();
}

// 重置游戏
function resetGame() {
    towers = [];
    enemies = [];
    bullets = [];
    particles = [];
    gameState.gold = 500;
    gameState.lives = 20;
    gameState.wave = 1;
    gameState.waveInProgress = false;
    gameState.waveStarted = false;
    gameState.gameOver = false;
    gameState.victory = false;
    gameState.selectedTower = null;
    hideTowerInfo();
    updateUI();
}

// 切换速度
function toggleSpeed() {
    gameState.speed = gameState.speed === 1 ? 2 : 1;
    document.getElementById('speedButton').textContent = gameState.speed + 'x';
}

// 切换暂停
function togglePause() {
    gameState.paused = !gameState.paused;
    document.getElementById('pauseButton').textContent = gameState.paused ? '▶️' : '⏸️';
}

// 切换静音
function toggleMute() {
    gameState.muted = !gameState.muted;
    document.getElementById('muteButton').textContent = gameState.muted ? '🔊' : '🔇';
}

// 使用EMP大招
function useEMP() {
    if (gameState.waveInProgress || gameState.paused) return;
    
    // 消耗金幣
    if (gameState.gold < 100) {
        showMessage("金幣不足！");
        return;
    }
    
    gameState.gold -= 100;
    
    // 创建EMP效果
    const empEffect = {
        x: gameWidth / 2,
        y: gameHeight / 2,
        radius: 0,
        maxRadius: 300,
        opacity: 1,
        expanding: true
    };
    
    // 使所有敌人定身
    for (let enemy of enemies) {
        enemy.stunned = true;
        enemy.stunTimer = 3000; // 3秒
    }
    
    // 添加粒子效果
    for (let i = 0; i < 100; i++) {
        particles.push({
            x: gameWidth / 2,
            y: gameHeight / 2,
            size: Math.random() * 5 + 2,
            speedX: (Math.random() - 0.5) * 10,
            speedY: (Math.random() - 0.5) * 10,
            color: '#00FFFF',
            life: 30,
            maxLife: 30
        });
    }
    
    playSound('emp');
    updateUI();
}

// 消息提示
function showMessage(text, duration = 2000) {
    const messagePanel = document.getElementById('messagePanel');
    const messageText = document.getElementById('messageText');
    
    messageText.textContent = text;
    messagePanel.style.display = 'block';
    
    gameState.message = text;
    gameState.messageTimer = duration;
}

// 更新UI
function updateUI() {
    document.getElementById('goldAmount').textContent = gameState.gold;
    document.getElementById('livesAmount').textContent = gameState.lives;
    document.getElementById('waveNumber').textContent = gameState.wave;
}

// 处理键盘事件
function handleKeyDown(e) {
    // 选择塔类型
    if (e.key === '1') {
        gameState.selectedTower = 'firewall';
        document.getElementById('towerMenu').querySelector('[data-type="firewall"]').classList.add('selected');
    } else if (e.key === '2') {
        gameState.selectedTower = 'waf';
        document.getElementById('towerMenu').querySelector('[data-type="waf"]').classList.add('selected');
    } else if (e.key === '3') {
        gameState.selectedTower = 'edr';
        document.getElementById('towerMenu').querySelector('[data-type="edr"]').classList.add('selected');
    } else if (e.key === '4') {
        gameState.selectedTower = 'siem';
        document.getElementById('towerMenu').querySelector('[data-type="siem"]').classList.add('selected');
    } else if (e.key === '5') {
        gameState.selectedTower = null;
        document.querySelectorAll('.towerOption').forEach(el => el.classList.remove('selected'));
    } else if (e.key === ' ') {
        // 空格键开始下一波
        if (gameState.waveInProgress) {
            startWave();
        }
    }
}

// 主游戏循环
function gameLoop(timestamp) {
    // 计算时间差
    const deltaTime = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    
    // 更新消息
    if (gameState.messageTimer > 0) {
        gameState.messageTimer -= deltaTime;
        if (gameState.messageTimer <= 0) {
            document.getElementById('messagePanel').style.display = 'none';
            gameState.message = null;
        }
    }
    
    // 清除画布
    ctx.clearRect(0, 0, gameWidth, gameHeight);
    
    // 绘制游戏背景
    drawBackground();
    
    // 绘制路径
    drawPath();
    
    // 绘制塔
    drawTowers();
    
    // 绘制敌人
    drawEnemies();
    
    // 绘制子弹
    drawBullets();
    
    // 绘制粒子效果
    drawParticles();
    
    // 更新游戏逻辑
    updateGame(deltaTime);
    
    // 继续游戏循环
    requestAnimationFrame(gameLoop);
}

// 绘制背景
function drawBackground() {
    // 渐变背景
    const gradient = ctx.createLinearGradient(0, 0, gameWidth, gameHeight);
    gradient.addColorStop(0, "#0d0d1a");
    gradient.addColorStop(1, "#1a1a2e");
    
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, gameWidth, gameHeight);
    
    // 绘制网格
    ctx.strokeStyle = "rgba(50, 50, 100, 0.3)";
    ctx.lineWidth = 1;
    
    for (let x = 0; x < gameWidth; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, gameHeight);
        ctx.stroke();
    }
    
    for (let y = 0; y < gameHeight; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(gameWidth, y);
        ctx.stroke();
    }
}

// 绘制路径
function drawPath() {
    ctx.strokeStyle = "#666";
    ctx.lineWidth = 20;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    
    ctx.beginPath();
    ctx.moveTo(paths[0].x, paths[0].y);
    for (let i = 1; i < paths.length; i++) {
        ctx.lineTo(paths[i].x, paths[i].y);
    }
    ctx.stroke();
    
    // 绘制路径上的阴影
    ctx.strokeStyle = "rgba(0, 0, 0, 0.2)";
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(paths[0].x, paths[0].y);
    for (let i = 1; i < paths.length; i++) {
        ctx.lineTo(paths[i].x, paths[i].y);
    }
    ctx.stroke();
}

// 绘制塔
function drawTowers() {
    for (let tower of towers) {
        const towerType = TOWER_TYPES[tower.type];
        
        // 绘制底座
        ctx.fillStyle = towerType.color;
        ctx.beginPath();
        ctx.arc(tower.x, tower.y, tower.size, 0, Math.PI * 2);
        ctx.fill();
        
        // 绘制底座阴影
        ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
        ctx.beginPath();
        ctx.arc(tower.x + 5, tower.y + 5, tower.size, 0, Math.PI * 2);
        ctx.fill();
        
        // 绘制塔身
        ctx.fillStyle = "#333";
        ctx.fillRect(tower.x - 8, tower.y - 15, 16, 20);
        
        // 绘制炮管
        ctx.save();
        ctx.translate(tower.x, tower.y - 15);
        ctx.rotate(tower.angle || 0);
        ctx.fillStyle = "#555";
        ctx.fillRect(-3, -10, 6, 15);
        ctx.restore();
        
        // 绘制塔的等级标识
        ctx.fillStyle = "white";
        ctx.font = "bold 12px Arial";
        ctx.textAlign = "center";
        ctx.fillText(tower.level, tower.x, tower.y + 5);
    }
}

// 绘制敌人
function drawEnemies() {
    for (let enemy of enemies) {
        // 绘制阴影
        ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.size, 0, Math.PI * 2);
        ctx.fill();
        
        // 绘制敌人
        ctx.fillStyle = enemy.color;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, enemy.size, 0, Math.PI * 2);
        ctx.fill();
        
        // 绘制敌人图标
        ctx.fillStyle = "white";
        ctx.font = "12px Arial";
        ctx.textAlign = "center";
        ctx.fillText(enemy.icon, enemy.x, enemy.y + 4);
        
        // 绘制血条
        const healthBarWidth = enemy.size * 2;
        const healthBarHeight = 4;
        const healthPercent = enemy.health / enemy.maxHealth;
        
        ctx.fillStyle = "#333";
        ctx.fillRect(enemy.x - healthBarWidth/2, enemy.y - enemy.size - 10, healthBarWidth, healthBarHeight);
        ctx.fillStyle = healthPercent > 0.5 ? "#00FF00" : healthPercent > 0.25 ? "#FFFF00" : "#FF0000";
        ctx.fillRect(enemy.x - healthBarWidth/2, enemy.y - enemy.size - 10, healthBarWidth * healthPercent, healthBarHeight);
    }
}

// 绘制子弹
function drawBullets() {
    for (let bullet of bullets) {
        ctx.fillStyle = bullet.color;
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, bullet.size, 0, Math.PI * 2);
        ctx.fill();
        
        // 添加光晕效果
        ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, bullet.size * 2, 0, Math.PI * 2);
        ctx.fill();
    }
}

// 绘制粒子效果
function drawParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        
        // 更新粒子
        particle.x += particle.speedX;
        particle.y += particle.speedY;
        particle.life--;
        
        // 绘制粒子
        const alpha = particle.life / particle.maxLife;
        ctx.fillStyle = particle.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();
        
        // 移除过期粒子
        if (particle.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

// 更新游戏逻辑
function updateGame(deltaTime) {
    if (gameState.paused || gameState.gameOver || gameState.victory) return;
    
    // 更新塔
    updateTowers(deltaTime);
    
    // 更新敌人
    updateEnemies(deltaTime);
    
    // 更新子弹
    updateBullets(deltaTime);
    
    // 更新粒子
    updateParticles(deltaTime);
    
    // 检查波次
    checkWave();
    
    // 检查游戏状态
    checkGameState();
}

// 更新塔
function updateTowers(deltaTime) {
    for (let tower of towers) {
        // 为SIEM塔提供增强效果
        if (tower.type === 'siem') {
            // 增强周围塔的攻击速度
            for (let otherTower of towers) {
                if (otherTower !== tower) {
                    const dx = tower.x - otherTower.x;
                    const dy = tower.y - otherTower.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    if (distance < tower.range) {
                        // 提高攻击速度
                        otherTower.fireRate = Math.max(100, otherTower.fireRate - 50);
                    }
                }
            }
        }
        
        // 寻找目标
        let target = null;
        let minDistance = Infinity;
        
        for (let enemy of enemies) {
            // 检查敌人是否在射程内
            const dx = tower.x - enemy.x;
            const dy = tower.y - enemy.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < tower.range && distance < minDistance) {
                minDistance = distance;
                target = enemy;
            }
        }
        
        // 如果找到了目标，则射击
        if (target && !target.invisible) {
            // 计算角度
            const dx = target.x - tower.x;
            const dy = target.y - tower.y;
            tower.angle = Math.atan2(dy, dx);
            
            // 计算射击间隔
            const now = Date.now();
            if (now - tower.lastShot > tower.fireRate) {
                fireBullet(tower, target);
                tower.lastShot = now;
            }
        }
    }
}

// 射击子弹
function fireBullet(tower, target) {
    const bullet = {
        x: tower.x,
        y: tower.y,
        target: target,
        speed: 5,
        size: 3,
        color: tower.type === 'waf' ? "#00FFFF" : tower.type === 'edr' ? "#FFD700" : "#00BFFF"
    };
    
    bullets.push(bullet);
    
    // 播放射击音效
    playSound('fire');
}

// 更新敌人
function updateEnemies(deltaTime) {
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        
        // 更新敌人位置
        const pathIndex = enemy.pathIndex;
        const nextPoint = paths[pathIndex + 1];
        
        if (nextPoint) {
            // 计算移动方向
            const dx = nextPoint.x - enemy.x;
            const dy = nextPoint.y - enemy.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // 移动
            if (distance > 1) {
                enemy.x += (dx / distance) * enemy.speed;
                enemy.y += (dy / distance) * enemy.speed;
            } else {
                enemy.pathIndex++;
            }
        } else {
            // 到达终点
            gameState.lives--;
            enemies.splice(i, 1);
            
            // 播放音效
            playSound('enemyDeath');
            
            // 检查游戏结束
            if (gameState.lives <= 0) {
                gameState.gameOver = true;
                showMessage("遊戲結束!");
            }
        }
        
        // 更新受击状态
        if (enemy.hitTimer > 0) {
            enemy.hitTimer -= deltaTime;
        }
        
        // 更新定身状态
        if (enemy.stunned) {
            enemy.stunTimer -= deltaTime;
            if (enemy.stunTimer <= 0) {
                enemy.stunned = false;
            }
        }
    }
}

// 更新子弹
function updateBullets(deltaTime) {
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        
        // 检查是否击中目标
        if (bullet.target && !bullet.hit) {
            const dx = bullet.target.x - bullet.x;
            const dy = bullet.target.y - bullet.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance < bullet.target.size) {
                // 击中目标
                bullet.hit = true;
                bullet.target.health -= 10; // 假设伤害值
                
                // 添加击中效果
                if (bullet.target.health <= 0) {
                    // 敌人死亡
                    const reward = bullet.target.reward;
                    gameState.gold += reward;
                    enemies.splice(enemies.indexOf(bullet.target), 1);
                    playSound('enemyDeath');
                } else {
                    // 敌人受伤
                    bullet.target.hitTimer = 100;
                    playSound('enemyHit');
                }
                
                // 移除子弹
                bullets.splice(i, 1);
            } else {
                // 移动子弹
                const dx = bullet.target.x - bullet.x;
                const dy = bullet.target.y - bullet.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                bullet.x += (dx / distance) * bullet.speed;
                bullet.y += (dy / distance) * bullet.speed;
            }
        } else {
            // 移动子弹
            bullet.x += (bullet.target.x - bullet.x) * 0.1;
            bullet.y += (bullet.target.y - bullet.y) * 0.1;
        }
    }
}

// 更新粒子
function updateParticles(deltaTime) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        
        // 更新粒子
        particle.x += particle.speedX;
        particle.y += particle.speedY;
        particle.life--;
        
        // 移除过期粒子
        if (particle.life <= 0) {
            particles.splice(i, 1);
        }
    }
}

// 检查波次
function checkWave() {
    // 检查是否需要开始下一波
    if (!gameState.waveInProgress && enemies.length === 0) {
        if (gameState.waveStarted) {
            // 波次完成
            gameState.wave++;
            gameState.waveStarted = false;
            
            if (gameState.wave > 10) {
                // 游戏胜利
                gameState.victory = true;
                showMessage("恭喜勝利!");
            } else {
                // 重置波次开始
                setTimeout(() => {
                    startWave();
                }, 1000);
            }
        } else {
            // 开始波次
            startWave();
        }
    }
}

// 开始波次
function startWave() {
    gameState.waveInProgress = true;
    gameState.waveStarted = true;
    
    // 根据波次生成敌人
    const enemyCount = 5 + gameState.wave * 2;
    const waveEnemies = [];
    
    for (let i = 0; i < enemyCount; i++) {
        let enemyType = 'crawler';
        if (i % 5 === 4) {
            if (gameState.wave % 2 === 0) {
                enemyType = 'zeroDay';
            } else {
                enemyType = 'ransomware';
            }
        }
        if (i === enemyCount - 1) {
            enemyType = 'boss';
        }
        
        const enemy = createEnemy(enemyType);
        waveEnemies.push(enemy);
    }
    
    // 添加敌人到游戏
    enemies.push(...waveEnemies);
    
    playSound('waveStart');
}

// 创建敌人
function createEnemy(type) {
    const enemyType = ENEMY_TYPES[type];
    return {
        type: type,
        x: map.spawnPoint.x,
        y: map.spawnPoint.y,
        pathIndex: 0,
        health: enemyType.health,
        maxHealth: enemyType.maxHealth,
        speed: enemyType.speed,
        reward: enemyType.reward,
        color: enemyType.color,
        size: enemyType.size,
        icon: enemyType.icon,
        invisible: enemyType.invisible || false,
        hitTimer: 0,
        stunTimer: 0,
        stunned: false
    };
}

// 检查游戏状态
function checkGameState() {
    // 检查是否需要显示波次开始消息
    if (gameState.waveStarted && !gameState.waveInProgress) {
        showMessage("第 " + gameState.wave + " 波開始!");
        gameState.waveInProgress = true;
    }
}

// 播放音效
function playSound(soundName) {
    if (gameState.muted) return;
    
    // 模拟音效播放（实际需要实现真正的音频播放）
    console.log("播放音效: " + soundName);
}

// 启动游戏
window.onload = initGame;

// 验证语法
console.log("游戏脚本加载成功");