// ============== 坦克大战 ==============
// 50+人大混战，复活机制，道具系统

const MAP_WIDTH = 3200;
const MAP_HEIGHT = 2000;
const TANK_SIZE = 24;
const BULLET_SPEED = 10;
const BULLET_SIZE = 5;
const TANK_SPEED = 3.5;
const RESPAWN_TIME = 2000; // 2秒复活
const GAME_DURATION = 300; // 5分钟
const MAX_HP = 5; // 生命值增加到 5

// 道具类型
const POWERUP_TYPES = [
  { type: 'shield', emoji: '🛡️', duration: 8000, color: '#00BFFF' },
  { type: 'speed', emoji: '⚡', duration: 6000, color: '#FFD700' },
  { type: 'rapid', emoji: '🔥', duration: 5000, color: '#FF4500' },
  { type: 'triple', emoji: '🔱', duration: 4000, color: '#9400D3' },
  { type: 'heal', emoji: '❤️', duration: 0, color: '#FF1493' },
];

// 障碍物模板
const OBSTACLE_TYPES = [
  { type: 'wall', width: 80, height: 20, color: '#8B7355', hp: 3 },
  { type: 'wall_v', width: 20, height: 80, color: '#8B7355', hp: 3 },
  { type: 'rock', width: 40, height: 40, color: '#696969', hp: -1 }, // 不可摧毁
  { type: 'bush', width: 50, height: 50, color: '#2E8B57', hp: 1 },
  { type: 'crate', width: 30, height: 30, color: '#CD853F', hp: 2 },
];

let tankState = {
  status: 'waiting', // waiting, playing, ended
  players: new Map(),
  bullets: [],
  obstacles: [],
  powerups: [],
  duration: GAME_DURATION,
  timeLeft: GAME_DURATION,
  startTime: null,
  nextPowerupTime: 0,
  bulletIdCounter: 0,
  simulatedPlayers: 0,
};

let tankGameLoop = null;
let tankBroadcastCounter = 0;

// 玩家颜色池
const TANK_COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#F7DC6F', '#BB8FCE', '#85C1E9', '#F8B500',
  '#00CED1', '#FF69B4', '#32CD32', '#FF4500', '#1E90FF',
  '#FFD700', '#FF1493', '#00FA9A', '#BA55D3', '#FF7F50',
  '#7B68EE', '#3CB371', '#DB7093', '#20B2AA', '#FFA07A',
];

function getPlayerColor(index) {
  return TANK_COLORS[index % TANK_COLORS.length];
}

// 生成障碍物
function generateObstacles() {
  const obstacles = [];
  const count = 100 + Math.floor(Math.random() * 30);
  
  for (let i = 0; i < count; i++) {
    const template = OBSTACLE_TYPES[Math.floor(Math.random() * OBSTACLE_TYPES.length)];
    let x, y;
    let attempts = 0;
    
    do {
      x = 100 + Math.random() * (MAP_WIDTH - 200);
      y = 100 + Math.random() * (MAP_HEIGHT - 200);
      attempts++;
    } while (attempts < 20 && obstacles.some(o => 
      Math.abs(o.x - x) < 80 && Math.abs(o.y - y) < 80
    ));
    
    obstacles.push({
      id: i,
      type: template.type,
      x, y,
      width: template.width,
      height: template.height,
      color: template.color,
      hp: template.hp,
      maxHp: template.hp,
    });
  }
  
  return obstacles;
}

// 生成道具
function spawnPowerup() {
  const template = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
  let x, y;
  let attempts = 0;
  
  do {
    x = 100 + Math.random() * (MAP_WIDTH - 200);
    y = 100 + Math.random() * (MAP_HEIGHT - 200);
    attempts++;
  } while (attempts < 10 && tankState.obstacles.some(o =>
    x > o.x - o.width/2 - 20 && x < o.x + o.width/2 + 20 &&
    y > o.y - o.height/2 - 20 && y < o.y + o.height/2 + 20
  ));
  
  const powerup = {
    id: Date.now() + Math.random(),
    ...template,
    x, y,
  };
  
  tankState.powerups.push(powerup);
  return powerup;
}

