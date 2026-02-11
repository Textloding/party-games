import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import socket from '../../socket';

export default function GoldMinerHome() {
  const navigate = useNavigate();
  const [qrCode, setQrCode] = useState('');
  const [mobileUrl, setMobileUrl] = useState('');
  const [players, setPlayers] = useState([]);
  const [gameConfig, setGameConfig] = useState({
    duration: 180,
    simulatedPlayers: 0, // 模拟玩家数量
    bonusInterval: 30,
  });

  useEffect(() => {
    // 获取二维码
    fetch('/api/goldminer-qrcode')
      .then(res => res.json())
      .then(data => {
        setQrCode(data.qrcode);
        setMobileUrl(data.url);
      });

    // 监听玩家加入
    socket.on('goldMinerPlayerJoined', (data) => {
      setPlayers(data.allPlayers || []);
    });

    socket.on('goldMinerPlayerLeft', (data) => {
      setPlayers(data.allPlayers || []);
    });

    // 获取当前状态
    socket.emit('goldMinerGetState');
    socket.on('goldMinerState', (data) => {
      if (data.status === 'playing') {
        navigate('/gold-miner/game');
      }
      setPlayers(data.players || []);
    });

    socket.on('goldMinerStarted', () => {
      navigate('/gold-miner/game');
    });

    return () => {
      socket.off('goldMinerPlayerJoined');
      socket.off('goldMinerPlayerLeft');
      socket.off('goldMinerState');
      socket.off('goldMinerStarted');
    };
  }, [navigate]);

  const handleStart = () => {
    if (players.length < 1) {
      alert('至少需要1名玩家');
      return;
    }
    // 先发送配置，再开始游戏
    socket.emit('goldMinerUpdateConfig', gameConfig);
    setTimeout(() => {
      socket.emit('goldMinerStart');
    }, 100);
  };

  const handleReset = () => {
    socket.emit('goldMinerReset');
    setPlayers([]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-amber-900 via-yellow-800 to-amber-950 text-white overflow-hidden">
      {/* 背景装饰 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(20)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute text-4xl"
            initial={{ opacity: 0.3 }}
            animate={{
              y: [0, -20, 0],
              rotate: [0, 10, -10, 0],
            }}
            transition={{
              duration: 3 + Math.random() * 2,
              repeat: Infinity,
              delay: Math.random() * 2,
            }}
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
            }}
          >
            {['💎', '🪙', '💰', '⛏️', '🏆'][i % 5]}
          </motion.div>
        ))}
      </div>

      <div className="relative z-10 container mx-auto px-4 py-8">
        {/* 返回按钮 */}
        <motion.button
          className="mb-6 text-white/60 hover:text-white flex items-center gap-2 transition-colors"
          onClick={() => navigate('/')}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          ← 返回游戏选择
        </motion.button>

        {/* 标题 */}
        <motion.div
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="text-center mb-8"
        >
          <h1 className="text-5xl md:text-7xl font-bold mb-4">
            <span className="text-yellow-400">⛏️</span> 黄金矿工大作战
          </h1>
          <p className="text-xl text-yellow-200">多人同屏竞技 · 抢夺流动大奖 · 道具策略对决</p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-8 max-w-6xl mx-auto">
          {/* 左侧：二维码和设置 */}
          <motion.div
            initial={{ x: -50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="space-y-6"
          >
            {/* 二维码 */}
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 text-center">
              <h2 className="text-2xl font-bold mb-4 text-yellow-300">📱 扫码加入游戏</h2>
              {qrCode ? (
                <div className="inline-block bg-white p-4 rounded-xl">
                  <img src={qrCode} alt="QR Code" className="w-48 h-48" />
                </div>
              ) : (
                <div className="w-48 h-48 mx-auto bg-gray-600 animate-pulse rounded-xl" />
              )}
              <p className="mt-4 text-sm text-yellow-200 break-all">{mobileUrl}</p>
            </div>

            {/* 游戏设置 */}
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 text-yellow-300">⚙️ 游戏设置</h2>
              
              <div className="space-y-4">
                {/* 游戏时长 */}
                <div>
                  <label className="block text-sm mb-2">游戏时长（秒）</label>
                  <input
                    type="number"
                    value={gameConfig.duration}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, duration: parseInt(e.target.value) || 60 }))}
                    className="w-full px-4 py-3 bg-white/20 rounded-lg text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    placeholder="输入秒数"
                  />
                </div>
                
                {/* 模拟玩家数量 */}
                <div>
                  <label className="block text-sm mb-2">模拟玩家数量（自动操作的AI玩家）</label>
                  <input
                    type="number"
                    value={gameConfig.simulatedPlayers}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, simulatedPlayers: parseInt(e.target.value) || 0 }))}
                    className="w-full px-4 py-3 bg-white/20 rounded-lg text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    placeholder="0=不模拟"
                  />
                </div>
                
                {/* 大奖刷新间隔 */}
                <div>
                  <label className="block text-sm mb-2">大奖刷新间隔（秒）</label>
                  <input
                    type="number"
                    value={gameConfig.bonusInterval}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, bonusInterval: parseInt(e.target.value) || 30 }))}
                    className="w-full px-4 py-3 bg-white/20 rounded-lg text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-yellow-500"
                    placeholder="输入秒数"
                  />
                </div>
                
                {/* 快捷设置 */}
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => setGameConfig({ duration: 60, simulatedPlayers: 10, bonusInterval: 20 })}
                    className="px-3 py-1 bg-white/20 rounded text-sm hover:bg-white/30"
                  >
                    10人测试
                  </button>
                  <button
                    onClick={() => setGameConfig({ duration: 180, simulatedPlayers: 30, bonusInterval: 25 })}
                    className="px-3 py-1 bg-white/20 rounded text-sm hover:bg-white/30"
                  >
                    30人测试
                  </button>
                  <button
                    onClick={() => setGameConfig({ duration: 180, simulatedPlayers: 50, bonusInterval: 20 })}
                    className="px-3 py-1 bg-white/20 rounded text-sm hover:bg-white/30"
                  >
                    50人测试
                  </button>
                  <button
                    onClick={() => setGameConfig({ duration: 180, simulatedPlayers: 0, bonusInterval: 30 })}
                    className="px-3 py-1 bg-white/20 rounded text-sm hover:bg-white/30"
                  >
                    仅真人
                  </button>
                </div>
              </div>
            </div>

            {/* 游戏规则 */}
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 text-yellow-300">📜 游戏规则</h2>
              <ul className="space-y-2 text-sm">
                <li>🎯 点击屏幕释放钩子抓取矿物</li>
                <li>💰 不同矿物价值不同，越重收回越慢</li>
                <li>🌟 流动大奖会从屏幕两侧飘过，价值超高！</li>
                <li>⚔️ 多人抢夺同一矿物时，先抓到者得</li>
                <li>🛒 用金币购买道具增强自己</li>
                <li>🏆 游戏结束时金币最多者获胜</li>
              </ul>
            </div>
          </motion.div>

          {/* 右侧：玩家列表和开始按钮 */}
          <motion.div
            initial={{ x: 50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="space-y-6"
          >
            {/* 玩家列表 */}
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold text-yellow-300">
                  👥 玩家大厅 ({players.length}/50+)
                </h2>
                {players.length > 0 && (
                  <button
                    onClick={handleReset}
                    className="text-sm bg-red-500/50 hover:bg-red-500 px-3 py-1 rounded"
                  >
                    重置
                  </button>
                )}
              </div>
              
              <div className="h-80 overflow-y-auto space-y-2">
                {players.length === 0 ? (
                  <div className="text-center text-yellow-200/50 py-10">
                    <p className="text-4xl mb-2">🎮</p>
                    <p>等待玩家扫码加入...</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
                    {players.map((player, index) => (
                      <motion.div
                        key={player.id}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="flex flex-col items-center p-2 bg-white/10 rounded-lg"
                      >
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-xl font-bold"
                          style={{ backgroundColor: player.color }}
                        >
                          {index + 1}
                        </div>
                        <span className="text-xs mt-1 truncate w-full text-center">
                          {player.nickname}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 矿物说明 */}
            <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6">
              <h2 className="text-2xl font-bold mb-4 text-yellow-300">💎 矿物价值</h2>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  { emoji: '🪙', name: '小金块', value: '50' },
                  { emoji: '💰', name: '大金块', value: '200' },
                  { emoji: '💎', name: '钻石', value: '500' },
                  { emoji: '🪨', name: '石头', value: '10' },
                  { emoji: '💣', name: '炸弹', value: '-100' },
                  { emoji: '🎁', name: '宝箱', value: '100-1000' },
                ].map(item => (
                  <div key={item.name} className="bg-white/10 rounded-lg p-2">
                    <div className="text-2xl">{item.emoji}</div>
                    <div className="text-xs">{item.name}</div>
                    <div className="text-yellow-400 font-bold">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 开始按钮 */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleStart}
              disabled={players.length < 1}
              className={`w-full py-6 text-3xl font-bold rounded-2xl transition ${
                players.length >= 1
                  ? 'bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-400 hover:to-orange-400 text-black shadow-lg shadow-yellow-500/50'
                  : 'bg-gray-600 cursor-not-allowed text-gray-400'
              }`}
            >
              ⛏️ 开始挖矿！
            </motion.button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
