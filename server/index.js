const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const QRCode = require('qrcode');
const path = require('path');
const { initGoldMinerSocket } = require('./goldMinerGame');
const { initTankBattleSocket } = require('./tankBattleGame');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// 提供前端静态文件（不管什么环境都serve）
const distPath = path.join(__dirname, '../client/dist');
app.use(express.static(distPath));
console.log('静态文件目录:', distPath);

// 游戏状态
const gameState = {
  status: 'waiting', // waiting, playing, ended
  players: new Map(),
  difficulty: 'easy',
  duration: 60,
  virtualPlayerCount: 1, // 每人操纵的玩家数量，默认1
  lives: 1, // 每人生命数
  dollFacing: 'back', // back = 可以移动, front = 必须停止
  dollTurnTime: 0,
  startTime: null,
  finishedPlayers: [],
  eliminatedPlayers: []
};

// 难度配置 - 移除extraWait，改为客户端音频结束事件驱动
const difficultyConfig = {
  easy: {
    turnDuration: 2000,  // 回头后检测时间
    minSpeed: 1,         // 最小播放速度
    maxSpeed: 1          // 最大播放速度（简单模式固定1倍速）
  },
  medium: {
    turnDuration: 1500,
    minSpeed: 1,         // 1倍到1.5倍速随机
    maxSpeed: 1.5
  },
  hard: {
    turnDuration: 1000,
    minSpeed: 1.2,       // 1.2倍到2倍速随机
    maxSpeed: 2
  }
};

// 头像颜色选项
const avatarColors = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
  '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FF4500'
];

// 生成玩家ID
function generatePlayerId() {
  return 'player_' + Math.random().toString(36).substr(2, 9);
}

// 获取随机播放速度
function getRandomSpeed(difficulty) {
  const config = difficultyConfig[difficulty];
  return Math.random() * (config.maxSpeed - config.minSpeed) + config.minSpeed;
}

// 娃娃转身逻辑
let dollTimer = null;
let gameTimer = null; // 游戏结束定时器

// 娃娃转向前方（由客户端音频结束事件触发）
function dollTurnToFront() {
  if (gameState.status !== 'playing') return;
  if (gameState.dollFacing !== 'back') return; // 防止重复触发
  
  const config = difficultyConfig[gameState.difficulty];
  
  // 娃娃转向前方（玩家必须停止）
  gameState.dollFacing = 'front';
  gameState.dollTurnTime = Date.now();
  io.emit('dollTurn', { facing: 'front' });
  
  // 检测移动的玩家，然后转回背对
  dollTimer = setTimeout(() => {
    checkMovingPlayers();
    if (gameState.status === 'playing') {
      // 转回背对，生成新的随机速度
      gameState.dollFacing = 'back';
      const speed = getRandomSpeed(gameState.difficulty);
      io.emit('dollTurn', { facing: 'back', speedMultiplier: speed });
      // 等待客户端audioEnded事件触发下一次转身
    }
  }, config.turnDuration);
}

function startDollBehavior() {
  if (gameState.status !== 'playing') return;
  
  // 初始背对，生成随机速度，等待客户端音频结束事件
  gameState.dollFacing = 'back';
  const initialSpeed = getRandomSpeed(gameState.difficulty);
  io.emit('dollTurn', { facing: 'back', speedMultiplier: initialSpeed });
  // 不再使用定时器，由客户端audioEnded事件触发转身
}

function checkMovingPlayers() {
  const now = Date.now();
  const threshold = 500; // 500ms内有动作视为移动（增加检测窗口）
  
  gameState.players.forEach((player, id) => {
    if (player.status === 'playing' && player.lastMoveTime) {
      // 检查是否在无敌状态
      if (player.invincibleUntil && now < player.invincibleUntil) {
        return; // 无敌状态，跳过检测
      }
      
      if (now - player.lastMoveTime < threshold) {
        // 检查是否被遮挡
        if (!isPlayerHidden(player)) {
          eliminatePlayer(id);
        }
      }
    }
  });
}

