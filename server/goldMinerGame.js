// ============== 黄金矿工多人竞技 ==============

// 矿物类型配置
const MINERAL_TYPES = {
  smallGold: { value: 50, weight: 1, size: 20, color: '#FFD700', emoji: '🪙' },
  bigGold: { value: 200, weight: 3, size: 40, color: '#FFA500', emoji: '💰' },
  diamond: { value: 500, weight: 0.5, size: 15, color: '#00FFFF', emoji: '💎' },
  rock: { value: 10, weight: 5, size: 50, color: '#808080', emoji: '🪨' },
  bomb: { value: -100, weight: 1, size: 25, color: '#FF0000', emoji: '💣' },
  chest: { value: 500, weight: 2, size: 35, color: '#8B4513', emoji: '🎁', randomValue: [100, 1000] },
};

// 流动大奖类型
const BONUS_TYPES = {
  goldCart: { value: 2000, weight: 4, size: 60, speed: 1, color: '#FFD700', emoji: '🚃', name: '黄金矿车' },
  diamondMeteor: { value: 1500, weight: 1, size: 45, speed: 2, color: '#00FFFF', emoji: '💫', name: '钻石流星' },
  rainbowChest: { value: 2000, weight: 2, size: 50, speed: 2.5, color: '#FF69B4', emoji: '🌈', name: '彩虹宝箱', randomValue: [1000, 3000] },
  goldenPig: { value: 800, weight: 1.5, size: 40, speed: 1.5, color: '#FFB6C1', emoji: '🐷', name: '黄金猪', dodges: true },
};

// 道具类型
const ITEM_TYPES = {
  power: { price: 100, name: '力量药水', emoji: '💪', effect: 'speedBoost', duration: 1 },
  dynamite: { price: 150, name: '炸药包', emoji: '💣', effect: 'dropRock' },
  magnet: { price: 200, name: '超级磁铁', emoji: '🧲', effect: 'magnetRange', multiplier: 3 },
  lightning: { price: 250, name: '闪电加速', emoji: '⚡', effect: 'hookSpeed', multiplier: 2 },
  aim: { price: 300, name: '精准瞄准', emoji: '🎯', effect: 'stopSwing', duration: 3000 },
  shield: { price: 200, name: '护盾', emoji: '🛡️', effect: 'bombImmune' },
  lucky: { price: 500, name: '幸运骰子', emoji: '🎰', effect: 'valueMultiplier', range: [1.5, 3] },
};

// 游戏配置（可自定义）
const goldMinerConfig = {
  duration: 180, // 游戏时长（秒）
  simulatedPlayers: 0, // 模拟玩家数量
  bonusInterval: 30, // 大奖刷新间隔（秒）
};

// 游戏状态
const goldMinerState = {
  status: 'waiting', // waiting, playing, ended
  players: new Map(),
  minerals: [],
  bonuses: [],
  duration: 180, // 实际游戏时长
  startTime: null,
  nextBonusTime: 0,
  mineArea: { width: 1200, height: 600 }, // 矿区尺寸
  mineralRound: 0, // 矿物轮次
  config: goldMinerConfig, // 当前配置引用
};

let goldMinerTimer = null;
let goldMinerUpdateTimer = null;
let bonusSpawnTimer = null;
let broadcastCounter = 0; // 广播计数器，用于稳定帧率

// 初始化矿物（只在开始或矿物全部被抓完后调用）
function initMinerals() {
  goldMinerState.minerals = [];
  goldMinerState.mineralRound++;
  const area = goldMinerState.mineArea;
  
  // 生成矿物分布
  const mineralConfigs = [
    { type: 'smallGold', count: 20 },
    { type: 'bigGold', count: 8 },
    { type: 'diamond', count: 4 },
    { type: 'rock', count: 10 },
    { type: 'bomb', count: 4 },
    { type: 'chest', count: 2 },
  ];
  
  let mineralId = 0;
  mineralConfigs.forEach(config => {
    for (let i = 0; i < config.count; i++) {
      const typeConfig = MINERAL_TYPES[config.type];
      const mineral = {
        id: `mineral_${mineralId++}`,
        type: config.type,
        x: 100 + Math.random() * (area.width - 200),
        y: 100 + Math.random() * (area.height - 150),
        ...typeConfig,
        locked: false,
        lockedBy: null,
      };
      
      // 随机价值的矿物
      if (typeConfig.randomValue) {
        mineral.value = Math.floor(
          typeConfig.randomValue[0] + 
          Math.random() * (typeConfig.randomValue[1] - typeConfig.randomValue[0])
        );
      }
      
      goldMinerState.minerals.push(mineral);
    }
  });
}

// 生成流动大奖
function spawnBonus(io) {
  if (goldMinerState.status !== 'playing') return;
  
  const bonusTypes = Object.keys(BONUS_TYPES);
  const randomType = bonusTypes[Math.floor(Math.random() * bonusTypes.length)];
  const typeConfig = BONUS_TYPES[randomType];
  
  const fromLeft = Math.random() > 0.5;
  const area = goldMinerState.mineArea;
  
  const bonus = {
    id: `bonus_${Date.now()}`,
    type: randomType,
    x: fromLeft ? -60 : area.width + 60,
    y: 100 + Math.random() * (area.height - 200),
    direction: fromLeft ? 1 : -1,
    ...typeConfig,
    locked: false,
    lockedBy: null,
  };
  
  // 随机价值
  if (typeConfig.randomValue) {
    bonus.value = Math.floor(
      typeConfig.randomValue[0] + 
      Math.random() * (typeConfig.randomValue[1] - typeConfig.randomValue[0])
    );
  }
  
  goldMinerState.bonuses.push(bonus);
  
  // 广播大奖出现
  io.emit('goldMinerBonusSpawn', {
    bonus: {
      id: bonus.id,
      type: randomType,
      name: typeConfig.name,
      emoji: typeConfig.emoji,
      value: bonus.value,
      fromLeft,
    }
  });
  
  // 安排下一个大奖
  scheduleNextBonus(io);
}

