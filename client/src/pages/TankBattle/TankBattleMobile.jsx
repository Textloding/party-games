import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import socket from '../../socket';

export default function TankBattleMobile() {
  const [gamePhase, setGamePhase] = useState('join'); // join, waiting, playing, result
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('#FF6B6B');
  const [playerId, setPlayerId] = useState(null);
  const [playerNumber, setPlayerNumber] = useState(null);
  const [hp, setHp] = useState(3);
  const [kills, setKills] = useState(0);
  const [deaths, setDeaths] = useState(0);
  const [score, setScore] = useState(0);
  const [rank, setRank] = useState(0);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [timeLeft, setTimeLeft] = useState(300);
  const [effects, setEffects] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [finalRankings, setFinalRankings] = useState([]);
  const [alive, setAlive] = useState(true);
  const [respawnTimer, setRespawnTimer] = useState(0);
  const [nearbyPlayers, setNearbyPlayers] = useState([]);
  const [myPos, setMyPos] = useState({ x: 0, y: 0 });
  const miniMapRef = useRef(null);

  // 摇杆状态
  const joystickRef = useRef(null);
  const joystickActive = useRef(false);
  const moveAngle = useRef(0);
  const isMoving = useRef(false);
  const moveInterval = useRef(null);

  const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#F7DC6F', '#BB8FCE', '#85C1E9', '#F8B500',
    '#00CED1', '#FF69B4', '#32CD32', '#FF4500', '#1E90FF',
  ];

  const showNotification = useCallback((msg, type = 'info') => {
    const id = Date.now() + Math.random();
    setNotifications(prev => [...prev.slice(-2), { id, msg, type }]);
    setTimeout(() => setNotifications(prev => prev.filter(n => n.id !== id)), 3000);
  }, []);

  useEffect(() => {
    socket.on('tankJoinSuccess', (data) => {
      setPlayerId(data.playerId);
      setPlayerNumber(data.playerNumber);
      // 如果游戏已在进行中，直接进入战斗界面
      if (data.gameStatus === 'playing') {
        setGamePhase('playing');
        setHp(5);
        setKills(0);
        setDeaths(0);
        setScore(0);
        setAlive(true);
        showNotification(`中途加入！你是 ${data.playerNumber} 号坦克（3秒无敌）`, 'success');
      } else {
        setGamePhase('waiting');
        showNotification(`加入成功！你是 ${data.playerNumber} 号坦克`, 'success');
      }
    });

    socket.on('tankJoinError', (msg) => {
      showNotification(msg, 'error');
    });

    socket.on('tankGameStarted', () => {
      // 只有已加入的玩家才跳到游戏界面，新玩家保持在join界面
      if (gamePhase === 'waiting') {
        setGamePhase('playing');
        setHp(3);
        setKills(0);
        setDeaths(0);
        setScore(0);
        setAlive(true);
        showNotification('战斗开始！', 'success');
      }
    });

    socket.on('tankUpdate', (data) => {
      setTimeLeft(data.timeLeft || 0);
      setTotalPlayers(data.players?.length || 0);

      if (data.players && playerId) {
        const me = data.players.find(p => p.id === playerId);
        if (me) {
          setHp(me.hp);
          setKills(me.kills);
          setDeaths(me.deaths);
          setScore(me.score);
          setAlive(me.alive);
          setEffects(me.effects || []);
          setMyPos({ x: me.x, y: me.y });

          // 计算排名
          const sorted = [...data.players].sort((a, b) => b.score - a.score);
          const myRank = sorted.findIndex(p => p.id === playerId) + 1;
          setRank(myRank);

          // 附近敌人（半径500内）
          const nearby = data.players.filter(p => 
            p.id !== playerId && p.alive && 
            Math.hypot(p.x - me.x, p.y - me.y) < 500
          ).map(p => ({ x: p.x, y: p.y, color: p.color, hp: p.hp }));
          setNearbyPlayers(nearby);
        }
      }
    });

    socket.on('tankPlayerJoined', (data) => {
      setTotalPlayers(data.totalPlayers || 0);
    });

    socket.on('tankKill', (data) => {
      if (data.killerId === playerId) {
        showNotification(`击杀了 ${data.victimName}！+100分`, 'success');
      } else if (data.victimId === playerId) {
        showNotification(`被 ${data.killerName} 击杀！`, 'error');
      }
    });

    socket.on('tankRespawn', (data) => {
      if (data.playerId === playerId) {
        setAlive(true);
        setHp(3);
        showNotification('已复活！2秒无敌', 'info');
      }
    });

    socket.on('tankPowerup', (data) => {
      if (data.playerId === playerId) {
        showNotification(`获得 ${data.emoji} ${data.type === 'heal' ? '恢复' : data.type === 'shield' ? '护盾' : data.type === 'speed' ? '加速' : data.type === 'rapid' ? '连射' : '三连发'}`, 'success');
      }
    });

    socket.on('tankGameEnded', (data) => {
      setGamePhase('result');
      setFinalRankings(data.rankings || []);
    });

    socket.on('tankGameReset', () => {
      setGamePhase('join');
      setPlayerId(null);
    });

    return () => {
      socket.off('tankJoinSuccess');
      socket.off('tankJoinError');
      socket.off('tankGameStarted');
      socket.off('tankUpdate');
      socket.off('tankPlayerJoined');
      socket.off('tankKill');
      socket.off('tankRespawn');
      socket.off('tankPowerup');
      socket.off('tankGameEnded');
      socket.off('tankGameReset');
      if (moveInterval.current) clearInterval(moveInterval.current);
    };
  }, [playerId, showNotification]);

  // 复活倒计时
  useEffect(() => {
    if (!alive && gamePhase === 'playing') {
      setRespawnTimer(2);
      const timer = setInterval(() => {
        setRespawnTimer(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [alive, gamePhase]);

  // 小地图雷达渲染
  useEffect(() => {
    if (gamePhase !== 'playing' || !miniMapRef.current) return;
    const canvas = miniMapRef.current;
    const ctx = canvas.getContext('2d');
    const size = 130;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const radarRadius = 500; // 雷达探测半径
    const center = size / 2;
    const scale = center / radarRadius;

    // 背景
    ctx.fillStyle = 'rgba(0,20,0,0.8)';
    ctx.beginPath();
    ctx.arc(center, center, center, 0, Math.PI * 2);
    ctx.fill();

    // 距离圈
    ctx.strokeStyle = 'rgba(0,255,0,0.15)';
    ctx.lineWidth = 1;
    [0.33, 0.66, 1].forEach(r => {
      ctx.beginPath();
      ctx.arc(center, center, center * r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 十字线
    ctx.strokeStyle = 'rgba(0,255,0,0.1)';
    ctx.beginPath();
    ctx.moveTo(center, 0); ctx.lineTo(center, size);
    ctx.moveTo(0, center); ctx.lineTo(size, center);
    ctx.stroke();

    // 自己（中心绿点）
    ctx.fillStyle = '#00FF00';
    ctx.beginPath();
    ctx.arc(center, center, 4, 0, Math.PI * 2);
    ctx.fill();

    // 附近敌人
    nearbyPlayers.forEach(enemy => {
      const dx = (enemy.x - myPos.x) * scale;
      const dy = (enemy.y - myPos.y) * scale;
      const dist = Math.hypot(dx, dy);
      if (dist > center - 4) return; // 超出雷达范围

      ctx.fillStyle = enemy.color || '#FF0000';
      ctx.beginPath();
      ctx.arc(center + dx, center + dy, 3, 0, Math.PI * 2);
      ctx.fill();
      // 红色外圈
      ctx.strokeStyle = '#FF4444';
      ctx.lineWidth = 1;
      ctx.stroke();
    });

    // 敌人数量标注
    ctx.fillStyle = '#00FF00';
    ctx.font = 'bold 10px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`附近 ${nearbyPlayers.length} 人`, center, 4);

  }, [gamePhase, nearbyPlayers, myPos]);

  const handleJoin = () => {
    if (!nickname.trim()) {
      showNotification('请输入昵称', 'error');
      return;
    }
    socket.emit('tankJoin', { nickname: nickname.trim(), color });
  };

  // 摇杆触摸处理
  const handleJoystickStart = (e) => {
    e.preventDefault();
    joystickActive.current = true;
    handleJoystickMove(e);

    // 持续发送移动
    if (moveInterval.current) clearInterval(moveInterval.current);
    moveInterval.current = setInterval(() => {
      if (isMoving.current && alive) {
        socket.emit('tankMove', { angle: moveAngle.current, moving: true });
      }
    }, 50);
  };

  const handleJoystickMove = (e) => {
    if (!joystickActive.current || !joystickRef.current) return;
    e.preventDefault();

    const rect = joystickRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const touch = e.touches ? e.touches[0] : e;
    const dx = touch.clientX - centerX;
    const dy = touch.clientY - centerY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist > 10) {
      moveAngle.current = Math.atan2(dy, dx);
      isMoving.current = true;
    } else {
      isMoving.current = false;
    }
  };

  const handleJoystickEnd = () => {
    joystickActive.current = false;
    isMoving.current = false;
    if (moveInterval.current) {
      clearInterval(moveInterval.current);
      moveInterval.current = null;
    }
    socket.emit('tankMove', { angle: moveAngle.current, moving: false });
  };

  const handleShoot = () => {
    if (!alive) return;
    socket.emit('tankShoot');
  };

  const formatTime = (s) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // 加入页面
  if (gamePhase === 'join') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-900 via-green-950 to-gray-900 flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-full max-w-sm"
        >
          <div className="text-center mb-8">
            <div className="text-6xl mb-4">🎯</div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-green-400 to-emerald-300 bg-clip-text text-transparent">
              坦克大战
            </h1>
            <p className="text-green-200/50 text-sm mt-2">50+人大混战</p>
          </div>

          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-green-500/20">
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="输入你的昵称"
              maxLength={12}
              className="w-full px-4 py-3 bg-white/10 rounded-xl text-white text-lg text-center focus:outline-none focus:ring-2 focus:ring-green-500 mb-4 border border-green-500/30"
            />

            <div className="flex flex-wrap justify-center gap-2 mb-6">
              {colors.map(c => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-10 h-10 rounded-full transition-all ${color === c ? 'ring-4 ring-white scale-110' : 'opacity-60 hover:opacity-100'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>

            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={handleJoin}
              className="w-full py-4 bg-gradient-to-r from-green-500 to-emerald-500 rounded-xl text-white text-xl font-bold shadow-lg shadow-green-500/30"
            >
              加入战场 🎯
            </motion.button>
          </div>
        </motion.div>

        {/* 通知 */}
        <div className="fixed top-4 left-0 right-0 flex flex-col items-center gap-2 z-50 pointer-events-none">
          <AnimatePresence>
            {notifications.map(n => (
              <motion.div
                key={n.id}
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className={`px-4 py-2 rounded-lg text-sm font-bold ${
                  n.type === 'success' ? 'bg-green-500' : n.type === 'error' ? 'bg-red-500' : 'bg-blue-500'
                } text-white shadow-lg`}
              >
                {n.msg}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    );
  }

  // 等待页面
  if (gamePhase === 'waiting') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-900 via-green-950 to-gray-900 flex flex-col items-center justify-center p-4 text-white">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center"
        >
          <div className="text-5xl mb-4">🎯</div>
          <h2 className="text-2xl font-bold text-green-400 mb-4">等待战斗开始</h2>
          <p className="text-green-200/60 mb-2">当前 {totalPlayers} 名战士</p>

          {playerNumber && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="my-6 bg-gradient-to-r from-green-500 to-emerald-500 text-white px-8 py-4 rounded-2xl inline-block"
            >
              <p className="text-sm opacity-80">你在大屏上是</p>
              <p className="text-5xl font-bold">{playerNumber} 号</p>
            </motion.div>
          )}

          <div className="flex items-center justify-center gap-3 mt-4">
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center text-2xl font-bold border-2 border-white"
              style={{ backgroundColor: color }}
            >
              {playerNumber || '?'}
            </div>
            <span className="text-lg font-bold">{nickname}</span>
          </div>

          <p className="text-sm text-green-200/40 mt-6">请看大屏幕找到自己的坦克</p>

          <div className="mt-4 flex items-center gap-2 justify-center">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-sm text-green-300/60">等待中...</span>
          </div>
        </motion.div>
      </div>
    );
  }

  // 结算页面
  if (gamePhase === 'result') {
    const myResult = finalRankings.find(p => p.id === playerId);
    const myRank = finalRankings.findIndex(p => p.id === playerId) + 1;

    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-900 via-green-950 to-gray-900 flex flex-col items-center justify-center p-4 text-white">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="w-full max-w-sm"
        >
          <div className="text-center mb-6">
            <div className="text-6xl mb-2">
              {myRank === 1 ? '🏆' : myRank <= 3 ? '🎖️' : '🎯'}
            </div>
            <h2 className="text-3xl font-bold text-green-400">战斗结束</h2>
          </div>

          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-6 border border-green-500/20 text-center mb-4">
            <p className="text-4xl font-bold text-yellow-400 mb-2">第 {myRank} 名</p>
            <div className="grid grid-cols-3 gap-4 mt-4">
              <div>
                <p className="text-2xl font-bold text-green-400">{myResult?.kills || 0}</p>
                <p className="text-xs text-green-200/50">击杀</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-red-400">{myResult?.deaths || 0}</p>
                <p className="text-xs text-green-200/50">死亡</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-yellow-400">{myResult?.score || 0}</p>
                <p className="text-xs text-green-200/50">积分</p>
              </div>
            </div>
          </div>

          {/* 前5名 */}
          <div className="bg-white/5 backdrop-blur-md rounded-2xl p-4 border border-green-500/20">
            <h3 className="text-sm font-bold text-green-300 mb-2 text-center">排行榜</h3>
            {finalRankings.slice(0, 5).map((p, i) => (
              <div key={p.id} className={`flex items-center gap-2 py-1.5 px-2 rounded ${p.id === playerId ? 'bg-green-500/20' : ''}`}>
                <span className="text-lg w-6">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i+1}`}</span>
                <div className="w-4 h-4 rounded-full" style={{ backgroundColor: p.color }} />
                <span className="flex-1 text-sm truncate">{p.nickname}</span>
                <span className="text-xs text-yellow-400">{p.score}分</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  // 游戏页面
  return (
    <div className="h-screen bg-gray-950 flex flex-col overflow-hidden select-none" style={{ touchAction: 'none' }}>
      {/* 顶部状态栏 */}
      <div className="bg-black/60 backdrop-blur-sm px-4 py-2 flex justify-between items-center border-b border-green-500/20">
        <div className="flex items-center gap-2">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-lg font-bold border-2 border-white"
            style={{ backgroundColor: color }}
          >
            {playerNumber || '?'}
          </div>
          <div>
            <div className="font-bold text-white text-sm">{nickname}</div>
            <div className="text-xs text-green-200/60">
              <span className="bg-green-500/30 text-green-300 px-1 rounded mr-1">{playerNumber}号</span>
              排名 #{rank}/{totalPlayers}
            </div>
          </div>
        </div>

        <div className={`text-xl font-mono font-bold ${timeLeft < 30 ? 'text-red-400 animate-pulse' : 'text-green-400'}`}>
          {formatTime(timeLeft)}
        </div>

        <div className="text-right">
          <div className="text-sm">
            <span className="text-green-400 font-bold">{kills}</span>
            <span className="text-white/30 mx-0.5">/</span>
            <span className="text-red-400">{deaths}</span>
          </div>
          <div className="text-xs text-yellow-400 font-bold">{score}分</div>
        </div>
      </div>

      {/* 生命值 */}
      <div className="px-4 py-1 bg-black/40 flex items-center gap-2">
        <span className="text-xs text-green-200/50">HP</span>
        <div className="flex-1 h-3 bg-gray-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${hp > 3 ? 'bg-green-500' : hp > 1 ? 'bg-yellow-500' : 'bg-red-500'}`}
            style={{ width: `${(hp / 5) * 100}%` }}
          />
        </div>
        <span className="text-xs text-white/70 font-mono">{hp}/5</span>
        {effects.length > 0 && (
          <div className="flex gap-1">
            {effects.includes('shield') && <span className="text-sm">🛡️</span>}
            {effects.includes('speed') && <span className="text-sm">⚡</span>}
            {effects.includes('rapid') && <span className="text-sm">🔥</span>}
            {effects.includes('triple') && <span className="text-sm">🔱</span>}
          </div>
        )}
      </div>

      {/* 游戏区域 */}
      <div className="flex-1 flex items-end justify-between px-6 pb-6 relative">
        {/* 小地图雷达（右上角） */}
        <div className="absolute top-2 right-2 z-10">
          <canvas
            ref={miniMapRef}
            className="rounded-full border-2 border-green-500/40 shadow-lg shadow-green-500/20"
          />
        </div>

        {/* 死亡遮罩 */}
        {!alive && (
          <div className="absolute inset-0 bg-red-900/50 backdrop-blur-sm flex items-center justify-center z-20">
            <div className="text-center">
              <div className="text-6xl mb-4">💀</div>
              <p className="text-2xl font-bold text-red-400">已阵亡</p>
              <p className="text-lg text-white mt-2">{respawnTimer > 0 ? `${respawnTimer}秒后复活` : '复活中...'}</p>
            <p className="text-sm text-white/50 mt-1">复活后3秒无敌</p>
            </div>
          </div>
        )}

        {/* 左侧摇杆 */}
        <div
          ref={joystickRef}
          className="w-36 h-36 rounded-full bg-white/5 border-2 border-green-500/30 flex items-center justify-center relative"
          onTouchStart={handleJoystickStart}
          onTouchMove={handleJoystickMove}
          onTouchEnd={handleJoystickEnd}
          onMouseDown={handleJoystickStart}
          onMouseMove={handleJoystickMove}
          onMouseUp={handleJoystickEnd}
        >
          <div className="w-16 h-16 rounded-full bg-green-500/40 border-2 border-green-400/60 shadow-lg shadow-green-500/20" />
          {/* 方向指示 */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="absolute top-2 text-green-400/40 text-xs">↑</span>
            <span className="absolute bottom-2 text-green-400/40 text-xs">↓</span>
            <span className="absolute left-2 text-green-400/40 text-xs">←</span>
            <span className="absolute right-2 text-green-400/40 text-xs">→</span>
          </div>
        </div>

        {/* 右侧射击按钮 */}
        <motion.button
          whileTap={{ scale: 0.85 }}
          onTouchStart={(e) => { e.preventDefault(); handleShoot(); }}
          className="w-28 h-28 rounded-full bg-gradient-to-br from-red-500 to-orange-600 flex items-center justify-center shadow-lg shadow-red-500/40 border-4 border-red-400/50 active:from-red-400 active:to-orange-500"
        >
          <span className="text-4xl">🔫</span>
        </motion.button>
      </div>

      {/* 通知 */}
      <div className="fixed top-16 left-0 right-0 flex flex-col items-center gap-2 z-50 pointer-events-none">
        <AnimatePresence>
          {notifications.map(n => (
            <motion.div
              key={n.id}
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className={`px-4 py-2 rounded-lg text-sm font-bold ${
                n.type === 'success' ? 'bg-green-500' : n.type === 'error' ? 'bg-red-500' : 'bg-blue-500'
              } text-white shadow-lg`}
            >
              {n.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