function isPlayerHidden(player) {
  // 小球半径（半个身位用于掩护判断）
  const BALL_RADIUS = 8; // 半个小球身位
  
  // 收集前方所有玩家的位置
  const frontPlayers = [];
  gameState.players.forEach((other, otherId) => {
    if (other.status === 'playing' && other.position.y < player.position.y) {
      frontPlayers.push(other.position.x);
    }
  });
  
  if (frontPlayers.length === 0) return false;
  
  // 计算前方玩家群体的最左和最右边界
  const minX = Math.min(...frontPlayers) - BALL_RADIUS;
  const maxX = Math.max(...frontPlayers) + BALL_RADIUS;
  
  // 检查当前玩家是否在掩护范围内
  const playerLeft = player.position.x - BALL_RADIUS;
  const playerRight = player.position.x + BALL_RADIUS;
  
  // 玩家完全被前方群体覆盖才算躲藏
  return playerLeft >= minX && playerRight <= maxX;
}

function eliminatePlayer(playerId) {
  const player = gameState.players.get(playerId);
  if (player && player.status === 'playing') {
    // 减少生命值
    player.lives = (player.lives || 1) - 1;
    
    if (player.lives > 0) {
      // 还有剩余生命，重置回起点
      const startY = 850;
      const startX = 100 + Math.random() * 600;
      player.position = { x: startX, y: startY };
      player.lastMoveTime = null;
      player.invincibleUntil = Date.now() + 3000; // 复活后3秒无敌
      
      io.emit('playerRespawn', {
        playerId,
        nickname: player.nickname,
        position: player.position,
        livesRemaining: player.lives,
        invincibleDuration: 3000
      });
      
      // 通知玩家自己被击中但还有生命
      io.to(playerId).emit('youWereHit', {
        livesRemaining: player.lives,
        invincibleDuration: 3000
      });
    } else {
      // 没有剩余生命，真正淘汰
      player.status = 'eliminated';
      gameState.eliminatedPlayers.push({
        id: playerId,
        nickname: player.nickname,
        position: player.position,
        time: Date.now()
      });
      
      io.emit('playerEliminated', {
        playerId,
        nickname: player.nickname,
        position: player.position
      });
      
      io.to(playerId).emit('youAreEliminated');
      
      checkGameEnd();
    }
  }
}

function playerFinished(playerId) {
  const player = gameState.players.get(playerId);
  if (player && player.status === 'playing') {
    player.status = 'finished';
    const finishTime = Date.now() - gameState.startTime;
    gameState.finishedPlayers.push({
      id: playerId,
      nickname: player.nickname,
      color: player.color,
      time: finishTime,
      rank: gameState.finishedPlayers.length + 1
    });
    
    io.emit('playerFinished', {
      playerId,
      nickname: player.nickname,
      rank: gameState.finishedPlayers.length,
      time: finishTime
    });
    
    io.to(playerId).emit('youFinished', {
      rank: gameState.finishedPlayers.length,
      time: finishTime
    });
    
    checkGameEnd();
  }
}

function checkGameEnd() {
  // 只有在游戏进行中才检查是否结束
  if (gameState.status !== 'playing') return;
  
  const playingCount = Array.from(gameState.players.values()).filter(p => p.status === 'playing').length;
  
  if (playingCount === 0) {
    endGame();
  }
}

function endGame() {
  gameState.status = 'ended';
  if (dollTimer) {
    clearTimeout(dollTimer);
    dollTimer = null;
  }
  if (gameTimer) {
    clearTimeout(gameTimer);
    gameTimer = null;
  }
  
  io.emit('gameEnded', {
    winners: gameState.finishedPlayers,
    eliminated: gameState.eliminatedPlayers
  });
}

function resetGame() {
  gameState.status = 'waiting';
  gameState.players.clear();
  gameState.dollFacing = 'back';
  gameState.startTime = null;
  gameState.finishedPlayers = [];
  gameState.eliminatedPlayers = [];
  if (dollTimer) {
    clearTimeout(dollTimer);
    dollTimer = null;
  }
  if (gameTimer) {
    clearTimeout(gameTimer);
    gameTimer = null;
  }
}