function scheduleNextBonus(io) {
  if (goldMinerState.status !== 'playing') return;
  
  const delay = 25000 + Math.random() * 10000; // 25-35秒
  goldMinerState.nextBonusTime = Date.now() + delay;
  
  bonusSpawnTimer = setTimeout(() => spawnBonus(io), delay);
}

// 更新流动大奖位置
function updateBonuses() {
  const area = goldMinerState.mineArea;
  
  goldMinerState.bonuses = goldMinerState.bonuses.filter(bonus => {
    if (bonus.locked) return true; // 被抓住的不移动不删除
    
    bonus.x += bonus.direction * bonus.speed * 2;
    
    // 黄金猪会躲避
    if (bonus.dodges && Math.random() < 0.02) {
      bonus.y += (Math.random() - 0.5) * 50;
      bonus.y = Math.max(50, Math.min(area.height - 50, bonus.y));
    }
    
    // 超出边界删除
    return bonus.x > -100 && bonus.x < area.width + 100;
  });
}

// 玩家位置计算（环绕式布局 - 均匀分布在四边）
function calculatePlayerPosition(playerIndex, totalPlayers) {
  const area = goldMinerState.mineArea;
  const outerOffset = 50;
  const margin = 30;
  
  // 计算四边的长度
  const bottomLength = area.width - 2 * margin;
  const topLength = area.width - 2 * margin;
  const leftLength = area.height - 2 * margin;
  const rightLength = area.height - 2 * margin;
  const totalLength = bottomLength + topLength + leftLength + rightLength;
  
  // 少于等于18人时只用底部和顶部
  if (totalPlayers <= 18) {
    const bottomCount = Math.ceil(totalPlayers / 2);
    const topCount = totalPlayers - bottomCount;
    
    if (playerIndex < bottomCount) {
      const spacing = bottomLength / Math.max(1, bottomCount);
      const x = margin + spacing * (playerIndex + 0.5);
      return { x, y: area.height + outerOffset, baseAngle: -90 };
    } else {
      const idx = playerIndex - bottomCount;
      const spacing = topLength / Math.max(1, topCount);
      const x = margin + spacing * (idx + 0.5);
      return { x, y: -outerOffset, baseAngle: 90 };
    }
  }
  
  // 超过18人，按周长比例均匀分配到四边
  // 计算每边应分配的玩家数（按长度比例）
  const bottomCount = Math.round(totalPlayers * (bottomLength / totalLength));
  const topCount = Math.round(totalPlayers * (topLength / totalLength));
  const leftCount = Math.round(totalPlayers * (leftLength / totalLength));
  // 右边取剩余的，确保总数正确
  const rightCount = totalPlayers - bottomCount - topCount - leftCount;
  
  let x, y, angle;
  let currentStart = 0;
  
  // 底部
  if (playerIndex < bottomCount) {
    const spacing = bottomLength / Math.max(1, bottomCount);
    x = margin + spacing * (playerIndex + 0.5);
    y = area.height + outerOffset;
    angle = -90;
  }
  // 右侧
  else if (playerIndex < bottomCount + rightCount) {
    const idx = playerIndex - bottomCount;
    const spacing = rightLength / Math.max(1, rightCount);
    x = area.width + outerOffset;
    y = margin + spacing * (idx + 0.5);
    angle = 180;
  }
  // 顶部（从右往左）
  else if (playerIndex < bottomCount + rightCount + topCount) {
    const idx = playerIndex - bottomCount - rightCount;
    const spacing = topLength / Math.max(1, topCount);
    x = area.width - margin - spacing * (idx + 0.5);
    y = -outerOffset;
    angle = 90;
  }
  // 左侧（从上往下）
  else {
    const idx = playerIndex - bottomCount - rightCount - topCount;
    const spacing = leftLength / Math.max(1, leftCount);
    x = -outerOffset;
    y = area.height - margin - spacing * (idx + 0.5);
    angle = 0;
  }
  
  return { x, y, baseAngle: angle };
}

// 重新分配所有玩家位置（仅等待阶段使用）
function reassignPlayerPositions() {
  const players = Array.from(goldMinerState.players.values());
  players.forEach((player, index) => {
    const pos = calculatePlayerPosition(index, players.length);
    player.position = pos;
    player.hookAngle = pos.baseAngle;
    player.swingDirection = 1;
  });
}

// === 中途加入：完美位置算法 ===
// 将 (x,y) 坐标转为沿矩形周长的一维距离 t ∈ [0, perimeter)
// 顺序：底部(左→右) → 右侧(下→上) → 顶部(右→左) → 左侧(上→下)
function posToPerimeter(pos) {
  const area = goldMinerState.mineArea;
  const outerOffset = 50;
  const margin = 30;
  const w = area.width - 2 * margin;
  const h = area.height - 2 * margin;
  const perimeter = 2 * (w + h);

  // 判断在哪条边
  if (pos.y > area.height) {
    // 底部
    return Math.max(0, Math.min(w, pos.x - margin));
  } else if (pos.x > area.width) {
    // 右侧
    return w + Math.max(0, Math.min(h, (area.height - margin) - pos.y));
  } else if (pos.y < 0) {
    // 顶部（从右往左）
    return w + h + Math.max(0, Math.min(w, (area.width - margin) - pos.x));
  } else {
    // 左侧（从上往下）
    return w + h + w + Math.max(0, Math.min(h, pos.y - margin));
  }
}