// 获取随机出生点
function getSpawnPoint() {
  const margin = 80;
  let x, y;
  let attempts = 0;
  
  do {
    x = margin + Math.random() * (MAP_WIDTH - margin * 2);
    y = margin + Math.random() * (MAP_HEIGHT - margin * 2);
    attempts++;
  } while (attempts < 30 && (
    tankState.obstacles.some(o =>
      x > o.x - o.width/2 - TANK_SIZE && x < o.x + o.width/2 + TANK_SIZE &&
      y > o.y - o.height/2 - TANK_SIZE && y < o.y + o.height/2 + TANK_SIZE
    ) ||
    Array.from(tankState.players.values()).some(p =>
      p.alive && Math.hypot(p.x - x, p.y - y) < TANK_SIZE * 3
    )
  ));
  
  return { x, y };
}

// 碰撞检测：点与矩形
function pointInRect(px, py, rx, ry, rw, rh) {
  return px > rx - rw/2 && px < rx + rw/2 && py > ry - rh/2 && py < ry + rh/2;
}

// 碰撞检测：圆与矩形
function circleRectCollision(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = Math.max(rx - rw/2, Math.min(cx, rx + rw/2));
  const closestY = Math.max(ry - rh/2, Math.min(cy, ry + rh/2));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return (dx * dx + dy * dy) < (cr * cr);
}

// 坦克与障碍物碰撞
function tankObstacleCollision(x, y) {
  for (const ob of tankState.obstacles) {
    if (ob.hp === 0) continue;
    if (circleRectCollision(x, y, TANK_SIZE, ob.x, ob.y, ob.width, ob.height)) {
      return true;
    }
  }
  // 地图边界
  if (x < TANK_SIZE || x > MAP_WIDTH - TANK_SIZE || y < TANK_SIZE || y > MAP_HEIGHT - TANK_SIZE) {
    return true;
  }
  return false;
}

// 模拟AI玩家行为
function simulateAI(player) {
  if (!player.alive || !player.isAI) return;
  
  const now = Date.now();
  
  // AI决策间隔（模拟真人反应速度）
  if (now - (player.aiLastDecision || 0) > 400 + Math.random() * 800) {
    player.aiLastDecision = now;
    
    // 随机改变方向
    if (Math.random() < 0.4) {
      const angles = [0, Math.PI/2, Math.PI, -Math.PI/2];
      player.angle = angles[Math.floor(Math.random() * angles.length)] + (Math.random() - 0.5) * 0.5;
    }
    
    // 随机射击
    if (Math.random() < 0.3) {
      player.wantsToShoot = true;
    }
    
    // 寻找附近敌人
    let closestDist = 350;
    let closestEnemy = null;
    tankState.players.forEach((other, otherId) => {
      if (other === player || !other.alive) return;
      const dist = Math.hypot(other.x - player.x, other.y - player.y);
      if (dist < closestDist) {
        closestDist = dist;
        closestEnemy = other;
      }
    });
    
    if (closestEnemy) {
      // 模拟真人瞄准（小偏差）
      const aimError = (Math.random() - 0.5) * 0.2;
      player.angle = Math.atan2(closestEnemy.y - player.y, closestEnemy.x - player.x) + aimError;
      player.wantsToShoot = true;
    }
  }
  
  // 移动
  const speed = player.effects?.speed ? TANK_SPEED * 1.5 : TANK_SPEED;
  const newX = player.x + Math.cos(player.angle) * speed * 0.5;
  const newY = player.y + Math.sin(player.angle) * speed * 0.5;
  
  if (!tankObstacleCollision(newX, newY)) {
    player.x = newX;
    player.y = newY;
  } else {
    player.angle += Math.PI / 2 + Math.random();
  }
  
  // 射击（模拟真人射速）
  if (player.wantsToShoot && now - (player.lastShot || 0) > (player.effects?.rapid ? 200 : 500)) {
    player.lastShot = now;
    player.wantsToShoot = false;
    fireBullet(player, 'ai_' + player.aiId);
  }
}