// Socket.IO 连接处理
io.on('connection', (socket) => {
  console.log('用户连接:', socket.id);
  
  // 获取当前游戏状态
  socket.on('getGameState', () => {
    socket.emit('gameState', {
      status: gameState.status,
      players: Array.from(gameState.players.entries()).map(([id, p]) => ({
        id,
        nickname: p.nickname,
        color: p.color,
        position: p.position,
        status: p.status
      })),
      difficulty: gameState.difficulty,
      duration: gameState.duration,
      dollFacing: gameState.dollFacing,
      finishedPlayers: gameState.finishedPlayers,
      eliminatedPlayers: gameState.eliminatedPlayers
    });
  });
  
  // 玩家加入（支持中途加入）
  socket.on('joinGame', (data) => {
    const { nickname, color } = data;
    
    if (gameState.status === 'ended') {
      socket.emit('joinError', '游戏已结束，请等待重置');
      return;
    }
    
    const isMidGame = gameState.status === 'playing';
    const VIRTUAL_PLAYER_COUNT = gameState.virtualPlayerCount || 1; // 从配置读取
    const virtualPlayerIds = [];
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9', '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FFD700'];
    
    // 创建主玩家
    const mainPlayer = {
      nickname,
      color,
      position: { 
        x: 100 + Math.random() * 600,
        y: 850
      },
      status: isMidGame ? 'playing' : 'waiting',
      lastMoveTime: null,
      isMain: true,
      ownerId: socket.id,
      lives: gameState.lives // 设置初始生命值
    };
    
    gameState.players.set(socket.id, mainPlayer);
    virtualPlayerIds.push(socket.id);
    
    io.emit('playerJoined', {
      id: socket.id,
      nickname,
      color,
      position: mainPlayer.position,
      totalPlayers: gameState.players.size
    });
    
    // 创建虚拟玩家
    for (let i = 1; i < VIRTUAL_PLAYER_COUNT; i++) {
      const virtualId = `${socket.id}_virtual_${i}`;
      const virtualPlayer = {
        nickname: `${nickname}_${i + 1}`,
        color: colors[i % colors.length],
        position: { 
          x: 50 + Math.random() * 700,
          y: 850
        },
        status: isMidGame ? 'playing' : 'waiting',
        lastMoveTime: null,
        isVirtual: true,
        ownerId: socket.id,
        lives: gameState.lives // 设置初始生命值
      };
      
      gameState.players.set(virtualId, virtualPlayer);
      virtualPlayerIds.push(virtualId);
      
      io.emit('playerJoined', {
        id: virtualId,
        nickname: virtualPlayer.nickname,
        color: virtualPlayer.color,
        position: virtualPlayer.position,
        totalPlayers: gameState.players.size
      });
    }
    
    // 保存虚拟玩家ID列表
    socket.virtualPlayerIds = virtualPlayerIds;
    
    socket.emit('joinSuccess', {
      playerId: socket.id,
      position: mainPlayer.position,
      virtualPlayerIds,
      gameStatus: gameState.status, // 告知当前游戏状态
      dollFacing: gameState.dollFacing, // 告知当前红绿灯状态
      timeLeft: gameState.startTime
        ? Math.max(0, gameState.duration - (Date.now() - gameState.startTime) / 1000)
        : gameState.duration,
    });
    
    if (isMidGame) {
      console.log(`玩家 ${nickname} 中途加入，当前 ${gameState.players.size} 人，娃娃朝向: ${gameState.dollFacing}`);
    } else {
      console.log(`玩家 ${nickname} 加入，创建 ${VIRTUAL_PLAYER_COUNT} 个虚拟玩家，当前 ${gameState.players.size} 人`);
    }
  });
  
  // 设置游戏配置（大屏幕端）
  socket.on('setGameConfig', (data) => {
    const { difficulty, duration, virtualPlayerCount, lives } = data;
    gameState.difficulty = difficulty;
    gameState.duration = duration;
    if (virtualPlayerCount !== undefined) {
      gameState.virtualPlayerCount = virtualPlayerCount;
    }
    if (lives !== undefined) {
      gameState.lives = lives;
    }
    
    io.emit('configUpdated', { difficulty, duration, virtualPlayerCount: gameState.virtualPlayerCount, lives: gameState.lives });
  });
  
  // 开始游戏（大屏幕端）
  socket.on('startGame', () => {
    if (gameState.players.size < 1) {
      socket.emit('startError', '至少需要1名玩家');
      return;
    }
    
    gameState.status = 'playing';
    gameState.startTime = Date.now();
    
    // 更新所有玩家状态
    gameState.players.forEach((player) => {
      player.status = 'playing';
    });
    
    io.emit('gameStarted', {
      duration: gameState.duration,
      difficulty: gameState.difficulty
    });
    
    // 开始娃娃转身逻辑
    setTimeout(() => {
      startDollBehavior();
    }, 3000); // 3秒倒计时后开始
    
    // 清除之前的游戏定时器
    if (gameTimer) {
      clearTimeout(gameTimer);
    }
    
    // 游戏时间结束
    gameTimer = setTimeout(() => {
      if (gameState.status === 'playing') {
        // 淘汰所有还在玩的玩家
        gameState.players.forEach((player, id) => {
          if (player.status === 'playing') {
            eliminatePlayer(id);
          }
        });
        endGame();
      }
    }, gameState.duration * 1000 + 3000);
  });
  
  // 玩家移动 - 同时移动所有虚拟玩家
  socket.on('playerMove', (data) => {
    const playerIds = socket.virtualPlayerIds || [socket.id];
    
    playerIds.forEach(playerId => {
      const player = gameState.players.get(playerId);
      if (!player || player.status !== 'playing') return;
      
      player.lastMoveTime = Date.now();
      
      // 更新位置 - 虚拟玩家有随机速度差异
      const speedVariation = player.isVirtual ? (0.8 + Math.random() * 0.4) : 1;
      const moveSpeed = 2 * speedVariation;
      
      if (data.direction === 'forward') {
        player.position.y = Math.max(50, player.position.y - moveSpeed);
      }
      if (data.direction === 'left') {
        player.position.x = Math.max(50, player.position.x - moveSpeed * 0.5);
      }
      if (data.direction === 'right') {
        player.position.x = Math.min(750, player.position.x + moveSpeed * 0.5);
      }
      
      // 检查是否到达终点
      if (player.position.y <= 60) {
        playerFinished(playerId);
        return;
      }
      
      // 如果娃娃正面对玩家且玩家移动，立即检测淘汰
      if (gameState.dollFacing === 'front') {
        if (!isPlayerHidden(player)) {
          eliminatePlayer(playerId);
          return;
        }
      }
      
      io.emit('playerMoved', {
        playerId: playerId,
        position: player.position
      });
    });
  });
  
  // 玩家停止移动 - 同时停止所有虚拟玩家
  socket.on('playerStop', () => {
    const playerIds = socket.virtualPlayerIds || [socket.id];
    playerIds.forEach(playerId => {
      const player = gameState.players.get(playerId);
      if (player) {
        player.lastMoveTime = null;
      }
    });
  });
  
  // 客户端音频播放结束 - 触发娃娃转身（精确同步）
  socket.on('audioEnded', () => {
    // 只有在游戏进行中且娃娃背对时才触发转身
    if (gameState.status === 'playing' && gameState.dollFacing === 'back') {
      dollTurnToFront();
    }
  });
  
  // 重置游戏
  socket.on('resetGame', () => {
    resetGame();
    io.emit('gameReset');
  });
  
  // 断开连接 - 清理所有虚拟玩家
  socket.on('disconnect', () => {
    const playerIds = socket.virtualPlayerIds || [socket.id];
    playerIds.forEach(playerId => {
      const player = gameState.players.get(playerId);
      if (player) {
        gameState.players.delete(playerId);
        io.emit('playerLeft', {
          playerId: playerId,
          totalPlayers: gameState.players.size
        });
      }
    });
    
    const mainPlayer = gameState.players.get(socket.id);
    if (mainPlayer) {
      console.log(`玩家 ${mainPlayer.nickname} 及其虚拟玩家离开`);
    }
    checkGameEnd();
  });
});