// 将周长距离 t 转回 (x, y, baseAngle)
function perimeterToPos(t) {
  const area = goldMinerState.mineArea;
  const outerOffset = 50;
  const margin = 30;
  const w = area.width - 2 * margin;
  const h = area.height - 2 * margin;
  const perimeter = 2 * (w + h);

  // 确保 t 在 [0, perimeter) 范围
  t = ((t % perimeter) + perimeter) % perimeter;

  if (t < w) {
    // 底部
    return { x: margin + t, y: area.height + outerOffset, baseAngle: -90 };
  } else if (t < w + h) {
    // 右侧
    return { x: area.width + outerOffset, y: (area.height - margin) - (t - w), baseAngle: 180 };
  } else if (t < 2 * w + h) {
    // 顶部（从右往左）
    return { x: (area.width - margin) - (t - w - h), y: -outerOffset, baseAngle: 90 };
  } else {
    // 左侧（从上往下）
    return { x: -outerOffset, y: margin + (t - 2 * w - h), baseAngle: 0 };
  }
}

// 寻找最大间隙并在中间插入新玩家
function findBestMidGamePosition() {
  const area = goldMinerState.mineArea;
  const margin = 30;
  const w = area.width - 2 * margin;
  const h = area.height - 2 * margin;
  const perimeter = 2 * (w + h);

  // 收集所有现有玩家的周长位置
  const existingPositions = [];
  goldMinerState.players.forEach((player) => {
    existingPositions.push(posToPerimeter(player.position));
  });

  // 如果没有其他玩家，放在底部中央
  if (existingPositions.length === 0) {
    return { x: area.width / 2, y: area.height + 50, baseAngle: -90 };
  }

  // 排序
  existingPositions.sort((a, b) => a - b);

  // 找最大间隙（包括首尾环绕间隙）
  let maxGap = 0;
  let bestMid = 0;

  for (let i = 0; i < existingPositions.length; i++) {
    const next = (i + 1) % existingPositions.length;
    let gap;
    if (next === 0) {
      // 环绕间隙：最后一个到第一个
      gap = perimeter - existingPositions[i] + existingPositions[0];
    } else {
      gap = existingPositions[next] - existingPositions[i];
    }
    if (gap > maxGap) {
      maxGap = gap;
      // 中点
      bestMid = existingPositions[i] + gap / 2;
    }
  }

  return perimeterToPos(bestMid);
}

// 碰撞检测
function checkHookCollision(hook, target) {
  const dx = hook.x - target.x;
  const dy = hook.y - target.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  return distance < (target.size / 2 + 10); // 10是钩子半径
}

// 处理抓取
function handleGrab(io, playerId, player) {
  // 检查矿物碰撞
  for (const mineral of goldMinerState.minerals) {
    if (!mineral.locked && checkHookCollision(player.hook, mineral)) {
      mineral.locked = true;
      mineral.lockedBy = playerId;
      player.hook.grabbed = mineral;
      player.hook.state = 'returning';
      player.hook.returnSpeed = 3 / mineral.weight; // 重量影响返回速度
      
      io.emit('goldMinerGrab', {
        playerId,
        mineralId: mineral.id,
        mineralType: mineral.type,
        emoji: mineral.emoji,
      });
      return true;
    }
  }
  
  // 检查大奖碰撞
  for (const bonus of goldMinerState.bonuses) {
    if (!bonus.locked && checkHookCollision(player.hook, bonus)) {
      bonus.locked = true;
      bonus.lockedBy = playerId;
      player.hook.grabbed = bonus;
      player.hook.isBonus = true;
      player.hook.state = 'returning';
      player.hook.returnSpeed = 2 / bonus.weight;
      
      io.emit('goldMinerGrabBonus', {
        playerId,
        bonusId: bonus.id,
        bonusType: bonus.type,
        emoji: bonus.emoji,
        value: bonus.value,
      });
      return true;
    }
  }
  
  return false;
}

// 完成抓取，给金币
function completeGrab(io, playerId, player) {
  const grabbed = player.hook.grabbed;
  if (!grabbed) return;
  
  let value = grabbed.value;
  
  // 幸运骰子效果
  if (player.activeEffects?.lucky) {
    const multiplier = player.activeEffects.lucky;
    value = Math.floor(value * multiplier);
    delete player.activeEffects.lucky;
  }
  
  // 力量药水效果用完
  if (player.activeEffects?.power) {
    delete player.activeEffects.power;
  }
  
  player.gold += value;
  
  // 从列表中移除
  if (player.hook.isBonus) {
    goldMinerState.bonuses = goldMinerState.bonuses.filter(b => b.id !== grabbed.id);
  } else {
    goldMinerState.minerals = goldMinerState.minerals.filter(m => m.id !== grabbed.id);
  }
  
  io.emit('goldMinerCollect', {
    playerId,
    value,
    newTotal: player.gold,
    emoji: grabbed.emoji,
    isBonus: player.hook.isBonus,
  });
  
  // 重置钩子
  player.hook.grabbed = null;
  player.hook.isBonus = false;
  player.hook.state = 'swinging';
  player.hook.x = player.position.x;
  player.hook.y = player.position.y;
  
  // 广播排行榜更新
  broadcastRankings(io);
}