// 发射子弹
function fireBullet(player, playerId) {
  const bulletId = tankState.bulletIdCounter++;
  
  const createBullet = (angle) => ({
    id: bulletId + '_' + angle,
    ownerId: playerId,
    ownerColor: player.color,
    x: player.x + Math.cos(angle) * (TANK_SIZE + 5),
    y: player.y + Math.sin(angle) * (TANK_SIZE + 5),
    dx: Math.cos(angle) * BULLET_SPEED,
    dy: Math.sin(angle) * BULLET_SPEED,
    damage: 1,
    life: 35, // 射程约350像素
  });
  
  if (player.effects?.triple) {
    // 三连发
    tankState.bullets.push(createBullet(player.angle));
    tankState.bullets.push(createBullet(player.angle - 0.15));
    tankState.bullets.push(createBullet(player.angle + 0.15));
  } else {
    tankState.bullets.push(createBullet(player.angle));
  }
}

// 游戏主循环
function tankGameTick(io) {
  if (tankState.status !== 'playing') return;
  
  const now = Date.now();
  
  // 更新时间
  tankState.timeLeft = Math.max(0, tankState.duration - (now - tankState.startTime) / 1000);
  
  if (tankState.timeLeft <= 0) {
    endTankGame(io);
    return;
  }
  
  // AI玩家行为
  tankState.players.forEach((player) => {
    if (player.isAI) simulateAI(player);
  });
  
  // 更新子弹
  for (let i = tankState.bullets.length - 1; i >= 0; i--) {
    const bullet = tankState.bullets[i];
    bullet.x += bullet.dx;
    bullet.y += bullet.dy;
    bullet.life--;
    
    // 超出地图或生命结束
    if (bullet.life <= 0 || bullet.x < 0 || bullet.x > MAP_WIDTH || bullet.y < 0 || bullet.y > MAP_HEIGHT) {
      tankState.bullets.splice(i, 1);
      continue;
    }
    
    // 子弹vs障碍物
    let bulletRemoved = false;
    for (const ob of tankState.obstacles) {
      if (ob.hp === 0) continue;
      if (pointInRect(bullet.x, bullet.y, ob.x, ob.y, ob.width, ob.height)) {
        if (ob.hp > 0) {
          ob.hp--;
        }
        tankState.bullets.splice(i, 1);
        bulletRemoved = true;
        break;
      }
    }
    if (bulletRemoved) continue;
    
    // 子弹vs玩家
    tankState.players.forEach((player, playerId) => {
      if (!player.alive || playerId === bullet.ownerId) return;
      if (player.effects?.shield) return; // 护盾免疫
      if (player.invincibleUntil && now < player.invincibleUntil) return; // 无敌免疫
      
      const dist = Math.hypot(player.x - bullet.x, player.y - bullet.y);
      if (dist < TANK_SIZE) {
        // 命中！
        player.hp -= bullet.damage;
        
        if (player.hp <= 0) {
          // 击杀
          player.alive = false;
          player.deaths++;
          player.respawnTime = now + RESPAWN_TIME;
          
          // 击杀者加分
          const killer = tankState.players.get(bullet.ownerId);
          if (killer) {
            killer.kills++;
            killer.score += 100;
          }
          
          // 广播击杀事件
          io.emit('tankKill', {
            killerId: bullet.ownerId,
            killerName: killer?.nickname || 'AI',
            victimId: playerId,
            victimName: player.nickname,
          });
        }
        
        // 移除子弹
        const idx = tankState.bullets.indexOf(bullet);
        if (idx >= 0) tankState.bullets.splice(idx, 1);
      }
    });
  }
  
  // 复活检查
  tankState.players.forEach((player, playerId) => {
    if (!player.alive && player.respawnTime && now >= player.respawnTime) {
      const spawn = getSpawnPoint();
      player.x = spawn.x;
      player.y = spawn.y;
      player.hp = MAX_HP;
      player.alive = true;
      player.respawnTime = null;
      player.effects = {};
      player.invincibleUntil = now + 3000; // 3秒无敌
      
      io.emit('tankRespawn', {
        playerId,
        x: spawn.x,
        y: spawn.y,
      });
    }
  });
  
  // 道具碰撞检测
  for (let i = tankState.powerups.length - 1; i >= 0; i--) {
    const pu = tankState.powerups[i];
    tankState.players.forEach((player, playerId) => {
      if (!player.alive) return;
      const dist = Math.hypot(player.x - pu.x, player.y - pu.y);
      if (dist < TANK_SIZE + 15) {
        // 拾取道具
        if (pu.type === 'heal') {
          player.hp = Math.min(MAX_HP, player.hp + 2);
        } else {
          player.effects[pu.type] = now + pu.duration;
        }
        
        io.emit('tankPowerup', {
          playerId,
          playerName: player.nickname,
          type: pu.type,
          emoji: pu.emoji,
        });
        
        tankState.powerups.splice(i, 1);
      }
    });
  }
  
  // 清理过期效果
  tankState.players.forEach((player) => {
    if (!player.effects) return;
    Object.keys(player.effects).forEach(key => {
      if (player.effects[key] < now) {
        delete player.effects[key];
      }
    });
    // 无敌时间
    if (player.invincibleUntil && now >= player.invincibleUntil) {
      player.invincibleUntil = null;
    }
  });
  
  // 生成道具（每10秒）
  if (now > tankState.nextPowerupTime && tankState.powerups.length < 8) {
    spawnPowerup();
    tankState.nextPowerupTime = now + 8000 + Math.random() * 4000;
  }
  
  // 广播状态（30fps）
  tankBroadcastCounter++;
  if (tankBroadcastCounter % 2 === 0) {
    const playersArr = [];
    tankState.players.forEach((p, id) => {
      playersArr.push({
        id,
        nickname: p.nickname,
        color: p.color,
        x: Math.round(p.x),
        y: Math.round(p.y),
        angle: Math.round(p.angle * 100) / 100,
        hp: p.hp,
        alive: p.alive,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
        effects: p.effects ? Object.keys(p.effects) : [],
        hasShield: !!p.effects?.shield,
        invincible: !!p.invincibleUntil,
        isAI: !!p.isAI,
        maxHp: MAX_HP,
        playerNumber: p.playerNumber || 0,
      });
    });
    
    io.emit('tankUpdate', {
      players: playersArr,
      bullets: tankState.bullets.map(b => ({
        id: b.id,
        x: Math.round(b.x),
        y: Math.round(b.y),
        color: b.ownerColor,
      })),
      powerups: tankState.powerups.map(p => ({
        id: p.id,
        type: p.type,
        emoji: p.emoji,
        x: p.x,
        y: p.y,
        color: p.color,
      })),
      obstacles: tankState.obstacles.filter(o => o.hp !== 0).map(o => ({
        id: o.id,
        type: o.type,
        x: o.x,
        y: o.y,
        width: o.width,
        height: o.height,
        color: o.color,
        hp: o.hp,
      })),
      timeLeft: Math.round(tankState.timeLeft),
    });
  }
}