// 获取二维码
app.get('/api/qrcode', async (req, res) => {
  try {
    const host = req.headers.host || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const mobileUrl = `${protocol}://${host}/mobile`;
    const qrDataUrl = await QRCode.toDataURL(mobileUrl);
    res.json({ qrcode: qrDataUrl, url: mobileUrl });
  } catch (err) {
    res.status(500).json({ error: '生成二维码失败' });
  }
});

// 获取头像颜色列表
app.get('/api/colors', (req, res) => {
  res.json({ colors: avatarColors });
});

// ============== 拔河游戏 ==============
const tugState = {
  status: 'waiting', // waiting, playing, ended
  redTeam: new Map(),
  blueTeam: new Map(),
  ropePosition: 0, // -100 ~ 100, 负数红队领先，正数蓝队领先
  duration: 30,
  targetScore: 100,
  redShakes: 0, // 红队本轮摇晃次数
  blueShakes: 0, // 蓝队本轮摇晃次数
  startTime: null
};

let tugTimer = null;
let tugUpdateTimer = null;

function resetTugGame() {
  tugState.status = 'waiting';
  tugState.redTeam.clear();
  tugState.blueTeam.clear();
  tugState.ropePosition = 0;
  tugState.redShakes = 0;
  tugState.blueShakes = 0;
  tugState.startTime = null;
  if (tugTimer) {
    clearTimeout(tugTimer);
    tugTimer = null;
  }
  if (tugUpdateTimer) {
    clearInterval(tugUpdateTimer);
    tugUpdateTimer = null;
  }
}

