import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import socket from '../../socket';

export default function TankBattleHome() {
  const navigate = useNavigate();
  const [qrCode, setQrCode] = useState('');
  const [mobileUrl, setMobileUrl] = useState('');
  const [players, setPlayers] = useState([]);
  const [gameConfig, setGameConfig] = useState({
    duration: 300,
    simulatedPlayers: 0,
  });

  useEffect(() => {
    fetch('/api/tank-qrcode')
      .then(res => res.json())
      .then(data => {
        setQrCode(data.qrcode);
        setMobileUrl(data.url);
      });

    socket.on('tankPlayerJoined', (data) => {
      setPlayers(data.allPlayers || []);
    });

    socket.on('tankPlayerLeft', () => {
      socket.emit('tankGetState');
    });

    socket.emit('tankGetState');
    socket.on('tankState', (data) => {
      if (data.status === 'playing') {
        navigate('/tank-battle/game');
      }
      setPlayers(data.players || []);
    });

    socket.on('tankGameStarted', () => {
      navigate('/tank-battle/game');
    });

    return () => {
      socket.off('tankPlayerJoined');
      socket.off('tankPlayerLeft');
      socket.off('tankState');
      socket.off('tankGameStarted');
    };
  }, [navigate]);

  const handleStart = () => {
    if (players.length < 1 && gameConfig.simulatedPlayers < 1) {
      alert('至少需要1名玩家或AI');
      return;
    }
    socket.emit('tankUpdateConfig', gameConfig);
    setTimeout(() => {
      socket.emit('tankStart');
    }, 100);
  };

  const handleReset = () => {
    socket.emit('tankReset');
    setPlayers([]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 via-green-950 to-gray-900 text-white overflow-hidden">
      {/* 背景装饰 */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {[...Array(15)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute text-4xl opacity-20"
            animate={{
              y: [0, -15, 0],
              rotate: [0, 5, -5, 0],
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
            {['🔫', '💥', '🛡️', '⚡', '🏆'][i % 5]}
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
            <span className="bg-gradient-to-r from-green-400 via-emerald-300 to-cyan-400 bg-clip-text text-transparent">
              🎯 坦克大战
            </span>
          </h1>
          <p className="text-xl text-green-200/80">50+人大混战 · 无限复活 · 道具争夺 · 谁是最强坦克？</p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-8 max-w-6xl mx-auto">
          {/* 左侧 */}
          <motion.div
            initial={{ x: -50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="space-y-6"
          >
            {/* 二维码 */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 text-center border border-green-500/20">
              <h2 className="text-2xl font-bold mb-4 text-green-300">📱 扫码加入战场</h2>
              {qrCode ? (
                <div className="inline-block bg-white p-4 rounded-xl">
                  <img src={qrCode} alt="QR Code" className="w-48 h-48" />
                </div>
              ) : (
                <div className="w-48 h-48 mx-auto bg-gray-600 animate-pulse rounded-xl" />
              )}
              <p className="mt-4 text-sm text-green-200/60 break-all">{mobileUrl}</p>
            </div>

            {/* 游戏设置 */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-green-500/20">
              <h2 className="text-2xl font-bold mb-4 text-green-300">⚙️ 战场设置</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm mb-2 text-green-200/70">游戏时长（秒）</label>
                  <input
                    type="number"
                    value={gameConfig.duration}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, duration: parseInt(e.target.value) || 180 }))}
                    className="w-full px-4 py-3 bg-white/10 rounded-lg text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-green-500 border border-green-500/30"
                  />
                </div>
                <div>
                  <label className="block text-sm mb-2 text-green-200/70">AI坦克数量</label>
                  <input
                    type="number"
                    value={gameConfig.simulatedPlayers}
                    onChange={(e) => setGameConfig(prev => ({ ...prev, simulatedPlayers: parseInt(e.target.value) || 0 }))}
                    className="w-full px-4 py-3 bg-white/10 rounded-lg text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-green-500 border border-green-500/30"
                  />
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button onClick={() => setGameConfig({ duration: 180, simulatedPlayers: 10 })}
                    className="px-3 py-1.5 bg-green-500/20 rounded-lg text-sm hover:bg-green-500/30 border border-green-500/30 transition">
                    10人测试
                  </button>
                  <button onClick={() => setGameConfig({ duration: 300, simulatedPlayers: 30 })}
                    className="px-3 py-1.5 bg-green-500/20 rounded-lg text-sm hover:bg-green-500/30 border border-green-500/30 transition">
                    30人混战
                  </button>
                  <button onClick={() => setGameConfig({ duration: 300, simulatedPlayers: 50 })}
                    className="px-3 py-1.5 bg-green-500/20 rounded-lg text-sm hover:bg-green-500/30 border border-green-500/30 transition">
                    50人大战
                  </button>
                  <button onClick={() => setGameConfig({ duration: 300, simulatedPlayers: 0 })}
                    className="px-3 py-1.5 bg-green-500/20 rounded-lg text-sm hover:bg-green-500/30 border border-green-500/30 transition">
                    仅真人
                  </button>
                </div>
              </div>
            </div>

            {/* 游戏规则 */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-green-500/20">
              <h2 className="text-2xl font-bold mb-4 text-green-300">📜 战斗规则</h2>
              <ul className="space-y-2 text-sm text-green-100/80">
                <li className="flex items-center gap-2">🎯 <span>用摇杆控制坦克移动，点击按钮射击</span></li>
                <li className="flex items-center gap-2">💥 <span>击中敌人造成伤害，击杀得100分</span></li>
                <li className="flex items-center gap-2">❤️ <span>每辆坦克3点生命值，被击杀后3秒自动复活</span></li>
                <li className="flex items-center gap-2">🛡️ <span>地图上会刷新道具：护盾、加速、连射、三连发</span></li>
                <li className="flex items-center gap-2">🏆 <span>游戏结束时积分最高者获胜！</span></li>
              </ul>
            </div>
          </motion.div>

          {/* 右侧 */}
          <motion.div
            initial={{ x: 50, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="space-y-6"
          >
            {/* 玩家列表 */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-green-500/20">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-2xl font-bold text-green-300">
                  👥 战场大厅 ({players.length}人)
                </h2>
                {players.length > 0 && (
                  <button onClick={handleReset}
                    className="text-sm bg-red-500/30 hover:bg-red-500/50 px-3 py-1 rounded-lg border border-red-500/30 transition">
                    重置
                  </button>
                )}
              </div>
              <div className="h-64 overflow-y-auto">
                {players.length === 0 ? (
                  <div className="text-center text-green-200/30 py-10">
                    <p className="text-4xl mb-2">🎮</p>
                    <p>等待玩家扫码加入...</p>
                    {gameConfig.simulatedPlayers > 0 && (
                      <p className="text-xs mt-2">开始后将添加 {gameConfig.simulatedPlayers} 个AI坦克</p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2">
                    {players.map((player, index) => (
                      <motion.div
                        key={player.id}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="flex flex-col items-center p-2 bg-white/5 rounded-lg border border-white/5"
                      >
                        <div
                          className="w-10 h-10 rounded-full flex items-center justify-center text-lg font-bold"
                          style={{ backgroundColor: player.color }}
                        >
                          {index + 1}
                        </div>
                        <span className="text-xs mt-1 truncate w-full text-center text-green-200/70">
                          {player.nickname}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 道具说明 */}
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-green-500/20">
              <h2 className="text-2xl font-bold mb-4 text-green-300">🎁 战场道具</h2>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  { emoji: '🛡️', name: '护盾', desc: '免疫8秒' },
                  { emoji: '⚡', name: '加速', desc: '速度x1.5' },
                  { emoji: '🔥', name: '连射', desc: '射速x2.5' },
                  { emoji: '🔱', name: '三连发', desc: '三发齐射' },
                  { emoji: '❤️', name: '恢复', desc: '+1血量' },
                  { emoji: '💥', name: '击杀', desc: '+100分' },
                ].map(item => (
                  <div key={item.name} className="bg-white/5 rounded-lg p-3 border border-white/5">
                    <div className="text-2xl mb-1">{item.emoji}</div>
                    <div className="text-xs font-bold text-green-300">{item.name}</div>
                    <div className="text-xs text-green-200/50">{item.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 开始按钮 */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleStart}
              className="w-full py-6 text-3xl font-bold rounded-2xl transition bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-400 hover:to-emerald-400 text-white shadow-lg shadow-green-500/30"
            >
              🎯 开始战斗！
            </motion.button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