// 广播排行榜
function broadcastRankings(io) {
  const rankings = Array.from(goldMinerState.players.entries())
    .map(([id, p]) => ({ id, nickname: p.nickname, gold: p.gold, color: p.color }))
    .sort((a, b) => b.gold - a.gold)
    .slice(0, 10);
  
  io.emit('goldMinerRankings', { rankings });
}

// 处理单个钩子的抓取（多矿工版本）
function handleGrabForHook(io, playerId, player, hook) {
  // 1. 首先检查是否能抢夺其他玩家正在拉回的矿物
  for (const [otherPlayerId, otherPlayer] of goldMinerState.players) {
    if (otherPlayerId === playerId) continue; // 跳过自己
    
    // 检查其他玩家的所有钩子
    for (const otherHook of otherPlayer.hooks) {
      // 只能抢夺正在返回且有抓到东西的钩子
      if (otherHook.state === 'returning' && otherHook.grabbed) {
        const grabbed = otherHook.grabbed;
        // 检查我的钩子是否碰到了对方抓的矿物
        if (checkHookCollisionForHook(hook, grabbed)) {
          // 抢夺成功！从对方手里抢走
          const stolenItem = otherHook.grabbed;
          
          // 对方钩子变为空手返回（快速收回）
          otherHook.grabbed = null;
          otherHook.isBonus = false;
          otherHook.returnSpeed = 8; // 被抢夺后快速收回
          
          // 我的钩子抓住这个矿物
          hook.grabbed = stolenItem;
          hook.isBonus = stolenItem.isBonus || false;
          hook.state = 'returning';
          hook.returnSpeed = 3 / (stolenItem.weight || 1);
          
          // 更新矿物归属
          stolenItem.lockedBy = playerId;
          
          // 广播抢夺事件
          io.emit('goldMinerSteal', {
            thiefId: playerId,
            thiefName: player.nickname,
            victimId: otherPlayerId,
            victimName: otherPlayer.nickname,
            emoji: stolenItem.emoji,
            value: stolenItem.value,
          });
          
          console.log(`[GoldMiner] ${player.nickname} 从 ${otherPlayer.nickname} 手中抢走了 ${stolenItem.emoji}`);
          return true;
        }
      }
    }
  }
  
  // 2. 检查未被抓取的矿物
  for (const mineral of goldMinerState.minerals) {
    if (!mineral.locked && checkHookCollisionForHook(hook, mineral)) {
      mineral.locked = true;
      mineral.lockedBy = playerId;
      hook.grabbed = mineral;
      hook.isBonus = false;
      hook.state = 'returning';
      hook.returnSpeed = 3 / mineral.weight;
      
      io.emit('goldMinerGrab', {
        playerId,
        mineralId: mineral.id,
        mineralType: mineral.type,
        emoji: mineral.emoji,
        value: mineral.value,
      });
      return true;
    }
  }
  
  // 3. 检查流动大奖
  for (const bonus of goldMinerState.bonuses) {
    if (!bonus.locked && checkHookCollisionForHook(hook, bonus)) {
      bonus.locked = true;
      bonus.lockedBy = playerId;
      hook.grabbed = bonus;
      hook.isBonus = true;
      hook.state = 'returning';
      hook.returnSpeed = 2 / bonus.weight;
      
      io.emit('goldMinerGrabBonus', {
        playerId,
        bonusId: bonus.id,
        bonusType: bonus.type,
        emoji: bonus.emoji,
        value: bonus.value,
      });
      return true;
    }
  }
  
  return false;
}

// 检查钩子碰撞（多矿工版本）
function checkHookCollisionForHook(hook, target) {
  const dx = hook.x - target.x;
  const dy = hook.y - target.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  return distance < (target.size || 20) + 10;
}

// 完成抓取（多矿工版本）
function completeGrabForHook(io, playerId, player, hook) {
  const grabbed = hook.grabbed;
  if (!grabbed) return;
  
  let value = grabbed.value;
  
  // 检查是否是炸弹
  if (grabbed.type === 'bomb' && !player.activeEffects?.shield) {
    player.gold = Math.max(0, player.gold + value); // 炸弹是负值
    io.emit('goldMinerBombHit', { playerId, newGold: player.gold });
    goldMinerState.minerals = goldMinerState.minerals.filter(m => m.id !== grabbed.id);
    hook.grabbed = null;
    return;
  }
  
  // 幸运骰子效果
  if (player.activeEffects?.lucky) {
    const multiplier = player.activeEffects.lucky;
    value = Math.floor(value * multiplier);
    delete player.activeEffects.lucky;
  }
  
  player.gold += value;
  
  // 从列表中移除
  if (hook.isBonus) {
    goldMinerState.bonuses = goldMinerState.bonuses.filter(b => b.id !== grabbed.id);
  } else {
    goldMinerState.minerals = goldMinerState.minerals.filter(m => m.id !== grabbed.id);
  }
  
  io.emit('goldMinerCollect', {
    playerId,
    value,
    newTotal: player.gold,
    emoji: grabbed.emoji,
    isBonus: hook.isBonus,
  });
  
  hook.grabbed = null;
  hook.isBonus = false;
  
  broadcastRankings(io);
}