// 拔河游戏Socket事件
io.on('connection', (socket) => {
  // 拔河：设置游戏配置
  socket.on('tugSetConfig', (data) => {
    tugState.duration = data.duration || 30;
    tugState.targetScore = data.targetScore || 100;
  });

  // 拔河：玩家加入
  socket.on('tugJoinGame', (data) => {
    const { nickname, team } = data;
    
    if (tugState.status !== 'waiting') {
      socket.emit('tugJoinError', '游戏已经开始');
      return;
    }

    const playerData = {
      id: socket.id,
      nickname,
      team,
      shakeCount: 0
    };

    if (team === 'red') {
      tugState.redTeam.set(socket.id, playerData);
    } else {
      tugState.blueTeam.set(socket.id, playerData);
    }

    socket.tugTeam = team;
    socket.emit('tugJoinSuccess', { team });
    io.emit('tugPlayerJoined', { id: socket.id, nickname, team });
  });

  // 拔河：开始游戏
  socket.on('tugStartGame', () => {
    if (tugState.redTeam.size < 1 || tugState.blueTeam.size < 1) {
      socket.emit('tugStartError', '每队至少需要1名玩家');
      return;
    }

    tugState.status = 'playing';
    tugState.startTime = Date.now();
    tugState.ropePosition = 0;
    tugState.redShakes = 0;
    tugState.blueShakes = 0;

    io.emit('tugGameStarted', { duration: tugState.duration });

    // 定期更新绳子位置 - 基于摇晃次数差值
    tugUpdateTimer = setInterval(() => {
      // 计算双方摇晃次数差值，抵消后剩余的决定绳子移动
      const shakeDiff = tugState.blueShakes - tugState.redShakes;
      
      // 绳子移动量 = 差值 * 系数
      tugState.ropePosition += shakeDiff * 0.3;
      
      // 清空本轮摇晃次数（抵消后归零）
      tugState.redShakes = 0;
      tugState.blueShakes = 0;
      
      // 限制范围
      tugState.ropePosition = Math.max(-tugState.targetScore, Math.min(tugState.targetScore, tugState.ropePosition));

      io.emit('tugRopeUpdate', {
        position: tugState.ropePosition,
        redShakes: tugState.redShakes,
        blueShakes: tugState.blueShakes
      });

      // 检查是否有队伍获胜
      if (Math.abs(tugState.ropePosition) >= tugState.targetScore) {
        endTugGame();
      }
    }, 100); // 每100ms计算一次

    // 游戏计时
    tugTimer = setTimeout(() => {
      endTugGame();
    }, tugState.duration * 1000 + 3000); // +3秒倒计时
  });

  // 拔河：玩家摇晃 - 每次摇晃计为1次
  socket.on('tugShake', () => {
    if (tugState.status !== 'playing') return;
    
    if (socket.tugTeam === 'red') {
      tugState.redShakes++;
      const player = tugState.redTeam.get(socket.id);
      if (player) player.shakeCount++;
    } else if (socket.tugTeam === 'blue') {
      tugState.blueShakes++;
      const player = tugState.blueTeam.get(socket.id);
      if (player) player.shakeCount++;
    }
  });

  // 拔河：重置游戏
  socket.on('tugResetGame', () => {
    resetTugGame();
    io.emit('tugGameReset');
  });

  // 拔河：玩家断开
  socket.on('disconnect', () => {
    if (socket.tugTeam === 'red') {
      tugState.redTeam.delete(socket.id);
    } else if (socket.tugTeam === 'blue') {
      tugState.blueTeam.delete(socket.id);
    }
    io.emit('tugPlayerLeft', { playerId: socket.id });
  });
});

