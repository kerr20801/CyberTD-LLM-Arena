const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// 設定畫布大小 (1x DPR)
function resizeCanvas() {
    const dpr = 1;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.scale(dpr, dpr);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// 遊戲狀態
const gameState = {
    money: 1000,
    wave: 1,
    maxWaves: 10,
    health: 20,
    gameSpeed: 1,
    isPaused: false,
    isMuted: false,
    currentMap: 1,
    empCooldown: 0,
    empDuration: 3000
};

// 圖塊資料
const tileSize = 64;
const maps = {
    1: {
        data: [
            1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
            1, 0, 0, 0, 1, 0, 0, 0, 0, 1,
            1, 0, 1, 0, 1, 0, 1, 0, 0, 1,
            1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
            1, 0, 1, 0, 1, 0, 1, 0, 0, 1,
            1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
            1, 0, 0, 0, 1, 0, 0, 0, 0, 1,
            1, 1, 1, 1, 1, 1, 1, 1, 1, 1
        ],
        rows: 8,
        cols: 10
    },
    2: {
        data: [
            1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
            1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
            1, 0, 0, 0, 1, 0, 0, 0, 0, 1,
            1, 0, 0, 0, 1, 0, 0, 0, 0, 1,
            1, 0, 1, 0, 1, 0, 1, 0, 0, 1,
            1, 0, 1, 0, 1, 0, 1, 0, 0, 1,
            1, 0, 0, 0, 0, 0, 0, 0, 0, 1,
            1, 1, 1, 1, 1, 1, 1, 1, 1, 1
        ],
        rows: 8,
        cols: 10
    }
};

// 防禦塔資料
const towers = {
    firewall: {
        name: '防火牆塔',
        color: '#4a9eff',
        cost: [200, 350, 500],
        range: 150,
        damage: [5, 8, 12],
        speed: [30, 25, 20],
        slowAmount: [30, 40, 50],
        size: { w: 60, h: 80 }
    },
    waf: {
        name: 'WAF 雷射塔',
        color: '#4ef7ff',
        cost: [300, 500, 700],
        range: 200,
        damage: [15, 25, 40],
        speed: [10, 8, 6],
        size: { w: 50, h: 90 }
    },
    edr: {
        name: 'EDR 飛彈塔',
        color: '#ff7e5f',
        cost: [400, 650, 900],
        range: 300,
        damage: [50, 80, 120],
        speed: [60, 50, 40],
        size: { w: 70, h: 70 }
    },
    siem: {
        name: 'SIEM 雷達塔',
        color: '#a86cff',
        cost: [350, 600, 850],
        range: 180,
        damage: 0,
        speed: 20,
        size: { w: 60, h: 60 },
        buffRange: 200,
        buffSpeed: 1.3
    }
};

// 敵人資料
const enemies = {
    crawler: {
        name: '爬蟲小兵',
        health: [50, 60, 70],
        speed: 40,
        reward: 20,
        width: 32,
        color: '#ff6b6b'
    },
    ransomware: {
        name: '勒索病毒重裝兵',
        health: [150, 180, 200],
        speed: 25,
        reward: 40,
        width: 48,
        color: '#ff4757'
    },
    zeroDay: {
        name: '0-Day 隱形怪',
        health: [80, 100, 120],
        speed: 35,
        reward: 30,
        width: 32,
        color: '#84fab0',
        hidden: true
    },
    apt: {
        name: 'APT 魔王 BOSS',
        health: [1000, 1200, 1400],
        speed: 15,
        reward: 150,
        width: 96,
        color: '#ff2c74'
    }
};

// 波次資料
const waves = [
    // Wave 1-3
    [
        { type: 'crawler', count: 8, interval: 1000 },
        { type: 'ransomware', count: 4, interval: 2000 }
    ],
    // Wave 4-6
    [
        { type: 'crawler', count: 10, interval: 800 },
        { type: 'zeroDay', count: 5, interval: 1500 },
        { type: 'ransomware', count: 6, interval: 2000 }
    ],
    // Wave 7-9
    [
        { type: 'zeroDay', count: 8, interval: 1000 },
        { type: 'ransomware', count: 8, interval: 1500 },
        { type: 'crawler', count: 12, interval: 600 }
    ],
    // Wave 10
    [
        { type: 'crawler', count: 15, interval: 500 },
        { type: 'ransomware', count: 10, interval: 1000 },
        { type: 'zeroDay', count: 10, interval: 800 },
        { type: 'apt', count: 1, interval: 3000 }
    ]
];

// 遊戲物件
let userTowers = [];
let enemiesList = [];
let projectiles = [];
let particles = [];
let gameLoop;

// 初始化遊戲
function initGame() {
    userTowers = [];
    enemiesList = [];
    projectiles = [];
    particles = [];
    gameState.money = 1000;
    gameState.wave = 1;
    gameState.health = 20;
    gameState.empCooldown = 0;
    
    document.getElementById('money-value').textContent = gameState.money;
    document.getElementById('wave-value').textContent = `${gameState.wave}/${gameState.maxWaves}`;
    document.getElementById('health-value').textContent = gameState.health;
    
    updateTowerButtons();
    startWave();
}

// 開始波次
function startWave() {
    if (gameState.wave > gameState.maxWaves) return;
    
    const waveData = waves[Math.min(gameState.wave - 1, waves.length - 1)];
    let timer = 0;
    let index = 0;
    
    const interval = setInterval(() => {
        if (gameState.isPaused) return;
        
        timer += gameState.gameSpeed;
        
        if (timer >= waveData[index].interval) {
            spawnEnemy(waveData[index].type);
            timer = 0;
            
            if (++index >= waveData.length) {
                clearInterval(interval);
                gameState.wave++;
            }
        }
    }, 16); // ~60fps
}

// 生成敵人
function spawnEnemy(type) {
    const enemyData = enemies[type];
    const map = maps[gameState.currentMap];
    
    // 找到生成點 (左上角或右上角)
    let startX, startY;
    if (gameState.currentMap === 1) {
        startX = 0;
        startY = map.rows / 2 * tileSize;
    } else {
        // 雙入口
        const side = Math.random() < 0.5 ? 1 : -1;
        startX = side === 1 ? 0 : map.cols * tileSize;
        startY = Math.random() * (map.rows - 2) * tileSize + tileSize;
    }
    
    enemiesList.push({
        type: type,
        health: enemyData.health[Math.min(gameState.wave - 1, enemyData.health.length - 1)],
        maxHealth: enemyData.health[Math.min(gameState.wave - 1, enemyData.health.length - 1)],
        speed: enemyData.speed,
        reward: enemyData.reward,
        width: enemyData.width,
        color: enemyData.color,
        hidden: enemyData.hidden || false,
        x: startX,
        y: startY,
        targetX: map.cols * tileSize,
        targetY: startY,
        pathIndex: 0,
        slowed: 0,
        flash: 0
    });
}

// 更新遊戲邏輯
function update() {
    if (gameState.isPaused) return;
    
    // 更新防禦塔
    userTowers.forEach(tower => {
        if (tower.type === 'siem') {
            // SIEM 塔 buff 附近塔
            userTowers.forEach(otherTower => {
                const dist = Math.sqrt((otherTower.x - tower.x) ** 2 + (otherTower.y - tower.y) ** 2);
                if (dist <= towers.siem.buffRange && otherTower !== tower) {
                    otherTower.buffed = true;
                }
            });
        } else {
            tower.buffed = false;
        }
        
        // 尋找目標
        let target = null;
        let minDist = tower.range;
        
        enemiesList.forEach(enemy => {
            if (enemy.hidden) return;
            const dist = Math.sqrt((enemy.x - tower.x) ** 2 + (enemy.y - tower.y) ** 2);
            if (dist < minDist) {
                minDist = dist;
                target = enemy;
            }
        });
        
        // 攻擊
        if (target && !tower.attacking) {
            tower.target = target;
            tower.attacking = true;
            tower.attackTimer = 0;
        }
        
        if (tower.attacking) {
            tower.attackTimer += gameState.gameSpeed;
            const attackSpeed = towers[tower.type].speed[tower.level - 1] * (tower.buffed ? towers.siem.buffSpeed : 1);
            
            if (tower.attackTimer >= attackSpeed) {
                tower.attackTimer = 0;
                
                if (tower.type === 'edr') {
                    // 飛彈塔發射飛彈
                    projectiles.push({
                        type: 'missile',
                        x: tower.x,
                        y: tower.y,
                        targetX: target.x,
                        targetY: target.y,
                        speed: 200,
                        damage: towers.edr.damage[tower.level - 1],
                        width: 8
                    });
                } else {
                    // 其他塔發射子彈
                    projectiles.push({
                        type: 'bullet',
                        x: tower.x,
                        y: tower.y,
                        targetX: target.x,
                        targetY: target.y,
                        speed: 300,
                        damage: towers[tower.type].damage[tower.level - 1],
                        width: 4
                    });
                }
            }
        }
    });
    
    // 更新子彈
    projectiles = projectiles.filter(p => {
        p.x += (p.targetX - p.x) * p.speed / 1000 * gameState.gameSpeed;
        p.y += (p.targetY - p.y) * p.speed / 1000 * gameState.gameSpeed;
        
        const dist = Math.sqrt((p.x - p.targetX) ** 2 + (p.y - p.targetY) ** 2);
        if (dist < 5 || p.type === 'missile' && dist < 100) {
            // 爆炸
            if (p.type === 'missile') {
                enemiesList.forEach(enemy => {
                    const dist = Math.sqrt((enemy.x - p.targetX) ** 2 + (enemy.y - p.targetY) ** 2);
                    if (dist < 100) {
                        enemy.health -= p.damage * (1 - dist / 100);
                        enemy.flash = 100;
                    }
                });
                particles.push({
                    x: p.targetX,
                    y: p.targetY,
                    size: 20,
                    color: 'orange',
                    lifetime: 30
                });
            } else {
                // 單體傷害
                const enemy = enemiesList.find(e => e.x === p.targetX && e.y === p.targetY);
                if (enemy) {
                    enemy.health -= p.damage;
                    enemy.flash = 100;
                    particles.push({
                        x: enemy.x,
                        y: enemy.y,
                        size: 5,
                        color: 'white',
                        lifetime: 10
                    });
                }
            }
            return false;
        }
        return true;
    });
    
    // 更新敵人
    enemiesList = enemiesList.filter(enemy => {
        if (enemy.health <= 0) {
            gameState.money += enemy.reward;
            document.getElementById('money-value').textContent = gameState.money;
            particles.push({
                x: enemy.x,
                y: enemy.y,
                size: enemy.width / 2,
                color: 'yellow',
                lifetime: 20
            });
            return false;
        }
        
        if (enemy.slowed > 0) {
            enemy.slowed -= gameState.gameSpeed;
        }
        
        if (enemy.flash > 0) {
            enemy.flash -= gameState.gameSpeed;
        }
        
        // 移動
        const map = maps[gameState.currentMap];
        const path = getPath(map);
        
        if (enemy.pathIndex >= path.length - 1) {
            gameState.health -= 1;
            document.getElementById('health-value').textContent = gameState.health;
            if (gameState.health <= 0) {
                alert('遊戲失敗！');
                initGame();
            }
            return false;
        }
        
        const speed = enemy.slowed ? enemy.speed * (1 - enemy.slowed / 100) : enemy.speed;
        const targetX = path[enemy.pathIndex][0] * tileSize + tileSize / 2;
        const targetY = path[enemy.pathIndex][1] * tileSize + tileSize / 2;
        
        const dx = targetX - enemy.x;
        const dy = targetY - enemy.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        if (dist < speed * gameState.gameSpeed) {
            enemy.x = targetX;
            enemy.y = targetY;
            enemy.pathIndex++;
        } else {
            enemy.x += dx / dist * speed * gameState.gameSpeed;
            enemy.y += dy / dist * speed * gameState.gameSpeed;
        }
        
        return true;
    });
    
    // 更新粒子
    particles = particles.filter(p => {
        p.lifetime -= gameState.gameSpeed;
        if (p.lifetime <= 0) return false;
        p.size -= 0.5;
        return true;
    });
    
    // EMP 冷卻
    if (gameState.empCooldown > 0) {
        gameState.empCooldown -= gameState.gameSpeed;
        const btn = document.getElementById('btn-emp');
        btn.textContent = `EMP (${Math.ceil(gameState.empCooldown / 1000)})`;
        if (gameState.empCooldown <= 0) {
            btn.textContent = 'EMP 炸彈';
            btn.classList.remove('on-cooldown');
        }
    }
}

// 繪製遊戲
function draw() {
    // 清畫布
    ctx.fillStyle = '#2a2a4e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 繪製地圖
    const map = maps[gameState.currentMap];
    ctx.fillStyle = '#3a3a5e';
    for (let y = 0; y < map.rows; y++) {
        for (let x = 0; x < map.cols; x++) {
            if (map.data[y * map.cols + x] === 1) {
                ctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
            }
        }
    }
    
    // 繪製路徑
    ctx.strokeStyle = '#5a5a7e';
    ctx.lineWidth = 2;
    const path = getPath(map);
    for (let i = 0; i < path.length - 1; i++) {
        const x1 = path[i][0] * tileSize + tileSize / 2;
        const y1 = path[i][1] * tileSize + tileSize / 2;
        const x2 = path[i + 1][0] * tileSize + tileSize / 2;
        const y2 = path[i + 1][1] * tileSize + tileSize / 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
    
    // 繪製防禦塔
    userTowers.forEach(tower => {
        const towerData = towers[tower.type];
        const color = towerData.color;
        
        // 底座
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(tower.x - towerData.size.w / 2, tower.y - towerData.size.h / 2, towerData.size.w, towerData.size.h, 10);
        ctx.fill();
        
        // 陰影
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.roundRect(tower.x - towerData.size.w / 2 + 5, tower.y - towerData.size.h / 2 + 5, towerData.size.w, towerData.size.h, 10);
        ctx.fill();
        
        // 砲管 (朝目標旋轉)
        if (tower.target) {
            const dx = tower.target.x - tower.x;
            const dy = tower.target.y - tower.y;
            const angle = Math.atan2(dy, dx);
            
            ctx.save();
            ctx.translate(tower.x, tower.y);
            ctx.rotate(angle);
            
            if (tower.type === 'waf') {
                // 雷射塔 - 長方形砲管
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.roundRect(-20, -40, 40, 80, [20, 20, 0, 0]);
                ctx.fill();
                
                // 雷射光
                if (tower.attacking) {
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.moveTo(0, -40);
                    ctx.lineTo(0, -200);
                    ctx.stroke();
                }
            } else if (tower.type === 'edr') {
                // 飛彈塔 - 三角形砲管
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(-25, -30);
                ctx.lineTo(25, -30);
                ctx.lineTo(0, -60);
                ctx.closePath();
                ctx.fill();
            } else if (tower.type === 'siem') {
                // SIEM 塔 - 雷達天線
                ctx.strokeStyle = color;
                ctx.lineWidth = 3;
                for (let i = 0; i < 8; i++) {
                    const angle = i * Math.PI / 4;
                    ctx.beginPath();
                    ctx.moveTo(0, -15);
                    ctx.lineTo(Math.cos(angle) * 40, Math.sin(angle) * 40 - 15);
                    ctx.stroke();
                }
            } else {
                // 防火牆塔 - 圓形砲管
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(0, -30, 20, 0, Math.PI * 2);
                ctx.fill();
            }
            
            ctx.restore();
        }
        
        // 等級標記
        ctx.fillStyle = 'white';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(`Lv.${tower.level}`, tower.x, tower.y + towerData.size.h / 2 + 15);
    });
    
    // 繪製敵人
    enemiesList.forEach(enemy => {
        if (enemy.hidden && !enemy.flash) return;
        
        const color = enemy.color;
        
        // 主體
        ctx.fillStyle = enemy.hidden ? 'rgba(132, 250, 176, 0.5)' : color;
        ctx.beginPath();
        ctx.roundRect(enemy.x - enemy.width / 2, enemy.y - 24, enemy.width, 48, [enemy.width / 4, enemy.width / 4, 24, 24]);
        ctx.fill();
        
        // 陰影
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.roundRect(enemy.x - enemy.width / 2 + 5, enemy.y - 24 + 5, enemy.width, 48, [enemy.width / 4, enemy.width / 4, 24, 24]);
        ctx.fill();
        
        // 受擊閃白
        if (enemy.flash) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.beginPath();
            ctx.roundRect(enemy.x - enemy.width / 2, enemy.y - 24, enemy.width, 48, [enemy.width / 4, enemy.width / 4, 24, 24]);
            ctx.fill();
        }
        
        // 血條
        ctx.fillStyle = 'red';
        ctx.beginPath();
        ctx.rect(enemy.x - enemy.width / 2, enemy.y - 30, enemy.width, 4);
        ctx.fill();
        
        ctx.fillStyle = 'lime';
        ctx.beginPath();
        ctx.rect(enemy.x - enemy.width / 2, enemy.y - 30, enemy.width * (enemy.health / enemy.maxHealth), 4);
        ctx.fill();
        
        // 名稱
        ctx.fillStyle = 'white';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(enemyData[enemy.type].name, enemy.x, enemy.y - 35);
    });
    
    // 繪製子彈
    projectiles.forEach(p => {
        ctx.fillStyle = p.type === 'missile' ? 'orange' : 'cyan';
        ctx.beginPath();
        if (p.type === 'missile') {
            // 飛彈 - 三角形
            const x1 = p.x, y1 = p.y - 10;
            const x2 = p.x - 8, y2 = p.y + 10;
            const x3 = p.x + 8, y3 = p.y + 10;
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.lineTo(x3, y3);
            ctx.closePath();
        } else {
            // 子彈 - 圓形
            ctx.arc(p.x, p.y, p.width / 2, 0, Math.PI * 2);
        }
        ctx.fill();
    });
    
    // 繪製粒子
    particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
}

// 獲取路徑
function getPath(map) {
    if (gameState.currentMap === 1) {
        // S型通道
        const path = [];
        for (let y = 1; y < map.rows - 1; y++) {
            path.push([0, y]);
        }
        for (let x = 1; x < map.cols - 1; x++) {
            path.push([x, 1]);
        }
        for (let y = 1; y < map.rows - 1; y++) {
            path.push([map.cols - 1, y]);
        }
        return path;
    } else {
        // 雙入口
        const path1 = [];
        for (let y = 1; y < map.rows - 1; y++) {
            path1.push([0, y]);
        }
        for (let x = 1; x < map.cols - 1; x++) {
            path1.push([x, map.rows - 2]);
        }
        
        const path2 = [];
        for (let y = 1; y < map.rows - 1; y++) {
            path2.push([map.cols - 1, y]);
        }
        for (let x = map.cols - 2; x >= 1; x--) {
            path2.push([x, map.rows - 2]);
        }
        
        return Math.random() < 0.5 ? path1 : path2;
    }
}

// 檢查是否可放置塔
function canPlaceTower(x, y, type) {
    const map = maps[gameState.currentMap];
    const towerData = towers[type];
    
    // 检查是否在地圖上
    if (x < 0 || y < 0 || x >= map.cols * tileSize || y >= map.rows * tileSize) {
        return false;
    }
    
    // 检查是否在可放置位置
    const gridX = Math.floor(x / tileSize);
    const gridY = Math.floor(y / tileSize);
    
    if (gridX < 0 || gridY < 0 || gridX >= map.cols || gridY >= map.rows) {
        return false;
    }
    
    if (map.data[gridY * map.cols + gridX] !== 1) {
        return false;
    }
    
    // 检查是否與其他塔重疊
    for (const tower of userTowers) {
        const dist = Math.sqrt((x - tower.x) ** 2 + (y - tower.y) ** 2);
        if (dist < (towerData.size.w + towers[tower.type].size.w) / 2) {
            return false;
        }
    }
    
    return true;
}

// 放置塔
function placeTower(x, y, type) {
    const towerData = towers[type];
    if (gameState.money < towerData.cost[0]) {
        return false;
    }
    
    gameState.money -= towerData.cost[0];
    document.getElementById('money-value').textContent = gameState.money;
    
    userTowers.push({
        type: type,
        level: 1,
        x: x,
        y: y,
        range: towerData.range,
        attacking: false
    });
    
    return true;
}

// 升級塔
function upgradeTower(tower, newLevel) {
    const towerData = towers[tower.type];
    if (gameState.money < towerData.cost[newLevel - 1]) {
        return false;
    }
    
    gameState.money -= towerData.cost[newLevel - 1];
    document.getElementById('money-value').textContent = gameState.money;
    tower.level = newLevel;
    return true;
}

// 出售塔
function sellTower(tower) {
    const towerData = towers[tower.type];
    gameState.money += towerData.cost[tower.level - 1] / 2;
    document.getElementById('money-value').textContent = gameState.money;
    
    return towerData.cost[tower.level - 1] / 2;
}

// 使用 EMP
function useEMP() {
    if (gameState.empCooldown > 0) return;
    
    gameState.empCooldown = gameState.empDuration;
    document.getElementById('btn-emp').classList.add('on-cooldown');
    document.getElementById('btn-emp').textContent = `EMP (${gameState.empDuration / 1000})`;
    
    enemiesList.forEach(enemy => {
        enemy.slowed = 100; // 100% slow
        particles.push({
            x: enemy.x,
            y: enemy.y,
            size: 30,
            color: 'blue',
            lifetime: 30
        });
    });
}

// 更新塔按鈕狀態
function updateTowerButtons() {
    const buttons = document.querySelectorAll('.tower-btn');
    buttons.forEach(btn => {
        const type = btn.dataset.type;
        const towerData = towers[type];
        if (gameState.money >= towerData.cost[0]) {
            btn.classList.remove('disabled');
        } else {
            btn.classList.add('disabled');
        }
    });
}

// 事件監聽
canvas.addEventListener('click', (e) => {
    if (gameState.isPaused) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // 檢查是否點擊塔
    let clickedTower = null;
    for (let i = userTowers.length - 1; i >= 0; i--) {
        const tower = userTowers[i];
        const towerData = towers[tower.type];
        const dist = Math.sqrt((x - tower.x) ** 2 + (y - tower.y) ** 2);
        if (dist <= towerData.size.w / 2) {
            clickedTower = tower;
            break;
        }
    }
    
    if (clickedTower) {
        // 升級或出售塔
        const currentCost = towers[clickedTower.type].cost[clickedTower.level - 1];
        const nextCost = clickedTower.level < 3 ? towers[clickedTower.type].cost[clickedTower.level] : null;
        
        const action = confirm(`升級到 Lv.${clickedTower.level + 1} (${nextCost}金幣) 或出售？
        輸入 'sell' 出售，其他鍵升級`);
        
        if (action === 'sell') {
            gameState.money += sellTower(clickedTower);
            document.getElementById('money-value').textContent = gameState.money;
            userTowers = userTowers.filter(t => t !== clickedTower);
        } else if (action && nextCost && gameState.money >= nextCost) {
            upgradeTower(clickedTower, clickedTower.level + 1);
        }
    } else {
        //嘗試放置新塔
        const selectedType = document.querySelector('.tower-btn.selected')?.dataset.type;
        if (selectedType && canPlaceTower(x, y, selectedType)) {
            placeTower(x, y, selectedType);
        }
    }
});

// UI 按鈕事件
document.getElementById('btn-firewall').addEventListener('click', () => {
    document.querySelector('.tower-btn.selected')?.classList.remove('selected');
    document.getElementById('btn-firewall').classList.add('selected');
});

document.getElementById('btn-waf').addEventListener('click', () => {
    document.querySelector('.tower-btn.selected')?.classList.remove('selected');
    document.getElementById('btn-waf').classList.add('selected');
});

document.getElementById('btn-edr').addEventListener('click', () => {
    document.querySelector('.tower-btn.selected')?.classList.remove('selected');
    document.getElementById('btn-edr').classList.add('selected');
});

document.getElementById('btn-siem').addEventListener('click', () => {
    document.querySelector('.tower-btn.selected')?.classList.remove('selected');
    document.getElementById('btn-siem').classList.add('selected');
});

document.getElementById('btn-emp').addEventListener('click', useEMP);

document.getElementById('btn-pause').addEventListener('click', () => {
    gameState.isPaused = !gameState.isPaused;
    document.getElementById('btn-pause').textContent = gameState.isPaused ? '繼續' : '暫停';
});

document.getElementById('btn-speed-1x').addEventListener('click', () => {
    gameState.gameSpeed = 1;
    document.querySelector('.game-controls button.active')?.classList.remove('active');
    document.getElementById('btn-speed-1x').classList.add('active');
});

document.getElementById('btn-speed-2x').addEventListener('click', () => {
    gameState.gameSpeed = 2;
    document.querySelector('.game-controls button.active')?.classList.remove('active');
    document.getElementById('btn-speed-2x').classList.add('active');
});

document.getElementById('btn-mute').addEventListener('click', () => {
    gameState.isMuted = !gameState.isMuted;
    document.getElementById('btn-mute').textContent = gameState.isMuted ? '音效' : '靜音';
});

document.getElementById('map-1').addEventListener('click', () => {
    gameState.currentMap = 1;
    document.querySelector('#map-select button.active')?.classList.remove('active');
    document.getElementById('map-1').classList.add('active');
});

document.getElementById('map-2').addEventListener('click', () => {
    gameState.currentMap = 2;
    document.querySelector('#map-select button.active')?.classList.remove('active');
    document.getElementById('map-2').classList.add('active');
});

// 主遊戲循環
const mainLoop = () => {
    update();
    draw();
    requestAnimationFrame(mainLoop);
}

// 開始遊戲
initGame();
mainLoop();

// 驗證語法
console.log('Game initialized successfully');