function endTankGame(io) {
  tankState.status = 'ended';
  
  if (tankGameLoop) {
    clearInterval(tankGameLoop);
    tankGameLoop = null;
  }
  
  // 排行榜
  const rankings = [];
  tankState.players.forEach((p, id) => {
    rankings.push({
      id,
      nickname: p.nickname,
      color: p.color,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
    });
  });
  rankings.sort((a, b) => b.score - a.score);
  
  io.emit('tankGameEnded', { rankings });
}

function resetTankGame() {
  tankState.status = 'waiting';
  tankState.players.clear();
  tankState.bullets = [];
  tankState.obstacles = [];
  tankState.powerups = [];
  tankState.timeLeft = tankState.duration;
  tankState.startTime = null;
  tankState.bulletIdCounter = 0;
  tankBroadcastCounter = 0;
  
  if (tankGameLoop) {
    clearInterval(tankGameLoop);
    tankGameLoop = null;
  }
}

// 添加模拟AI玩家
function addAIPlayers(count) {
  const aiNames = [
    '铁壁坦克', '闪电战车', '暗影猎手', '钢铁雄心', '火焰战神',
    '冰霜巨炮', '雷霆之怒', '幻影杀手', '烈焰先锋', '寒冰射手',
    '狂暴战士', '毒蛇猎人', '风暴骑士', '黎明守卫', '暮光刺客',
    '星辰战士', '深渊领主', '圣光骑士', '血月猎手', '霜冻之王',
    '雷电战神', '破晓先锋', '暗夜幽灵', '烈火狂人', '极光战士',
    '龙骑将军', '天启勇士', '地狱火炮', '银翼天使', '赤焰魔王',
    '碧海蛟龙', '紫电战鹰', '金刚战神', '翡翠卫士', '钻石王者',
    '白银猎手', '青铜勇者', '黄金圣斗', '铂金刺客', '传奇战车',
    '远古巨炮', '机甲战士', '量子坦克', '星际战车', '时空猎人',
    '超级坦克', '终极战神', '无敌霸主', '至尊王者', '绝世高手',
  ];
  
  for (let i = 0; i < count; i++) {
    const aiId = `ai_${i}_${Date.now()}`;
    const spawn = getSpawnPoint();
    const colorIndex = tankState.players.size;
    
    tankState.players.set(aiId, {
      nickname: aiNames[i % aiNames.length],
      color: getPlayerColor(colorIndex),
      x: spawn.x,
      y: spawn.y,
      angle: Math.random() * Math.PI * 2,
      hp: MAX_HP,
      alive: true,
      kills: 0,
      deaths: 0,
      score: 0,
      effects: {},
      invincibleUntil: null,
      respawnTime: null,
      lastShot: 0,
      isAI: true,
      aiId: i,
      aiLastDecision: 0,
      wantsToShoot: false,
    });
  }
}