function endTugGame() {
  tugState.status = 'ended';
  
  if (tugUpdateTimer) {
    clearInterval(tugUpdateTimer);
    tugUpdateTimer = null;
  }
  if (tugTimer) {
    clearTimeout(tugTimer);
    tugTimer = null;
  }

  let winner = 'draw';
  if (tugState.ropePosition < -5) {
    winner = 'red';
  } else if (tugState.ropePosition > 5) {
    winner = 'blue';
  }

  io.emit('tugGameEnded', { winner, finalPosition: tugState.ropePosition });
}

// 拔河游戏二维码
app.get('/api/tug-qrcode', async (req, res) => {
  try {
    const host = req.headers.host || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const mobileUrl = `${protocol}://${host}/tug-of-war/mobile`;
    const qrDataUrl = await QRCode.toDataURL(mobileUrl);
    res.json({ qrcode: qrDataUrl, url: mobileUrl });
  } catch (err) {
    res.status(500).json({ error: '生成二维码失败' });
  }
});

// ============== 赛车道具赛 ==============
const raceState = {
  status: 'waiting',
  players: new Map(),
  laps: 3,
  itemsEnabled: true,
  rankings: [],
  itemBoxes: [0.25, 0.5, 0.75] // 道具箱位置（圈内进度）
};

let raceUpdateTimer = null;

const raceItems = ['boost', 'banana', 'freeze', 'shield', 'lightning'];

function resetRaceGame() {
  raceState.status = 'waiting';
  raceState.players.clear();
  raceState.rankings = [];
  if (raceUpdateTimer) {
    clearInterval(raceUpdateTimer);
    raceUpdateTimer = null;
  }
}

