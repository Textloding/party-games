import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import socket from '../../socket';

// 矿区配置 - 增加边距容纳玩家（玩家在矿区外部50像素+头像半径25像素）
const MINE_AREA = { width: 1200, height: 600 };
const CANVAS_PADDING = 100; // 边距，用于显示矿区外部的玩家
const CANVAS_SIZE = { 
  width: MINE_AREA.width + CANVAS_PADDING * 2, 
  height: MINE_AREA.height + CANVAS_PADDING * 2 
};

// 颜色配置
const COLORS = {
  background: '#2D1B0E',
  mineArea: '#1a0f08',
  grid: 'rgba(255,215,0,0.05)',
};

export default function GoldMinerGame() {
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const lastRenderTime = useRef(0); // 节流控制
  
  const [gameState, setGameState] = useState({
    status: 'waiting',
    players: [],
    minerals: [],
    bonuses: [],
    timeLeft: 180,
    nextBonusIn: 30,
  });
  
  const [rankings, setRankings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [grabFeed, setGrabFeed] = useState([]); // 抓取滚动播报
  const [stealFeed, setStealFeed] = useState([]); // 抢夺滚动播报
  const [showResult, setShowResult] = useState(false);
  const [finalRankings, setFinalRankings] = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [qrCode, setQrCode] = useState('');
  const [gameConfig, setGameConfig] = useState({
    duration: 180,
    minersPerPlayer: 1,
    bonusInterval: 30,
  });

  // 添加通知
  const addNotification = useCallback((message, type = 'info') => {
    const id = Date.now();
    setNotifications(prev => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 2000);
  }, []);
  
  // 添加抓取播报（50人场景优化）
  const addGrabFeed = useCallback((playerName, playerColor, emoji, value) => {
    const id = Date.now() + Math.random();
    setGrabFeed(prev => [...prev.slice(-9), { id, playerName, playerColor, emoji, value }]);
    setTimeout(() => {
      setGrabFeed(prev => prev.filter(f => f.id !== id));
    }, 6000);
  }, []);
  
  // 添加抢夺播报
  const addStealFeed = useCallback((thiefName, victimName, emoji, value) => {
    const id = Date.now() + Math.random();
    setStealFeed(prev => [...prev.slice(-4), { id, thiefName, victimName, emoji, value }]);
    setTimeout(() => {
      setStealFeed(prev => prev.filter(f => f.id !== id));
    }, 8000);
  }, []);

  useEffect(() => {
    // 获取二维码
    fetch('/api/goldminer-qrcode')
      .then(res => res.json())
      .then(data => setQrCode(data.qrcode))
      .catch(err => console.error('获取二维码失败:', err));

    // 获取游戏状态
    socket.emit('goldMinerGetState');

    socket.on('goldMinerState', (data) => {
      if (data.status === 'waiting') {
        navigate('/gold-miner');
        return;
      }
      setGameState(prev => ({ ...prev, ...data }));
      if (data.config) {
        setGameConfig(data.config);
      }
    });

    socket.on('goldMinerStarted', (data) => {
      setGameState(prev => ({
        ...prev,
        status: 'playing',
        minerals: data.minerals,
        players: data.players,
      }));
      if (data.config) {
        setGameConfig(data.config);
      }
      addNotification('🎮 游戏开始！', 'success');
    });
    
    socket.on('goldMinerConfigUpdated', (config) => {
      setGameConfig(config);
      addNotification('⚙️ 游戏配置已更新', 'info');
    });

    socket.on('goldMinerUpdate', (data) => {
      setGameState(prev => ({
        ...prev,
        players: data.players,
        minerals: data.minerals || prev.minerals,
        bonuses: data.bonuses,
        timeLeft: data.timeLeft,
        nextBonusIn: data.nextBonusIn,
        mineralRound: data.mineralRound || prev.mineralRound,
      }));
      
      // 更新排行榜
      if (data.players) {
        const sorted = [...data.players].sort((a, b) => b.gold - a.gold);
        setRankings(sorted.slice(0, 10));
      }
    });
    
    socket.on('goldMinerMineralsRefresh', (data) => {
      setGameState(prev => ({
        ...prev,
        minerals: data.minerals,
      }));
      addNotification(`🔄 第 ${data.round} 轮矿物刷新！`, 'info');
    });

    socket.on('goldMinerRankings', (data) => {
      setRankings(data.rankings);
    });

    socket.on('goldMinerGrab', (data) => {
      // 抓取播报 - 显示玩家抓了什么
      const player = gameState.players.find(p => p.id === data.playerId);
      if (player) {
        addGrabFeed(player.nickname, player.color, data.emoji, data.value || 0);
      }
    });

    socket.on('goldMinerGrabBonus', (data) => {
      // 大奖播报 - 特殊通知
      const player = gameState.players.find(p => p.id === data.playerId);
      addNotification(`🌟 ${player?.nickname || '玩家'} 抓住大奖 ${data.emoji} +${data.value}`, 'success');
      if (player) {
        addGrabFeed(player.nickname, player.color, data.emoji, data.value);
      }
    });

    socket.on('goldMinerCollect', (data) => {
      // 收集完成不再单独通知
    });

    socket.on('goldMinerBonusSpawn', (data) => {
      addNotification(`⚠️ ${data.bonus.name} ${data.bonus.emoji} 即将从${data.bonus.fromLeft ? '左' : '右'}侧出现！价值 ${data.bonus.value}`, 'warning');
    });

    socket.on('goldMinerBombHit', (data) => {
      addNotification(`💥 ${getPlayerName(data.playerId)} 被炸弹炸了！`, 'error');
    });
    
    // 抢夺事件
    socket.on('goldMinerSteal', (data) => {
      // 添加到抢夺播报区域
      addStealFeed(data.thiefName, data.victimName, data.emoji, data.value);
    });

    socket.on('goldMinerEnded', (data) => {
      setFinalRankings(data.rankings);
      setShowResult(true);
    });

    socket.on('goldMinerGameReset', () => {
      navigate('/gold-miner');
    });

    return () => {
      socket.off('goldMinerState');
      socket.off('goldMinerStarted');
      socket.off('goldMinerConfigUpdated');
      socket.off('goldMinerUpdate');
      socket.off('goldMinerMineralsRefresh');
      socket.off('goldMinerRankings');
      socket.off('goldMinerGrab');
      socket.off('goldMinerGrabBonus');
      socket.off('goldMinerCollect');
      socket.off('goldMinerBonusSpawn');
      socket.off('goldMinerBombHit');
      socket.off('goldMinerSteal');
      socket.off('goldMinerEnded');
      socket.off('goldMinerGameReset');
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [navigate, addNotification, addGrabFeed, addStealFeed, gameState.players]);

  // 获取玩家名称
  const getPlayerName = (playerId) => {
    const player = gameState.players.find(p => p.id === playerId);
    return player?.nickname || '玩家';
  };

  // Canvas 渲染 - 独立于React状态更新
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const scale = window.devicePixelRatio || 1;
    
    // 设置画布尺寸（包含边距）
    canvas.width = CANVAS_SIZE.width * scale;
    canvas.height = CANVAS_SIZE.height * scale;
    canvas.style.width = `${CANVAS_SIZE.width}px`;
    canvas.style.height = `${CANVAS_SIZE.height}px`;
    ctx.scale(scale, scale);

    const render = (timestamp) => {
      // 节流控制 - 限制最60fps
      if (timestamp - lastRenderTime.current < 16) {
        animationRef.current = requestAnimationFrame(render);
        return;
      }
      lastRenderTime.current = timestamp;
      
      // 清空整个画布（包括边距区域）
      ctx.fillStyle = '#1a0a05';
      ctx.fillRect(0, 0, CANVAS_SIZE.width, CANVAS_SIZE.height);
      
      // 绘制矿区背景
      ctx.fillStyle = COLORS.mineArea;
      ctx.fillRect(CANVAS_PADDING, CANVAS_PADDING, MINE_AREA.width, MINE_AREA.height);

      // 绘制网格背景（在矿区内）
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      for (let x = CANVAS_PADDING; x < MINE_AREA.width + CANVAS_PADDING; x += 50) {
        ctx.beginPath();
        ctx.moveTo(x, CANVAS_PADDING);
        ctx.lineTo(x, MINE_AREA.height + CANVAS_PADDING);
        ctx.stroke();
      }
      for (let y = CANVAS_PADDING; y < MINE_AREA.height + CANVAS_PADDING; y += 50) {
        ctx.beginPath();
        ctx.moveTo(CANVAS_PADDING, y);
        ctx.lineTo(MINE_AREA.width + CANVAS_PADDING, y);
        ctx.stroke();
      }
      
      // 绘制矿区边框
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 2;
      ctx.strokeRect(CANVAS_PADDING, CANVAS_PADDING, MINE_AREA.width, MINE_AREA.height);

      // 绘制矿物（加上边距偏移）
      gameState.minerals.forEach(mineral => {
        if (!mineral.locked) {
          ctx.font = `${mineral.size}px Arial`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(mineral.emoji, mineral.x + CANVAS_PADDING, mineral.y + CANVAS_PADDING);
        }
      });

      // 绘制流动大奖（加上边距偏移）
      gameState.bonuses.forEach(bonus => {
        if (!bonus.locked) {
          const bx = bonus.x + CANVAS_PADDING;
          const by = bonus.y + CANVAS_PADDING;
          // 发光效果
          ctx.shadowColor = '#FFD700';
          ctx.shadowBlur = 20;
          ctx.font = `${bonus.size || 50}px Arial`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(bonus.emoji, bx, by);
          ctx.shadowBlur = 0;
          
          // 价值标签
          ctx.font = '14px Arial';
          ctx.fillStyle = '#FFD700';
          ctx.fillText(`${bonus.value}`, bx, by + 35);
        }
      });

      // 绘制玩家和钩子（所有坐标加上CANVAS_PADDING偏移）
      const players = gameState.players || [];
      players.forEach((player, index) => {
        const rawPos = player.position || calculatePlayerPosition(index, players.length);
        // 加上边距偏移
        const pos = { x: rawPos.x + CANVAS_PADDING, y: rawPos.y + CANVAS_PADDING };
        
        // 获取所有钩子（支持多矿工）
        const hooks = player.hooks || [player.hook];
        
        // 绘制所有钩子
        hooks.forEach((hook, hookIndex) => {
          if (!hook) return;
          
          if (hook.state === 'extending' || hook.state === 'returning') {
            // 钩子在延伸或返回中
            const hookX = hook.x + CANVAS_PADDING;
            const hookY = hook.y + CANVAS_PADDING;
            
            ctx.strokeStyle = player.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.lineTo(hookX, hookY);
            ctx.stroke();

            // 绘制钩子头
            ctx.fillStyle = '#8B4513';
            ctx.beginPath();
            ctx.arc(hookX, hookY, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#5D3A1A';
            ctx.lineWidth = 2;
            ctx.stroke();

            // 绘制抓住的物品
            if (hook.grabbed) {
              ctx.font = '28px Arial';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(hook.grabbed.emoji, hookX, hookY);
            }
          } else {
            // 摆动中 - 绘制钩子方向指示
            const angle = hook.angle !== undefined ? hook.angle : player.hookAngle;
            const angleRad = (angle * Math.PI) / 180;
            const lineLength = 50;
            const endX = pos.x + Math.cos(angleRad) * lineLength;
            const endY = pos.y + Math.sin(angleRad) * lineLength;

            ctx.strokeStyle = player.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(pos.x, pos.y);
            ctx.lineTo(endX, endY);
            ctx.stroke();

            // 钩子头
            ctx.fillStyle = '#8B4513';
            ctx.beginPath();
            ctx.arc(endX, endY, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // 绘制玩家头像（放大）
        ctx.fillStyle = player.color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFF';
        ctx.lineWidth = 3;
        ctx.stroke();

        // 玩家序号
        ctx.fillStyle = '#FFF';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(index + 1, pos.x, pos.y);

        // 玩家昵称（放大，更明显）
        ctx.font = 'bold 12px Arial';
        ctx.fillStyle = '#FFD700';
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 3;
        const nameY = rawPos.y < MINE_AREA.height / 2 ? pos.y + 35 : pos.y - 35;
        ctx.strokeText(player.nickname?.slice(0, 8) || '', pos.x, nameY);
        ctx.fillText(player.nickname?.slice(0, 8) || '', pos.x, nameY);
      });

      animationRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [gameState]); // 依赖gameState保证动画更新

  // 计算玩家位置（与服务端同步 - 玩家在矿区外部边缘）
  const calculatePlayerPosition = (playerIndex, totalPlayers) => {
    const outerOffset = 50;
    const margin = 100;
    
    // 少于等于12人时都在底部外侧
    if (totalPlayers <= 12) {
      const spacing = (MINE_AREA.width - 2 * margin) / Math.max(1, totalPlayers - 1);
      const x = totalPlayers === 1 ? MINE_AREA.width / 2 : margin + playerIndex * spacing;
      return { x, y: MINE_AREA.height + outerOffset };
    }
    
    const perSide = Math.ceil(totalPlayers / 4);
    const side = Math.floor(playerIndex / perSide);
    const indexInSide = playerIndex % perSide;
    const ratio = (indexInSide + 0.5) / Math.max(1, perSide);

    let x, y;
    switch (side) {
      case 0: // 底部外侧
        x = margin + ratio * (MINE_AREA.width - 2 * margin);
        y = MINE_AREA.height + outerOffset;
        break;
      case 1: // 左侧外侧
        x = -outerOffset;
        y = margin + ratio * (MINE_AREA.height - 2 * margin);
        break;
      case 2: // 顶部外侧
        x = margin + ratio * (MINE_AREA.width - 2 * margin);
        y = -outerOffset;
        break;
      case 3: // 右侧外侧
        x = MINE_AREA.width + outerOffset;
        y = margin + ratio * (MINE_AREA.height - 2 * margin);
        break;
      default:
        x = margin + (playerIndex * 50) % (MINE_AREA.width - 2 * margin);
        y = MINE_AREA.height + outerOffset;
    }
    return { x, y };
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleReset = () => {
    socket.emit('goldMinerReset');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-900 via-yellow-900 to-amber-950 text-white overflow-hidden">
      {/* 顶部信息栏 */}
      <div className="bg-black/30 backdrop-blur-sm border-b border-yellow-500/30">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <h1 className="text-2xl font-bold text-yellow-400">⛏️ 黄金矿工大作战</h1>
            <div className="text-lg">
              👥 <span className="text-yellow-300">{gameState.players.length}</span> 名矿工
            </div>
          </div>
          
          <div className="flex items-center gap-6">
            <div className="text-center">
              <div className="text-xs text-yellow-200">剩余时间</div>
              <div className="text-3xl font-bold text-yellow-400">
                ⏱️ {formatTime(gameState.timeLeft)}
              </div>
            </div>
            
            <div className="text-center">
              <div className="text-xs text-yellow-200">下一个大奖</div>
              <div className="text-xl font-bold text-orange-400">
                🌟 {Math.floor(gameState.nextBonusIn)}s
              </div>
            </div>

            <button
              onClick={() => socket.emit('goldMinerRefreshMinerals')}
              className="bg-blue-500/50 hover:bg-blue-500 px-4 py-2 rounded-lg text-sm"
            >
              🔄 刷新矿区
            </button>
            
            <button
              onClick={() => setShowSettings(true)}
              className="bg-purple-500/50 hover:bg-purple-500 px-4 py-2 rounded-lg text-sm"
            >
              ⚙️ 设置
            </button>
            
            <button
              onClick={handleReset}
              className="bg-red-500/50 hover:bg-red-500 px-4 py-2 rounded-lg text-sm"
            >
              重置游戏
            </button>
          </div>
        </div>
      </div>

      <div className="flex h-[calc(100vh-80px)]">
        {/* 左侧信息面板 */}
        <div className="w-64 bg-black/40 p-3 space-y-3 overflow-y-auto">
          {/* 排行榜 */}
          <div className="bg-black/30 rounded-lg p-3">
            <h2 className="text-sm font-bold text-yellow-400 mb-2">🏆 实时排行</h2>
            <div className="space-y-1">
              {rankings.slice(0, 8).map((player, index) => (
                <div
                  key={player.id}
                  className={`flex items-center gap-1.5 p-1.5 rounded text-xs ${
                    index === 0 ? 'bg-yellow-500/30' :
                    index === 1 ? 'bg-gray-400/30' :
                    index === 2 ? 'bg-orange-600/30' :
                    'bg-white/5'
                  }`}
                >
                  <span className="w-5 text-center font-bold">
                    {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1}
                  </span>
                  <div
                    className="w-4 h-4 rounded-full flex-shrink-0"
                    style={{ backgroundColor: player.color }}
                  />
                  <span className="flex-1 truncate">{player.nickname}</span>
                  <span className="text-yellow-400 font-bold">{player.gold}</span>
                </div>
              ))}
            </div>
          </div>

          {/* 流动大奖 */}
          <div className="bg-black/30 rounded-lg p-3">
            <h2 className="text-sm font-bold text-orange-400 mb-2">🌟 流动大奖</h2>
            <div className="flex items-center gap-2">
              <div className="text-3xl">
                {gameState.bonuses.length > 0 ? gameState.bonuses[0].emoji : '❓'}
              </div>
              <div className="text-xs text-yellow-200">
                {gameState.bonuses.length > 0 
                  ? `${gameState.bonuses.length}个大奖` 
                  : `${Math.floor(gameState.nextBonusIn)}s后`
                }
              </div>
            </div>
          </div>

          {/* 道具商店 */}
          <div className="bg-black/30 rounded-lg p-3">
            <h2 className="text-sm font-bold text-green-400 mb-2">🛒 道具价格</h2>
            <div className="grid grid-cols-3 gap-1 text-xs">
              {[
                { emoji: '💪', price: 100 },
                { emoji: '💣', price: 150 },
                { emoji: '🧲', price: 200 },
                { emoji: '⚡', price: 250 },
                { emoji: '🎯', price: 300 },
                { emoji: '🎰', price: 500 },
              ].map((item, i) => (
                <div key={i} className="bg-white/10 rounded p-1 text-center">
                  <div className="text-lg">{item.emoji}</div>
                  <div className="text-yellow-400 text-xs">{item.price}</div>
                </div>
              ))}
            </div>
            <p className="text-xs text-yellow-200/50 mt-2 text-center">手机端购买</p>
          </div>

          {/* 操作提示 */}
          <div className="bg-black/30 rounded-lg p-3">
            <h2 className="text-sm font-bold text-blue-400 mb-2">📱 操作说明</h2>
            <ul className="text-xs space-y-1 text-yellow-200/80">
              <li>• 手机点击释放钩子</li>
              <li>• 购买道具增强能力</li>
              <li>• 抢夺大奖得高分</li>
              <li>• 矿物抓完自动刷新</li>
            </ul>
          </div>

          {/* 矿物剩余 */}
          <div className="bg-black/30 rounded-lg p-3">
            <h2 className="text-sm font-bold text-purple-400 mb-2">⛏️ 矿物状态</h2>
            <div className="text-xs text-yellow-200">
              <div>剩余: <span className="text-yellow-400 font-bold">{gameState.minerals?.length || 0}</span> 个</div>
              <div>轮次: <span className="text-yellow-400 font-bold">{gameState.mineralRound || 1}</span></div>
            </div>
          </div>

          {/* 扫码加入 */}
          <div className="bg-black/30 rounded-lg p-3 text-center">
            <h2 className="text-sm font-bold text-cyan-400 mb-2">📱 扫码加入</h2>
            {qrCode ? (
              <img src={qrCode} alt="QR Code" className="w-28 h-28 mx-auto bg-white p-1.5 rounded-lg" />
            ) : (
              <div className="w-28 h-28 mx-auto bg-white/10 rounded-lg animate-pulse" />
            )}
            <p className="text-[10px] text-yellow-200/50 mt-1">游戏中可随时加入</p>
          </div>
        </div>

        {/* 中央游戏区域 */}
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="relative bg-black/30 rounded-xl p-2">
            <canvas
              ref={canvasRef}
              className="rounded-lg shadow-2xl shadow-yellow-500/20"
              style={{
                width: CANVAS_SIZE.width,
                height: CANVAS_SIZE.height,
                display: 'block',
              }}
            />
          </div>
        </div>
        
        {/* 右侧播报区域 */}
        <div className="w-56 bg-black/40 p-2 overflow-hidden flex flex-col">
          {/* 上部分：实时抓取 */}
          <div className="flex-1 min-h-0">
            <h2 className="text-xs font-bold text-cyan-400 mb-1 px-1">⛏️ 实时抓取</h2>
            <div className="space-y-1 overflow-y-auto" style={{ maxHeight: '45vh' }}>
              <AnimatePresence mode="popLayout">
                {grabFeed.map(feed => (
                  <motion.div
                    key={feed.id}
                    initial={{ opacity: 0, x: 50, scale: 0.8 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: -50, scale: 0.8 }}
                    transition={{ duration: 0.2 }}
                    className="flex items-center gap-1.5 bg-black/30 rounded px-2 py-1 text-xs"
                  >
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: feed.playerColor }}
                    />
                    <span className="truncate flex-1 text-white/80">{feed.playerName}</span>
                    <span className="text-lg">{feed.emoji}</span>
                    {feed.value > 0 && (
                      <span className="text-yellow-400 font-bold">+{feed.value}</span>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
              {grabFeed.length === 0 && (
                <div className="text-center text-white/30 text-xs py-2">
                  等待玩家抓取...
                </div>
              )}
            </div>
          </div>
          
          {/* 下部分：抢夺记录 */}
          <div className="mt-2 border-t border-white/10 pt-2">
            <h2 className="text-xs font-bold text-orange-400 mb-1 px-1">🏴‍☠️ 抢夺记录</h2>
            <div className="space-y-1 overflow-y-auto" style={{ maxHeight: '25vh' }}>
              <AnimatePresence mode="popLayout">
                {stealFeed.map(feed => (
                  <motion.div
                    key={feed.id}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    transition={{ duration: 0.2 }}
                    className="bg-orange-900/40 rounded px-2 py-1 text-xs border border-orange-500/30"
                  >
                    <div className="flex items-center gap-1">
                      <span className="text-orange-300 font-bold truncate">{feed.thiefName}</span>
                      <span className="text-white/50">抢</span>
                      <span className="text-red-300 truncate">{feed.victimName}</span>
                    </div>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-lg">{feed.emoji}</span>
                      <span className="text-yellow-400 font-bold">+{feed.value}</span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {stealFeed.length === 0 && (
                <div className="text-center text-white/30 text-xs py-2">
                  暂无抢夺...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 通知消息 */}
      <div className="fixed top-20 left-1/2 transform -translate-x-1/2 z-50 space-y-2">
        <AnimatePresence>
          {notifications.map(notif => (
            <motion.div
              key={notif.id}
              initial={{ opacity: 0, y: -20, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className={`px-6 py-3 rounded-full font-bold shadow-lg ${
                notif.type === 'success' ? 'bg-green-500' :
                notif.type === 'warning' ? 'bg-orange-500' :
                notif.type === 'error' ? 'bg-red-500' :
                'bg-blue-500'
              }`}
            >
              {notif.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* 游戏结果弹窗 */}
      <AnimatePresence>
        {showResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center"
          >
            <motion.div
              initial={{ scale: 0.5, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-gradient-to-b from-amber-800 to-amber-950 rounded-3xl p-8 max-w-lg w-full mx-4 shadow-2xl"
            >
              <h2 className="text-4xl font-bold text-center text-yellow-400 mb-6">
                🏆 游戏结束
              </h2>
              
              <div className="space-y-3 mb-6">
                {finalRankings.slice(0, 10).map((player, index) => (
                  <motion.div
                    key={player.id}
                    initial={{ x: -50, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ delay: index * 0.1 }}
                    className={`flex items-center gap-3 p-3 rounded-xl ${
                      index === 0 ? 'bg-yellow-500/40 scale-105' :
                      index === 1 ? 'bg-gray-400/30' :
                      index === 2 ? 'bg-orange-600/30' :
                      'bg-white/10'
                    }`}
                  >
                    <span className="text-3xl w-12 text-center">
                      {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
                    </span>
                    <div
                      className="w-10 h-10 rounded-full"
                      style={{ backgroundColor: player.color }}
                    />
                    <span className="flex-1 font-bold">{player.nickname}</span>
                    <span className="text-2xl font-bold text-yellow-400">
                      💰 {player.gold}
                    </span>
                  </motion.div>
                ))}
              </div>

              <button
                onClick={handleReset}
                className="w-full py-4 bg-gradient-to-r from-yellow-500 to-orange-500 text-black font-bold text-xl rounded-xl hover:from-yellow-400 hover:to-orange-400"
              >
                再来一局
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 设置弹窗 */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => setShowSettings(false)}
          >
            <motion.div
              initial={{ scale: 0.5, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.5, y: 50 }}
              onClick={e => e.stopPropagation()}
              className="bg-gradient-to-b from-gray-800 to-gray-900 rounded-2xl p-6 w-96 shadow-2xl"
            >
              <h2 className="text-2xl font-bold text-center text-purple-400 mb-6">
                ⚙️ 游戏设置
              </h2>
              
              <div className="space-y-5">
                {/* 游戏时长 */}
                <div>
                  <label className="block text-sm text-gray-300 mb-2">
                    游戏时长: <span className="text-yellow-400 font-bold">{gameConfig.duration}</span> 秒
                  </label>
                  <input
                    type="range"
                    min="30"
                    max="600"
                    step="30"
                    value={gameConfig.duration}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, duration: parseInt(e.target.value) }))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-yellow-500"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>30秒</span>
                    <span>5分钟</span>
                    <span>10分钟</span>
                  </div>
                </div>

                {/* 矿工数量 */}
                <div>
                  <label className="block text-sm text-gray-300 mb-2">
                    每人矿工数量: <span className="text-yellow-400 font-bold">{gameConfig.minersPerPlayer}</span> 个
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 3].map(num => (
                      <button
                        key={num}
                        onClick={() => setGameConfig(prev => ({ ...prev, minersPerPlayer: num }))}
                        className={`flex-1 py-3 rounded-lg font-bold text-lg transition-all ${
                          gameConfig.minersPerPlayer === num
                            ? 'bg-yellow-500 text-black'
                            : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 大奖刷新间隔 */}
                <div>
                  <label className="block text-sm text-gray-300 mb-2">
                    大奖刷新间隔: <span className="text-yellow-400 font-bold">{gameConfig.bonusInterval}</span> 秒
                  </label>
                  <input
                    type="range"
                    min="10"
                    max="120"
                    step="5"
                    value={gameConfig.bonusInterval}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, bonusInterval: parseInt(e.target.value) }))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>10秒</span>
                    <span>1分钟</span>
                    <span>2分钟</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowSettings(false)}
                  className="flex-1 py-3 bg-gray-700 text-gray-300 rounded-lg font-bold hover:bg-gray-600"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    socket.emit('goldMinerUpdateConfig', gameConfig);
                    setShowSettings(false);
                  }}
                  className="flex-1 py-3 bg-purple-500 text-white rounded-lg font-bold hover:bg-purple-400"
                >
                  保存设置
                </button>
              </div>
              
              <p className="text-xs text-gray-500 text-center mt-4">
                注意：设置仅在游戏未开始时生效
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