function initTankBattleSocket(io) {
  io.on('connection', (socket) => {
    // 获取状态
    socket.on('tankGetState', () => {
      const playersArr = [];
      tankState.players.forEach((p, id) => {
        if (!p.isAI) {
          playersArr.push({ id, nickname: p.nickname, color: p.color });
        }
      });
      
      socket.emit('tankState', {
        status: tankState.status,
        players: playersArr,
        totalPlayers: tankState.players.size,
        mapWidth: MAP_WIDTH,
        mapHeight: MAP_HEIGHT,
      });
      
      if (tankState.status === 'playing') {
        socket.emit('tankObstacles', {
          obstacles: tankState.obstacles.filter(o => o.hp !== 0).map(o => ({
            id: o.id, type: o.type, x: o.x, y: o.y,
            width: o.width, height: o.height, color: o.color,
          })),
        });
      }
    });
    
    // 玩家加入（支持中途加入）
    socket.on('tankJoin', (data) => {
      const { nickname, color } = data;
      
      if (tankState.status === 'ended') {
        socket.emit('tankJoinError', '游戏已结束，请等待重置');
        return;
      }
      
      const isMidGame = tankState.status === 'playing';
      const spawn = getSpawnPoint();
      const playerIndex = tankState.players.size;
      
      const player = {
        nickname,
        color: color || getPlayerColor(playerIndex),
        x: spawn.x,
        y: spawn.y,
        angle: Math.random() * Math.PI * 2,
        hp: MAX_HP,
        alive: true,
        kills: 0,
        deaths: 0,
        score: 0,
        effects: {},
        invincibleUntil: isMidGame ? Date.now() + 3000 : null, // 中途加入给3秒无敌
        respawnTime: null,
        lastShot: 0,
        isAI: false,
        playerNumber: playerIndex + 1,
      };
      
      tankState.players.set(socket.id, player);
      socket.tankPlayer = true;
      
      const playerNumber = playerIndex + 1;
      
      socket.emit('tankJoinSuccess', {
        playerId: socket.id,
        playerNumber,
        x: spawn.x,
        y: spawn.y,
        mapWidth: MAP_WIDTH,
        mapHeight: MAP_HEIGHT,
        gameStatus: tankState.status, // 告知游戏状态
        timeLeft: tankState.timeLeft,
      });
      
      // 中途加入需要发送当前障碍物
      if (isMidGame) {
        socket.emit('tankObstacles', {
          obstacles: tankState.obstacles.filter(o => o.hp !== 0).map(o => ({
            id: o.id, type: o.type, x: o.x, y: o.y,
            width: o.width, height: o.height, color: o.color,
          })),
        });
        console.log(`[TankBattle] 玩家 ${nickname} 中途加入，位置: (${Math.round(spawn.x)}, ${Math.round(spawn.y)})`);
      }
      
      // 广播
      const allPlayers = [];
      tankState.players.forEach((p, id) => {
        if (!p.isAI) allPlayers.push({ id, nickname: p.nickname, color: p.color });
      });
      
      io.emit('tankPlayerJoined', {
        id: socket.id,
        nickname,
        color: player.color,
        totalPlayers: tankState.players.size,
        allPlayers,
      });
    });
    
    // 更新配置
    socket.on('tankUpdateConfig', (config) => {
      if (tankState.status === 'playing') return;
      if (config.duration) tankState.duration = Math.max(60, Math.min(600, config.duration));
      if (config.simulatedPlayers !== undefined) {
        tankState.simulatedPlayers = Math.max(0, Math.min(50, config.simulatedPlayers));
      }
    });
    
    // 开始游戏
    socket.on('tankStart', () => {
      if (tankState.players.size < 1) {
        socket.emit('tankStartError', '至少需要1名玩家');
        return;
      }
      
      // 生成障碍物
      tankState.obstacles = generateObstacles();
      tankState.powerups = [];
      tankState.bullets = [];
      tankState.startTime = Date.now();
      tankState.timeLeft = tankState.duration;
      tankState.nextPowerupTime = Date.now() + 5000;
      
      // 添加AI玩家
      if (tankState.simulatedPlayers > 0) {
        addAIPlayers(tankState.simulatedPlayers);
      }
      
      // 重置所有玩家位置
      tankState.players.forEach((player) => {
        const spawn = getSpawnPoint();
        player.x = spawn.x;
        player.y = spawn.y;
        player.hp = MAX_HP;
        player.alive = true;
        player.kills = 0;
        player.deaths = 0;
        player.score = 0;
        player.effects = {};
        player.invincibleUntil = Date.now() + 3000;
      });
      
      // 初始道具
      for (let i = 0; i < 5; i++) spawnPowerup();
      
      tankState.status = 'playing';
      
      io.emit('tankGameStarted', {
        duration: tankState.duration,
        mapWidth: MAP_WIDTH,
        mapHeight: MAP_HEIGHT,
        obstacles: tankState.obstacles.map(o => ({
          id: o.id, type: o.type, x: o.x, y: o.y,
          width: o.width, height: o.height, color: o.color,
        })),
      });
      
      // 启动游戏循环（60fps）
      if (tankGameLoop) clearInterval(tankGameLoop);
      tankGameLoop = setInterval(() => tankGameTick(io), 1000 / 60);
      
      console.log(`[TankBattle] 游戏开始，${tankState.players.size}名玩家，${tankState.duration}秒`);
    });
    
    // 玩家移动
    socket.on('tankMove', (data) => {
      const player = tankState.players.get(socket.id);
      if (!player || !player.alive || tankState.status !== 'playing') return;
      
      const { angle, moving } = data;
      if (angle !== undefined) player.angle = angle;
      
      if (moving) {
        const speed = player.effects?.speed ? TANK_SPEED * 1.5 : TANK_SPEED;
        const newX = player.x + Math.cos(player.angle) * speed;
        const newY = player.y + Math.sin(player.angle) * speed;
        
        if (!tankObstacleCollision(newX, newY)) {
          player.x = newX;
          player.y = newY;
        }
      }
    });
    
    // 玩家射击
    socket.on('tankShoot', () => {
      const player = tankState.players.get(socket.id);
      if (!player || !player.alive || tankState.status !== 'playing') return;
      
      const now = Date.now();
      const cooldown = player.effects?.rapid ? 200 : 500;
      if (now - player.lastShot < cooldown) return;
      
      player.lastShot = now;
      fireBullet(player, socket.id);
    });
    
    // 重置
    socket.on('tankReset', () => {
      resetTankGame();
      io.emit('tankGameReset');
    });
    
    // 断开
    socket.on('disconnect', () => {
      if (socket.tankPlayer) {
        tankState.players.delete(socket.id);
        io.emit('tankPlayerLeft', {
          playerId: socket.id,
          totalPlayers: tankState.players.size,
        });
      }
    });
  });
}

module.exports = { initTankBattleSocket };