// 赛车游戏Socket事件
io.on('connection', (socket) => {
  // 赛车：设置配置
  socket.on('raceSetConfig', (data) => {
    raceState.laps = data.laps || 3;
    raceState.itemsEnabled = data.itemsEnabled !== false;
  });

  // 赛车：玩家加入
  socket.on('raceJoinGame', (data) => {
    const { nickname, color } = data;
    
    if (raceState.status !== 'waiting') {
      socket.emit('raceJoinError', '比赛已经开始');
      return;
    }

    const playerData = {
      id: socket.id,
      nickname,
      color,
      progress: 0, // 0-laps，整数部分是圈数，小数部分是当前圈进度
      speed: 0,
      item: null,
      effect: null,
      effectEndTime: 0,
      lastItemBox: -1
    };

    raceState.players.set(socket.id, playerData);
    socket.racePlayer = true;
    
    socket.emit('raceJoinSuccess', { laps: raceState.laps, itemsEnabled: raceState.itemsEnabled });
    io.emit('racePlayerJoined', { id: socket.id, nickname, color });
  });

  // 赛车：开始游戏
  socket.on('raceStartGame', () => {
    if (raceState.players.size < 1) {
      socket.emit('raceStartError', '至少需要1名玩家');
      return;
    }

    raceState.status = 'playing';
    raceState.rankings = [];
    
    // 重置所有玩家
    raceState.players.forEach(player => {
      player.progress = 0;
      player.speed = 0;
      player.item = null;
      player.effect = null;
      player.lastItemBox = -1;
    });

    io.emit('raceGameStarted', { laps: raceState.laps, itemsEnabled: raceState.itemsEnabled });

    // 游戏更新循环
    raceUpdateTimer = setInterval(() => {
      const now = Date.now();
      
      raceState.players.forEach((player, playerId) => {
        // 检查效果是否结束
        if (player.effect && now > player.effectEndTime) {
          player.effect = null;
        }

        // 速度衰减
        player.speed = Math.max(0, player.speed * 0.95);
        
        // 根据速度更新进度
        let speedMultiplier = 1;
        if (player.effect === 'frozen') speedMultiplier = 0;
        else if (player.effect === 'slowed') speedMultiplier = 0.3;
        else if (player.effect === 'boost') speedMultiplier = 2;
        
        player.progress += player.speed * 0.0001 * speedMultiplier;

        // 检查道具箱碰撞
        if (raceState.itemsEnabled && !player.item) {
          const currentLapProgress = player.progress % 1;
          raceState.itemBoxes.forEach((boxPos, boxIndex) => {
            if (Math.abs(currentLapProgress - boxPos) < 0.03 && player.lastItemBox !== boxIndex) {
              player.lastItemBox = boxIndex;
              player.item = { type: raceItems[Math.floor(Math.random() * raceItems.length)] };
              io.to(playerId).emit('raceItemPickup', { item: player.item });
            }
          });
        }

        // 检查完赛
        if (player.progress >= raceState.laps && !raceState.rankings.find(r => r.id === playerId)) {
          const rank = raceState.rankings.length + 1;
          raceState.rankings.push({ id: playerId, nickname: player.nickname, rank });
          io.to(playerId).emit('raceYouFinished', { rank });
          io.emit('racePlayerFinished', { id: playerId, nickname: player.nickname, rank });
        }
      });

      // 广播更新
      io.emit('raceUpdate', {
        players: Array.from(raceState.players.entries()).map(([id, p]) => ({
          id,
          nickname: p.nickname,
          color: p.color,
          progress: p.progress,
          speed: p.speed,
          item: p.item,
          effect: p.effect
        }))
      });

      // 检查游戏是否结束
      if (raceState.rankings.length >= raceState.players.size) {
        clearInterval(raceUpdateTimer);
        raceUpdateTimer = null;
        raceState.status = 'ended';
        io.emit('raceGameEnded', { rankings: raceState.rankings });
      }
    }, 50);
  });

  // 赛车：加速
  socket.on('raceAccelerate', (data) => {
    if (raceState.status !== 'playing') return;
    const player = raceState.players.get(socket.id);
    if (!player || player.effect === 'frozen') return;
    
    const power = Math.min(30, data.power || 10);
    player.speed = Math.min(100, player.speed + power);
    
    io.to(socket.id).emit('raceSpeedUpdate', { 
      speed: player.speed, 
      lap: Math.floor(player.progress) + 1 
    });
  });

  // 赛车：使用道具
  socket.on('raceUseItem', () => {
    if (raceState.status !== 'playing') return;
    const player = raceState.players.get(socket.id);
    if (!player || !player.item) return;

    const itemType = player.item.type;
    player.item = null;
    const now = Date.now();

    switch (itemType) {
      case 'boost':
        player.effect = 'boost';
        player.effectEndTime = now + 2000;
        io.to(socket.id).emit('raceEffectApplied', { effect: 'boost', duration: 2000 });
        break;
        
      case 'banana':
        // 在身后放置香蕉（简化：直接让后面最近的玩家打滑）
        let closestBehind = null;
        let closestDist = Infinity;
        raceState.players.forEach((p, pid) => {
          if (pid !== socket.id && p.progress < player.progress) {
            const dist = player.progress - p.progress;
            if (dist < closestDist) {
              closestDist = dist;
              closestBehind = { id: pid, player: p };
            }
          }
        });
        if (closestBehind && closestDist < 0.2) {
          closestBehind.player.speed = 0;
          closestBehind.player.effect = 'slowed';
          closestBehind.player.effectEndTime = now + 1500;
          io.to(closestBehind.id).emit('raceEffectApplied', { effect: 'slowed', duration: 1500 });
        }
        break;
        
      case 'freeze':
        // 冰冻前面最近的玩家
        let closestAhead = null;
        let closestAheadDist = Infinity;
        raceState.players.forEach((p, pid) => {
          if (pid !== socket.id && p.progress > player.progress && p.effect !== 'shield') {
            const dist = p.progress - player.progress;
            if (dist < closestAheadDist) {
              closestAheadDist = dist;
              closestAhead = { id: pid, player: p };
            }
          }
        });
        if (closestAhead && closestAheadDist < 0.5) {
          closestAhead.player.effect = 'frozen';
          closestAhead.player.effectEndTime = now + 1500;
          closestAhead.player.speed = 0;
          io.to(closestAhead.id).emit('raceEffectApplied', { effect: 'frozen', duration: 1500 });
        }
        break;
        
      case 'shield':
        player.effect = 'shield';
        player.effectEndTime = now + 5000;
        io.to(socket.id).emit('raceEffectApplied', { effect: 'shield', duration: 5000 });
        break;
        
      case 'lightning':
        // 闪电攻击所有前方玩家
        raceState.players.forEach((p, pid) => {
          if (pid !== socket.id && p.progress > player.progress && p.effect !== 'shield') {
            p.effect = 'slowed';
            p.effectEndTime = now + 2000;
            p.speed = Math.max(0, p.speed - 30);
            io.to(pid).emit('raceEffectApplied', { effect: 'slowed', duration: 2000 });
          }
        });
        break;
    }
  });

  // 赛车：重置游戏
  socket.on('raceResetGame', () => {
    resetRaceGame();
    io.emit('raceGameReset');
  });

  // 赛车：玩家断开
  socket.on('disconnect', () => {
    if (socket.racePlayer) {
      raceState.players.delete(socket.id);
      io.emit('racePlayerLeft', { playerId: socket.id });
    }
  });
});

