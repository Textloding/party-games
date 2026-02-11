import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import socket from '../../socket';

// 道具配置
const ITEMS = {
  power: { price: 100, name: '力量药水', emoji: '💪', desc: '收回速度+50%' },
  dynamite: { price: 150, name: '炸药包', emoji: '💣', desc: '丢弃石头' },
  magnet: { price: 200, name: '超级磁铁', emoji: '🧲', desc: '吸引范围×3' },
  lightning: { price: 250, name: '闪电加速', emoji: '⚡', desc: '发射速度×2' },
  aim: { price: 300, name: '精准瞄准', emoji: '🎯', desc: '暂停摆动3秒' },
  shield: { price: 200, name: '护盾', emoji: '🛡️', desc: '免疫炸弹' },
  lucky: { price: 500, name: '幸运骰子', emoji: '🎰', desc: '收益×1.5-3' },
};

// 随机颜色
const COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
  '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FF4500'
];

export default function GoldMinerMobile() {
  const [gamePhase, setGamePhase] = useState('join'); // join, waiting, playing, ended
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState(COLORS[Math.floor(Math.random() * COLORS.length)]);
  const [playerId, setPlayerId] = useState(null);
  const [playerNumber, setPlayerNumber] = useState(null); // 大屏上的编号
  
  const [gold, setGold] = useState(200);
  const [rank, setRank] = useState(0);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [items, setItems] = useState([]);
  const [hookState, setHookState] = useState('swinging');
  
  const [showShop, setShowShop] = useState(false);
  const [notification, setNotification] = useState(null);
  const [collectAnim, setCollectAnim] = useState(null);
  const [finalRank, setFinalRank] = useState(null);

  // 显示通知
  const showNotification = useCallback((message, type = 'info') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 2000);
  }, []);

  // 显示收集动画
  const showCollect = useCallback((value, emoji) => {
    setCollectAnim({ value, emoji });
    setTimeout(() => setCollectAnim(null), 1500);
  }, []);

  useEffect(() => {
    // 获取游戏状态
    socket.emit('goldMinerGetState');

    socket.on('goldMinerState', (data) => {
      if (data.status === 'playing') {
        // 只有已在游戏中的玩家才跳到游戏界面（断线重连），新玩家需先输入昵称
        const me = data.players.find(p => p.id === socket.id);
        if (me) {
          setGamePhase('playing');
          setGold(me.gold);
          setPlayerId(socket.id);
        }
        // 新玩家保持在join界面，等待输入昵称后加入
      }
      setTotalPlayers(data.players?.length || 0);
    });

    socket.on('goldMinerJoinSuccess', (data) => {
      setPlayerId(data.playerId);
      setGold(data.gold);
      setPlayerNumber(data.playerNumber); // 大屏编号
      setItems([]);
      // 如果游戏已在进行中，直接进入游戏界面
      if (data.gameStatus === 'playing') {
        setGamePhase('playing');
        showNotification(`中途加入成功！你是 ${data.playerNumber} 号`, 'success');
      } else {
        setGamePhase('waiting');
        showNotification(`加入成功！你是 ${data.playerNumber} 号`, 'success');
      }
    });

    socket.on('goldMinerJoinError', (msg) => {
      showNotification(msg, 'error');
    });

    socket.on('goldMinerPlayerJoined', (data) => {
      setTotalPlayers(data.totalPlayers);
    });

    socket.on('goldMinerStarted', () => {
      setGamePhase('playing');
      setGold(200);
      setItems([]);
      setHookState('swinging');
      showNotification('🎮 游戏开始！', 'success');
    });
    
    // 监听释放钩子错误
    socket.on('goldMinerReleaseError', (msg) => {
      console.log('释放钩子错误:', msg);
      showNotification(msg, 'error');
    });

    socket.on('goldMinerUpdate', (data) => {
      // 只更新自己的数据
      const me = data.players.find(p => p.id === socket.id);
      if (me) {
        // 直接使用服务端的钩子状态
        setHookState(me.hook?.state || 'swinging');
        
        // 更新金币
        if (me.gold !== undefined) {
          setGold(me.gold);
        }
        
        // 计算排名
        const sorted = [...data.players].sort((a, b) => b.gold - a.gold);
        const myRank = sorted.findIndex(p => p.id === socket.id) + 1;
        setRank(myRank);
        setTotalPlayers(data.players.length);
      }
    });

    socket.on('goldMinerCollect', (data) => {
      if (data.playerId === socket.id) {
        setGold(data.newTotal);
        showCollect(data.value, data.emoji);
        if (data.value > 0) {
          showNotification(`+${data.value} 💰`, 'success');
        }
      }
    });

    socket.on('goldMinerBombHit', (data) => {
      if (data.playerId === socket.id) {
        setGold(data.newGold);
        showNotification('💥 被炸弹炸了！-100', 'error');
        // 震动反馈
        if (navigator.vibrate) {
          navigator.vibrate([100, 50, 100]);
        }
      }
    });

    socket.on('goldMinerBuySuccess', (data) => {
      setGold(data.newGold);
      setItems(data.items);
      showNotification(`购买成功！${ITEMS[data.itemType].emoji}`, 'success');
    });

    socket.on('goldMinerBuyError', (msg) => {
      showNotification(msg, 'error');
    });

    socket.on('goldMinerItemUsed', (data) => {
      setItems(data.remainingItems);
      showNotification(`使用了 ${ITEMS[data.itemType].emoji}`, 'info');
    });

    socket.on('goldMinerGrab', (data) => {
      if (data.playerId === socket.id) {
        // 震动反馈
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
      }
    });

    socket.on('goldMinerGrabBonus', (data) => {
      if (data.playerId === socket.id) {
        showNotification(`🌟 抓住大奖！${data.emoji}`, 'success');
        if (navigator.vibrate) {
          navigator.vibrate([100, 50, 100, 50, 100]);
        }
      }
    });

    socket.on('goldMinerEnded', (data) => {
      setGamePhase('ended');
      const myRank = data.rankings.findIndex(p => p.id === socket.id) + 1;
      const myData = data.rankings.find(p => p.id === socket.id);
      setFinalRank({ rank: myRank, gold: myData?.gold || 0, total: data.rankings.length });
    });

    socket.on('goldMinerGameReset', () => {
      setGamePhase('join');
      setPlayerId(null);
      setGold(200);
      setItems([]);
      setFinalRank(null);
    });

    return () => {
      socket.off('goldMinerState');
      socket.off('goldMinerJoinSuccess');
      socket.off('goldMinerJoinError');
      socket.off('goldMinerPlayerJoined');
      socket.off('goldMinerStarted');
      socket.off('goldMinerReleaseError');
      socket.off('goldMinerUpdate');
      socket.off('goldMinerCollect');
      socket.off('goldMinerBombHit');
      socket.off('goldMinerBuySuccess');
      socket.off('goldMinerBuyError');
      socket.off('goldMinerItemUsed');
      socket.off('goldMinerGrab');
      socket.off('goldMinerGrabBonus');
      socket.off('goldMinerEnded');
      socket.off('goldMinerGameReset');
    };
  }, [showNotification, showCollect]);

  // 加入游戏
  const handleJoin = () => {
    if (!nickname.trim()) {
      showNotification('请输入昵称', 'error');
      return;
    }
    socket.emit('goldMinerJoin', { nickname: nickname.trim(), color });
  };

  // 释放钩子 - 简化逻辑
  const handleRelease = () => {
    // 只检查hookState
    if (hookState !== 'swinging') {
      console.log('钩子状态不是swinging:', hookState);
      return;
    }
    
    console.log('发送释放钩子请求');
    socket.emit('goldMinerRelease');
    
    // 震动反馈
    if (navigator.vibrate) {
      navigator.vibrate(30);
    }
  };

  // 购买道具
  const handleBuy = (itemType) => {
    if (gold < ITEMS[itemType].price) {
      showNotification('金币不足', 'error');
      return;
    }
    if (items.length >= 3) {
      showNotification('道具栏已满', 'error');
      return;
    }
    socket.emit('goldMinerBuyItem', { itemType });
  };

  // 使用道具
  const handleUseItem = (itemType) => {
    socket.emit('goldMinerUseItem', { itemType });
  };

  // 加入界面
  if (gamePhase === 'join') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-900 via-yellow-800 to-amber-950 text-white flex flex-col items-center justify-center p-6">
        <motion.div
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="text-center mb-8"
        >
          <div className="text-6xl mb-4">⛏️</div>
          <h1 className="text-3xl font-bold text-yellow-400">黄金矿工大作战</h1>
          <p className="text-yellow-200 mt-2">多人同屏竞技</p>
        </motion.div>

        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="w-full max-w-sm space-y-6"
        >
          <div>
            <label className="block text-sm text-yellow-200 mb-2">你的昵称</label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="输入昵称"
              maxLength={8}
              className="w-full px-4 py-3 bg-white/10 border border-yellow-500/30 rounded-xl text-white placeholder-yellow-200/50 focus:outline-none focus:border-yellow-400"
            />
          </div>

          <div>
            <label className="block text-sm text-yellow-200 mb-2">选择颜色</label>
            <div className="grid grid-cols-5 gap-2">
              {COLORS.map(c => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-12 h-12 rounded-full transition-transform ${
                    color === c ? 'scale-110 ring-4 ring-white' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleJoin}
            className="w-full py-4 bg-gradient-to-r from-yellow-500 to-orange-500 text-black font-bold text-xl rounded-xl"
          >
            加入游戏
          </motion.button>
        </motion.div>
      </div>
    );
  }

  // 等待界面
  if (gamePhase === 'waiting') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-900 via-yellow-800 to-amber-950 text-white flex flex-col items-center justify-center p-6">
        <motion.div
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="text-8xl mb-6"
        >
          ⛏️
        </motion.div>
        <h2 className="text-2xl font-bold text-yellow-400 mb-4">等待游戏开始</h2>
        <p className="text-yellow-200 mb-2">当前 {totalPlayers} 名玩家</p>
        
        {/* 大屏编号提示 */}
        {playerNumber && (
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="my-4 bg-yellow-500 text-black px-8 py-4 rounded-2xl"
          >
            <p className="text-sm">你在大屏上是</p>
            <p className="text-5xl font-bold">{playerNumber} 号</p>
          </motion.div>
        )}
        
        <p className="text-sm text-yellow-200/60">请看大屏幕找到自己</p>
        
        <div className="mt-6 flex items-center gap-3">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold"
            style={{ backgroundColor: color }}
          >
            {playerNumber || '?'}
          </div>
          <span className="text-lg font-bold">{nickname}</span>
        </div>
      </div>
    );
  }

  // 游戏结束界面
  if (gamePhase === 'ended' && finalRank) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-900 via-yellow-800 to-amber-950 text-white flex flex-col items-center justify-center p-6">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className="text-center"
        >
          <div className="text-8xl mb-4">
            {finalRank.rank === 1 ? '🥇' : finalRank.rank === 2 ? '🥈' : finalRank.rank === 3 ? '🥉' : '🏆'}
          </div>
          <h2 className="text-3xl font-bold text-yellow-400 mb-2">游戏结束</h2>
          <p className="text-xl text-yellow-200 mb-4">
            你的排名: <span className="text-yellow-400 font-bold">第 {finalRank.rank} 名</span>
            <span className="text-sm"> / {finalRank.total}</span>
          </p>
          <p className="text-2xl font-bold">
            💰 {finalRank.gold} 金币
          </p>
        </motion.div>
        
        <p className="mt-8 text-yellow-200/60 text-sm">等待主持人开始下一局...</p>
      </div>
    );
  }

  // 游戏中界面
  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-900 via-yellow-800 to-amber-950 text-white flex flex-col">
      {/* 顶部状态栏 */}
      <div className="bg-black/30 backdrop-blur-sm p-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold border-2 border-white"
            style={{ backgroundColor: color }}
          >
            {playerNumber || '?'}
          </div>
          <div>
            <div className="font-bold">{nickname}</div>
            <div className="text-xs text-yellow-200">
              <span className="bg-yellow-500 text-black px-1 rounded mr-1">{playerNumber}号</span>
              排名 #{rank}/{totalPlayers}
            </div>
          </div>
        </div>
        
        <div className="text-right">
          <div className="text-2xl font-bold text-yellow-400">💰 {gold}</div>
          <div className="text-xs text-yellow-200">金币</div>
        </div>
      </div>

      {/* 中间主区域 */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 relative">
        {/* 收集动画 */}
        <AnimatePresence>
          {collectAnim && (
            <motion.div
              initial={{ scale: 0, y: 0 }}
              animate={{ scale: 1.5, y: -100 }}
              exit={{ opacity: 0, scale: 0 }}
              className="absolute top-1/3 text-center"
            >
              <div className="text-6xl">{collectAnim.emoji}</div>
              <div className={`text-3xl font-bold ${collectAnim.value > 0 ? 'text-green-400' : 'text-red-400'}`}>
                {collectAnim.value > 0 ? '+' : ''}{collectAnim.value}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 释放钩子按钮 */}
        <motion.button
          whileTap={{ scale: 0.95 }}
          onTouchStart={handleRelease}
          onClick={handleRelease}
          disabled={hookState !== 'swinging'}
          className={`w-48 h-48 rounded-full flex flex-col items-center justify-center transition-all ${
            hookState === 'swinging'
              ? 'bg-gradient-to-br from-yellow-500 to-orange-600 shadow-2xl shadow-yellow-500/50 active:shadow-yellow-500/30'
              : 'bg-gray-600 opacity-50'
          }`}
        >
          <span className="text-5xl mb-2">⛏️</span>
          <span className="text-xl font-bold text-black">
            {hookState === 'swinging' ? '释放钩子' : 
             hookState === 'extending' ? '抓取中...' : 
             '收回中...'}
          </span>
        </motion.button>

        <p className="mt-6 text-yellow-200/60 text-sm">
          {hookState === 'swinging' ? '点击按钮释放钩子' : '等待钩子返回'}
        </p>
      </div>

      {/* 底部道具栏 */}
      <div className="bg-black/30 backdrop-blur-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm text-yellow-200">道具栏 ({items.length}/3)</span>
          <button
            onClick={() => setShowShop(true)}
            className="px-4 py-2 bg-green-500 rounded-full text-sm font-bold flex items-center gap-1"
          >
            🛒 商店
          </button>
        </div>
        
        <div className="flex gap-3">
          {[0, 1, 2].map(slot => {
            const itemType = items[slot];
            const item = itemType ? ITEMS[itemType] : null;
            
            return (
              <motion.button
                key={slot}
                whileTap={item ? { scale: 0.9 } : {}}
                onClick={() => item && handleUseItem(itemType)}
                className={`flex-1 h-16 rounded-xl flex flex-col items-center justify-center ${
                  item ? 'bg-yellow-500/30 border-2 border-yellow-500' : 'bg-white/10 border-2 border-dashed border-white/20'
                }`}
              >
                {item ? (
                  <>
                    <span className="text-2xl">{item.emoji}</span>
                    <span className="text-xs">{item.name}</span>
                  </>
                ) : (
                  <span className="text-2xl text-white/20">+</span>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* 通知 */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -50 }}
            className={`fixed top-16 left-4 right-4 p-4 rounded-xl text-center font-bold ${
              notification.type === 'success' ? 'bg-green-500' :
              notification.type === 'error' ? 'bg-red-500' :
              'bg-blue-500'
            }`}
          >
            {notification.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 商店弹窗 */}
      <AnimatePresence>
        {showShop && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-end"
            onClick={() => setShowShop(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={e => e.stopPropagation()}
              className="w-full bg-gradient-to-b from-amber-800 to-amber-950 rounded-t-3xl p-6 max-h-[80vh] overflow-y-auto"
            >
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold text-yellow-400">🛒 道具商店</h2>
                <div className="text-lg">💰 {gold}</div>
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(ITEMS).map(([key, item]) => (
                  <motion.button
                    key={key}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleBuy(key)}
                    disabled={gold < item.price || items.length >= 3}
                    className={`p-4 rounded-xl text-left ${
                      gold >= item.price && items.length < 3
                        ? 'bg-white/10 hover:bg-white/20'
                        : 'bg-white/5 opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-3xl">{item.emoji}</span>
                      <div>
                        <div className="font-bold">{item.name}</div>
                        <div className="text-yellow-400 font-bold">{item.price} 💰</div>
                      </div>
                    </div>
                    <p className="text-xs text-yellow-200/70">{item.desc}</p>
                  </motion.button>
                ))}
              </div>
              
              <button
                onClick={() => setShowShop(false)}
                className="w-full mt-4 py-3 bg-white/10 rounded-xl font-bold"
              >
                关闭
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