// 生成随机颜色
function randomColor() {
  const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9', '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FFD700'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// 创建模拟玩家
function createSimulatedPlayers(io, count) {
  // 先清除现有的模拟玩家
  const realPlayers = [];
  goldMinerState.players.forEach((player, id) => {
    if (!player.isSimulated) {
      realPlayers.push([id, player]);
    }
  });
  goldMinerState.players.clear();
  realPlayers.forEach(([id, player]) => {
    goldMinerState.players.set(id, player);
  });
  
  // 生成新的模拟玩家
  for (let i = 0; i < count; i++) {
    const simId = `sim_${i + 1}`;
    const playerIndex = goldMinerState.players.size;
    const totalPlayers = realPlayers.length + count;
    const position = calculatePlayerPosition(playerIndex, totalPlayers);
    
    const hooks = [{
      id: 0,
      x: position.x,
      y: position.y,
      angle: position.baseAngle,
      swingDirection: Math.random() > 0.5 ? 1 : -1,
      state: 'swinging',
      grabbed: null,
      isBonus: false,
      returnSpeed: 5,
      speed: 5,
      dx: 0,
      dy: 0,
    }];
    
    const simPlayer = {
      nickname: `玩家${i + 1}`,
      color: randomColor(),
      gold: 200,
      position,
      hookAngle: position.baseAngle,
      swingDirection: Math.random() > 0.5 ? 1 : -1,
      swingRange: 60,
      hooks,
      hook: hooks[0],
      items: [],
      activeEffects: {},
      isSimulated: true, // 标记为模拟玩家
      nextReleaseTime: Date.now() + Math.random() * 3000, // 随机释放时间
    };
    
    goldMinerState.players.set(simId, simPlayer);
  }
  
  // 重新分配所有玩家位置
  reassignPlayerPositions();
  
  // 广播玩家列表更新
  io.emit('goldMinerPlayerJoined', {
    allPlayers: Array.from(goldMinerState.players.entries()).map(([id, p]) => ({
      id,
      nickname: p.nickname,
      color: p.color,
      gold: p.gold,
      position: p.position,
      isSimulated: p.isSimulated || false,
    })),
  });
  
  console.log(`[GoldMiner] 创建了 ${count} 个模拟玩家，当前总玩家数: ${goldMinerState.players.size}`);
}

// 重置游戏
function resetGoldMinerGame() {
  goldMinerState.status = 'waiting';
  goldMinerState.players.clear();
  goldMinerState.minerals = [];
  goldMinerState.bonuses = [];
  goldMinerState.startTime = null;
  
  if (goldMinerTimer) {
    clearTimeout(goldMinerTimer);
    goldMinerTimer = null;
  }
  if (goldMinerUpdateTimer) {
    clearInterval(goldMinerUpdateTimer);
    goldMinerUpdateTimer = null;
  }
  if (bonusSpawnTimer) {
    clearTimeout(bonusSpawnTimer);
    bonusSpawnTimer = null;
  }
}

// 初始化Socket事件
function initGoldMinerSocket(io) {
  io.on('connection', (socket) => {
    // 获取游戏状态
    socket.on('goldMinerGetState', () => {
      socket.emit('goldMinerState', {
        status: goldMinerState.status,
        players: Array.from(goldMinerState.players.entries()).map(([id, p]) => ({
          id,
          nickname: p.nickname,
          color: p.color,
          gold: p.gold,
          position: p.position,
          hooks: p.hooks || [p.hook], // 支持多矿工
        })),
        minerals: goldMinerState.minerals,
        bonuses: goldMinerState.bonuses,
        duration: goldMinerState.duration,
        timeLeft: goldMinerState.startTime 
          ? Math.max(0, goldMinerState.duration - (Date.now() - goldMinerState.startTime) / 1000)
          : goldMinerState.duration,
        nextBonusIn: Math.max(0, (goldMinerState.nextBonusTime - Date.now()) / 1000),
        config: goldMinerConfig, // 返回当前配置
      });
    });
    
    // 更新游戏配置（无限制，完全自定义）
    socket.on('goldMinerUpdateConfig', (config) => {
      if (goldMinerState.status === 'playing') {
        socket.emit('goldMinerConfigError', '游戏进行中无法修改配置');
        return;
      }
      
      // 无限制，用户可以设置任意值
      if (config.duration !== undefined) {
        goldMinerConfig.duration = Math.max(1, config.duration);
        goldMinerState.duration = goldMinerConfig.duration;
      }
      if (config.simulatedPlayers !== undefined) {
        goldMinerConfig.simulatedPlayers = Math.max(0, config.simulatedPlayers);
        // 立即生成模拟玩家
        createSimulatedPlayers(io, goldMinerConfig.simulatedPlayers);
      }
      if (config.bonusInterval !== undefined) {
        goldMinerConfig.bonusInterval = Math.max(1, config.bonusInterval);
      }
      
      io.emit('goldMinerConfigUpdated', goldMinerConfig);
      console.log('[GoldMiner] 配置已更新:', goldMinerConfig);
    });
    
    // 玩家加入（支持中途加入）
    socket.on('goldMinerJoin', (data) => {
      const { nickname, color } = data;
      
      if (goldMinerState.status === 'ended') {
        socket.emit('goldMinerJoinError', '游戏已结束，请等待重置');
        return;
      }
      
      const isMidGame = goldMinerState.status === 'playing';
      
      // 计算位置：等待阶段用均匀分配，游戏中用间隙插入算法
      let position;
      if (isMidGame) {
        position = findBestMidGamePosition();
      } else {
        const playerIndex = goldMinerState.players.size;
        position = calculatePlayerPosition(playerIndex, playerIndex + 1);
      }
      
      // 创建钩子（每人1个钩子）
      const hooks = [{
        id: 0,
        x: position.x,
        y: position.y,
        angle: position.baseAngle,
        swingDirection: 1,
        state: 'swinging',
        grabbed: null,
        isBonus: false,
        returnSpeed: 5,
        speed: 5,
        dx: 0,
        dy: 0,
      }];
      
      const player = {
        nickname,
        color,
        gold: 200, // 初始金币
        position,
        hookAngle: position.baseAngle, // 保留兼容
        swingDirection: 1,
        swingRange: 60, // 摆动角度范围
        hooks, // 多矿工钩子数组
        hook: hooks[0], // 兼容旧代码
        items: [], // 已购买的道具
        activeEffects: {},
      };
      
      goldMinerState.players.set(socket.id, player);
      socket.goldMinerPlayer = true;
      
      // 等待阶段才重新分配所有玩家位置，游戏中不动已有玩家
      if (!isMidGame) {
        reassignPlayerPositions();
      }
      
      // 计算玩家编号（在大屏上的显示编号）
      const playerIds = Array.from(goldMinerState.players.keys());
      const playerNumber = playerIds.indexOf(socket.id) + 1;
      
      socket.emit('goldMinerJoinSuccess', { 
        playerId: socket.id,
        gold: player.gold,
        position: player.position,
        items: ITEM_TYPES,
        playerNumber, // 大屏编号
        gameStatus: goldMinerState.status, // 告知当前游戏状态
        timeLeft: goldMinerState.startTime 
          ? Math.max(0, goldMinerState.duration - (Date.now() - goldMinerState.startTime) / 1000)
          : goldMinerState.duration,
      });
      
      io.emit('goldMinerPlayerJoined', {
        id: socket.id,
        nickname,
        color,
        gold: player.gold,
        position: player.position,
        totalPlayers: goldMinerState.players.size,
        allPlayers: Array.from(goldMinerState.players.entries()).map(([id, p]) => ({
          id,
          nickname: p.nickname,
          color: p.color,
          gold: p.gold,
          position: p.position,
        })),
      });
      
      if (isMidGame) {
        console.log(`[GoldMiner] 玩家 ${nickname} 中途加入，位置: (${Math.round(position.x)}, ${Math.round(position.y)})`);
      }
    });
    
    // 开始游戏
    socket.on('goldMinerStart', () => {
      if (goldMinerState.players.size < 1) {
        socket.emit('goldMinerStartError', '至少需要1名玩家');
        return;
      }
      
      goldMinerState.status = 'playing';
      goldMinerState.startTime = Date.now();
      
      // 初始化矿物
      initMinerals();
      
      // 重置所有玩家
      goldMinerState.players.forEach(player => {
        player.gold = 200;
        player.items = [];
        player.activeEffects = {};
        // 重置所有钩子（添加安全检查）
        if (player.hooks && Array.isArray(player.hooks)) {
          player.hooks.forEach(hook => {
            if (!hook) return;
            hook.state = 'swinging';
            hook.grabbed = null;
            hook.x = player.position?.x || 600;
            hook.y = player.position?.y || 650;
            hook.angle = player.position?.baseAngle || 90;
          });
          player.hook = player.hooks[0];
        }
        // 重置模拟玩家的释放时间
        if (player.isSimulated) {
          player.nextReleaseTime = Date.now() + 1000 + Math.random() * 2000;
        }
      });
      
      io.emit('goldMinerStarted', {
        duration: goldMinerState.duration,
        minerals: goldMinerState.minerals,
        config: goldMinerConfig,
        players: Array.from(goldMinerState.players.entries()).map(([id, p]) => ({
          id,
          nickname: p.nickname,
          color: p.color,
          gold: p.gold,
          position: p.position,
          hooks: p.hooks,
        })),
      });
      
      // 安排第一个大奖
      scheduleNextBonus(io);
      
      // 游戏更新循环 (60fps)
      goldMinerUpdateTimer = setInterval(() => {
        updateGameState(io);
      }, 1000 / 60);
      
      // 游戏结束定时器
      goldMinerTimer = setTimeout(() => {
        endGoldMinerGame(io);
      }, goldMinerState.duration * 1000);
    });
    
    // 释放钩子（支持多矿工，hookIndex指定释放哪个钩子）
    socket.on('goldMinerRelease', (data) => {
      const hookIndex = data?.hookIndex || 0;
      const player = goldMinerState.players.get(socket.id);
      
      if (!player) {
        socket.emit('goldMinerReleaseError', '玩家不存在，请重新加入');
        return;
      }
      
      if (goldMinerState.status !== 'playing') {
        socket.emit('goldMinerReleaseError', '游戏未开始');
        return;
      }
      
      // 找到第一个可以释放的钩子（添加安全检查）
      if (!player.hooks || !Array.isArray(player.hooks) || player.hooks.length === 0) {
        socket.emit('goldMinerReleaseError', '钩子初始化失败');
        return;
      }
      
      let hook = player.hooks[hookIndex];
      if (!hook || hook.state !== 'swinging') {
        hook = player.hooks.find(h => h && h.state === 'swinging');
        if (!hook) return;
      }
      
      hook.state = 'extending';
      hook.speed = player.activeEffects?.lightning ? 10 : 5;
      
      // 计算钩子移动方向
      const angleRad = (hook.angle * Math.PI) / 180;
      hook.dx = Math.cos(angleRad);
      hook.dy = Math.sin(angleRad);
      
      // 兼容旧代码
      player.hook = hook;
      player.hookAngle = hook.angle;
    });
    
    // 使用道具
    socket.on('goldMinerUseItem', (data) => {
      const { itemType } = data;
      const player = goldMinerState.players.get(socket.id);
      if (!player || goldMinerState.status !== 'playing') return;
      
      const itemIndex = player.items.findIndex(i => i === itemType);
      if (itemIndex === -1) return;
      
      const itemConfig = ITEM_TYPES[itemType];
      
      // 移除道具
      player.items.splice(itemIndex, 1);
      
      // 应用效果
      switch (itemConfig.effect) {
        case 'speedBoost':
          player.activeEffects.power = true;
          player.hook.returnSpeed *= 1.5;
          break;
        case 'dropRock':
          if (player.hook.grabbed && player.hook.grabbed.type === 'rock') {
            // 丢弃石头
            player.hook.grabbed.locked = false;
            player.hook.grabbed.lockedBy = null;
            player.hook.grabbed = null;
            player.hook.state = 'swinging';
            player.hook.x = player.position.x;
            player.hook.y = player.position.y;
          }
          break;
        case 'magnetRange':
          player.activeEffects.magnet = itemConfig.multiplier;
          break;
        case 'hookSpeed':
          player.activeEffects.lightning = true;
          break;
        case 'stopSwing':
          player.activeEffects.aim = Date.now() + itemConfig.duration;
          break;
        case 'bombImmune':
          player.activeEffects.shield = true;
          break;
        case 'valueMultiplier':
          const range = itemConfig.range;
          player.activeEffects.lucky = range[0] + Math.random() * (range[1] - range[0]);
          break;
      }
      
      io.to(socket.id).emit('goldMinerItemUsed', { 
        itemType, 
        effect: itemConfig.effect,
        remainingItems: player.items,
      });
    });
    
    // 购买道具
    socket.on('goldMinerBuyItem', (data) => {
      const { itemType } = data;
      const player = goldMinerState.players.get(socket.id);
      if (!player) return;
      
      const itemConfig = ITEM_TYPES[itemType];
      if (!itemConfig) return;
      
      if (player.gold < itemConfig.price) {
        socket.emit('goldMinerBuyError', '金币不足');
        return;
      }
      
      if (player.items.length >= 3) {
        socket.emit('goldMinerBuyError', '道具栏已满（最多3个）');
        return;
      }
      
      player.gold -= itemConfig.price;
      player.items.push(itemType);
      
      socket.emit('goldMinerBuySuccess', {
        itemType,
        newGold: player.gold,
        items: player.items,
      });
      
      broadcastRankings(io);
    });
    
    // 手动刷新矿区产物
    socket.on('goldMinerRefreshMinerals', () => {
      if (goldMinerState.status !== 'playing') return;
      
      initMinerals();
      io.emit('goldMinerMineralsRefresh', { 
        round: goldMinerState.mineralRound,
        minerals: goldMinerState.minerals,
        manual: true,
      });
      console.log('[GoldMiner] 手动刷新矿区, 轮次:', goldMinerState.mineralRound);
    });
    
    // 重置游戏
    socket.on('goldMinerReset', () => {
      resetGoldMinerGame();
      io.emit('goldMinerGameReset');
    });
    
    // 断开连接
    socket.on('disconnect', () => {
      if (socket.goldMinerPlayer) {
        goldMinerState.players.delete(socket.id);
        reassignPlayerPositions();
        io.emit('goldMinerPlayerLeft', { 
          playerId: socket.id,
          allPlayers: Array.from(goldMinerState.players.entries()).map(([id, p]) => ({
            id,
            nickname: p.nickname,
            color: p.color,
            gold: p.gold,
            position: p.position,
          })),
        });
      }
    });
  });
}

// 游戏状态更新
function updateGameState(io) {
  if (goldMinerState.status !== 'playing') return;
  
  const area = goldMinerState.mineArea;
  
  // 更新流动大奖
  updateBonuses();
  
  // 更新每个玩家的所有钩子
  goldMinerState.players.forEach((player, playerId) => {
    // 模拟玩家自动释放钩子
    if (player.isSimulated && Date.now() > player.nextReleaseTime) {
      const availableHook = player.hooks.find(h => h.state === 'swinging');
      if (availableHook) {
        availableHook.state = 'extending';
        availableHook.speed = 5;
        const angleRad = (availableHook.angle * Math.PI) / 180;
        availableHook.dx = Math.cos(angleRad);
        availableHook.dy = Math.sin(angleRad);
        // 设置下次释放时间（1-4秒随机）
        player.nextReleaseTime = Date.now() + 1000 + Math.random() * 3000;
      }
    }
    
    // 遍历所有钩子（添加安全检查）
    if (!player.hooks || !Array.isArray(player.hooks)) return;
    
    player.hooks.forEach((hook, hookIndex) => {
      if (!hook) return;
      
      if (hook.state === 'swinging') {
        // 钩子摆动
        if (!player.activeEffects?.aim || Date.now() > player.activeEffects.aim) {
          hook.angle = (hook.angle || player.position?.baseAngle || 90) + (hook.swingDirection || 1) * 1.5;
          
          // 计算摆动范围（多钩子时稍微错开）
          const angleOffset = hookIndex * 15;
          const baseAngle = player.position?.baseAngle || 90;
          const swingRange = player.swingRange || 60;
          const minAngle = baseAngle - swingRange + angleOffset;
          const maxAngle = baseAngle + swingRange + angleOffset;
          
          if (hook.angle >= maxAngle) {
            hook.angle = maxAngle;
            hook.swingDirection = -1;
          } else if (hook.angle <= minAngle) {
            hook.angle = minAngle;
            hook.swingDirection = 1;
          }
        }
        
        // 更新钩子位置到玩家位置
        hook.x = player.position?.x || 600;
        hook.y = player.position?.y || 650;
        
      } else if (hook.state === 'extending') {
        // 钩子延伸
        hook.x += hook.dx * hook.speed;
        hook.y += hook.dy * hook.speed;
        
        // 检查是否抓到东西
        if (!handleGrabForHook(io, playerId, player, hook)) {
          // 检查是否超出边界
          const boundaryMargin = 80;
          if (hook.x < -boundaryMargin || hook.x > area.width + boundaryMargin || 
              hook.y < -boundaryMargin || hook.y > area.height + boundaryMargin) {
            hook.state = 'returning';
            hook.returnSpeed = 5;
          }
        }
        
      } else if (hook.state === 'returning') {
        // 钩子返回
        const posX = player.position?.x || 600;
        const posY = player.position?.y || 650;
        const dx = posX - hook.x;
        const dy = posY - hook.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        let speed = hook.returnSpeed;
        if (player.activeEffects?.power) {
          speed *= 1.5;
        }
        
        if (distance < speed) {
          // 到达玩家位置
          if (hook.grabbed) {
            completeGrabForHook(io, playerId, player, hook);
          }
          hook.state = 'swinging';
          hook.x = posX;
          hook.y = posY;
          hook.grabbed = null;
        } else {
          hook.x += (dx / distance) * speed;
          hook.y += (dy / distance) * speed;
          if (hook.grabbed) {
            hook.grabbed.x = hook.x;
            hook.grabbed.y = hook.y;
          }
        }
      }
    });
    
    // 兼容旧代码：更新player.hook为第一个钩子
    if (player.hooks && player.hooks[0]) {
      player.hook = player.hooks[0];
      player.hookAngle = player.hooks[0].angle || player.position?.baseAngle || 90;
    }
  });
  
  // 检查矿物是否全部被收集完，如果是则刷新
  if (goldMinerState.minerals.length === 0) {
    initMinerals();
    io.emit('goldMinerMineralsRefresh', { 
      round: goldMinerState.mineralRound,
      minerals: goldMinerState.minerals 
    });
    console.log(`[GoldMiner] 矿物刷新，第${goldMinerState.mineralRound}轮，共${goldMinerState.minerals.length}个`);
  }
  
  // 广播游戏状态 (稳定30fps广播)
  broadcastCounter++;
  if (broadcastCounter % 2 === 0) {
    io.emit('goldMinerUpdate', {
      players: Array.from(goldMinerState.players.entries()).map(([id, p]) => {
        const hooks = p.hooks || [];
        const hook = p.hook || hooks[0] || { x: 0, y: 0, state: 'swinging', grabbed: null };
        return {
          id,
          nickname: p.nickname,
          color: p.color,
          gold: p.gold,
          position: p.position,
          hookAngle: p.hookAngle,
          hooks: hooks.map(h => ({
            id: h.id,
            x: h.x,
            y: h.y,
            angle: h.angle,
            state: h.state,
            grabbed: h.grabbed ? { 
              id: h.grabbed.id, 
              emoji: h.grabbed.emoji,
              type: h.grabbed.type,
            } : null,
          })),
          hook: {
            x: hook.x,
            y: hook.y,
            state: hook.state,
            grabbed: hook.grabbed ? { 
              id: hook.grabbed.id, 
              emoji: hook.grabbed.emoji,
              type: hook.grabbed.type,
            } : null,
          },
        };
      }),
      minerals: goldMinerState.minerals.filter(m => !m.locked).map(m => ({
        id: m.id,
        type: m.type,
        x: m.x,
        y: m.y,
        emoji: m.emoji,
        size: m.size,
        value: m.value,
      })),
      bonuses: goldMinerState.bonuses.map(b => ({
        id: b.id,
        type: b.type,
        x: b.x,
        y: b.y,
        emoji: b.emoji,
        value: b.value,
        locked: b.locked,
      })),
      timeLeft: Math.max(0, goldMinerState.duration - (Date.now() - goldMinerState.startTime) / 1000),
      nextBonusIn: Math.max(0, (goldMinerState.nextBonusTime - Date.now()) / 1000),
      mineralRound: goldMinerState.mineralRound,
    });
  }
}

// 结束游戏
function endGoldMinerGame(io) {
  goldMinerState.status = 'ended';
  
  if (goldMinerUpdateTimer) {
    clearInterval(goldMinerUpdateTimer);
    goldMinerUpdateTimer = null;
  }
  if (bonusSpawnTimer) {
    clearTimeout(bonusSpawnTimer);
    bonusSpawnTimer = null;
  }
  
  // 计算最终排名
  const rankings = Array.from(goldMinerState.players.entries())
    .map(([id, p]) => ({ id, nickname: p.nickname, gold: p.gold, color: p.color }))
    .sort((a, b) => b.gold - a.gold);
  
  io.emit('goldMinerEnded', { rankings });
}

module.exports = {
  initGoldMinerSocket,
  resetGoldMinerGame,
  goldMinerState,
  ITEM_TYPES,
  MINERAL_TYPES,
  BONUS_TYPES,
};