// 赛车游戏二维码
app.get('/api/race-qrcode', async (req, res) => {
  try {
    const host = req.headers.host || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const mobileUrl = `${protocol}://${host}/racing/mobile`;
    const qrDataUrl = await QRCode.toDataURL(mobileUrl);
    res.json({ qrcode: qrDataUrl, url: mobileUrl });
  } catch (err) {
    res.status(500).json({ error: '生成二维码失败' });
  }
});

// ============== 黄金矿工游戏 ==============
initGoldMinerSocket(io);

// 黄金矿工游戏二维码
app.get('/api/goldminer-qrcode', async (req, res) => {
  try {
    const host = req.headers.host || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const mobileUrl = `${protocol}://${host}/gold-miner/mobile`;
    const qrDataUrl = await QRCode.toDataURL(mobileUrl);
    res.json({ qrcode: qrDataUrl, url: mobileUrl });
  } catch (err) {
    res.status(500).json({ error: '生成二维码失败' });
  }
});

// ============== 坦克大战 ==============
initTankBattleSocket(io);

// 坦克大战二维码
app.get('/api/tank-qrcode', async (req, res) => {
  try {
    const host = req.headers.host || 'localhost:3000';
    const protocol = req.protocol || 'http';
    const mobileUrl = `${protocol}://${host}/tank-battle/mobile`;
    const qrDataUrl = await QRCode.toDataURL(mobileUrl);
    res.json({ qrcode: qrDataUrl, url: mobileUrl });
  } catch (err) {
    res.status(500).json({ error: '生成二维码失败' });
  }
});

// 所有其他路由返回前端页面（SPA支持）
app.get('*', (req, res) => {
  const indexPath = path.join(__dirname, '../client/dist/index.html');
  res.sendFile(indexPath, (err) => {
    if (err) {
      console.error('找不到index.html:', indexPath);
      res.status(500).send('前端文件未找到，请确保已执行: cd client && npm run build');
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
