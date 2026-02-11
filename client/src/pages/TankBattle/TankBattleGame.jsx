import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import socket from '../../socket';

const MAP_WIDTH = 3200;
const MAP_HEIGHT = 2000;
const TANK_SIZE = 24;

export default function TankBattleGame() {
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const animationRef = useRef(null);
  const containerRef = useRef(null);

  const [gameState, setGameState] = useState({
    players: [],
    bullets: [],
    powerups: [],
    obstacles: [],
    timeLeft: 300,
  });
  const [rankings, setRankings] = useState([]);
  const [killFeed, setKillFeed] = useState([]);
  const [showResult, setShowResult] = useState(false);
  const [finalRankings, setFinalRankings] = useState([]);
  const [canvasScale, setCanvasScale] = useState(1);
  const [qrCode, setQrCode] = useState('');

  // 击杀播报
  const addKillFeed = useCallback((killerName, victimName) => {
    const id = Date.now() + Math.random();
    setKillFeed(prev => [...prev.slice(-7), { id, killerName, victimName }]);
    setTimeout(() => {
      setKillFeed(prev => prev.filter(f => f.id !== id));
    }, 5000);
  }, []);

  useEffect(() => {
    // 获取二维码
    fetch('/api/tank-qrcode')
      .then(res => res.json())
      .then(data => setQrCode(data.qrcode))
      .catch(err => console.error('获取二维码失败:', err));

    socket.emit('tankGetState');

    socket.on('tankState', (data) => {
      if (data.status === 'waiting') {
        navigate('/tank-battle');
      }
    });

    socket.on('tankGameStarted', (data) => {
      setGameState(prev => ({
        ...prev,
        obstacles: data.obstacles || [],
      }));
    });

    socket.on('tankUpdate', (data) => {
      setGameState({
        players: data.players || [],
        bullets: data.bullets || [],
        powerups: data.powerups || [],
        obstacles: data.obstacles || [],
        timeLeft: data.timeLeft || 0,
      });

      // 排行榜（前10）
      if (data.players) {
        const sorted = [...data.players].sort((a, b) => b.score - a.score);
        setRankings(sorted.slice(0, 10));
      }
    });

    socket.on('tankKill', (data) => {
      addKillFeed(data.killerName, data.victimName);
    });

    socket.on('tankGameEnded', (data) => {
      setFinalRankings(data.rankings || []);
      setShowResult(true);
    });

    socket.on('tankGameReset', () => {
      navigate('/tank-battle');
    });

    return () => {
      socket.off('tankState');
      socket.off('tankGameStarted');
      socket.off('tankUpdate');
      socket.off('tankKill');
      socket.off('tankGameEnded');
      socket.off('tankGameReset');
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [navigate, addKillFeed]);

  // 计算画布缩放
  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current) {
        const containerW = containerRef.current.clientWidth;
        const containerH = containerRef.current.clientHeight;
        const scaleX = containerW / MAP_WIDTH;
        const scaleY = containerH / MAP_HEIGHT;
        setCanvasScale(Math.min(scaleX, scaleY));
      }
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Canvas渲染
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    canvas.width = MAP_WIDTH * canvasScale * dpr;
    canvas.height = MAP_HEIGHT * canvasScale * dpr;
    canvas.style.width = `${MAP_WIDTH * canvasScale}px`;
    canvas.style.height = `${MAP_HEIGHT * canvasScale}px`;
    ctx.setTransform(canvasScale * dpr, 0, 0, canvasScale * dpr, 0, 0);

    const render = () => {
      // 背景
      ctx.fillStyle = '#1a2a1a';
      ctx.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);

      // 网格
      ctx.strokeStyle = 'rgba(0,255,0,0.04)';
      ctx.lineWidth = 1;
      for (let x = 0; x < MAP_WIDTH; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, MAP_HEIGHT);
        ctx.stroke();
      }
      for (let y = 0; y < MAP_HEIGHT; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(MAP_WIDTH, y);
        ctx.stroke();
      }

      // 地图边框
      ctx.strokeStyle = '#00FF00';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, MAP_WIDTH - 4, MAP_HEIGHT - 4);

      // 障碍物
      gameState.obstacles.forEach(ob => {
        ctx.fillStyle = ob.color || '#696969';
        ctx.globalAlpha = ob.type === 'bush' ? 0.5 : 1;
        ctx.fillRect(ob.x - ob.width/2, ob.y - ob.height/2, ob.width, ob.height);
        ctx.globalAlpha = 1;

        // 障碍物边框
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.strokeRect(ob.x - ob.width/2, ob.y - ob.height/2, ob.width, ob.height);
      });

      // 道具
      gameState.powerups.forEach(pu => {
        // 发光圈
        ctx.beginPath();
        ctx.arc(pu.x, pu.y, 18, 0, Math.PI * 2);
        ctx.fillStyle = pu.color + '30';
        ctx.fill();
        ctx.strokeStyle = pu.color;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 图标
        ctx.font = '20px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pu.emoji, pu.x, pu.y);
      });

      // 子弹
      gameState.bullets.forEach(bullet => {
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = bullet.color || '#FFD700';
        ctx.fill();
        // 子弹拖尾
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 6, 0, Math.PI * 2);
        ctx.fillStyle = (bullet.color || '#FFD700') + '40';
        ctx.fill();
      });

      // 坦克
      gameState.players.forEach((player) => {
        if (!player.alive) return;

        const { x, y, angle, color, nickname, hp, hasShield, invincible, effects, isAI, maxHp } = player;
        const hpMax = maxHp || 5;
        const isRealPlayer = !isAI;

        ctx.save();
        ctx.translate(x, y);

        // 真人玩家高亮标记（底部光圈）
        if (isRealPlayer) {
          ctx.beginPath();
          ctx.arc(0, 0, TANK_SIZE + 14, 0, Math.PI * 2);
          ctx.strokeStyle = '#FFD700';
          ctx.lineWidth = 3;
          ctx.shadowColor = '#FFD700';
          ctx.shadowBlur = 15;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // 无敌闪烁效果
        if (invincible) {
          ctx.globalAlpha = 0.5 + Math.sin(Date.now() / 100) * 0.3;
        }

        // 护盾圈
        if (hasShield) {
          ctx.beginPath();
          ctx.arc(0, 0, TANK_SIZE + 8, 0, Math.PI * 2);
          ctx.strokeStyle = '#00BFFF';
          ctx.lineWidth = 3;
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 效果光环
        if (effects && effects.length > 0) {
          ctx.beginPath();
          ctx.arc(0, 0, TANK_SIZE + 4, 0, Math.PI * 2);
          ctx.strokeStyle = effects.includes('speed') ? '#FFD700' :
                           effects.includes('rapid') ? '#FF4500' :
                           effects.includes('triple') ? '#9400D3' : 'transparent';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // 坦克身体
        ctx.rotate(angle);

        // 履带
        ctx.fillStyle = '#333';
        ctx.fillRect(-TANK_SIZE, -TANK_SIZE - 4, TANK_SIZE * 2, 6);
        ctx.fillRect(-TANK_SIZE, TANK_SIZE - 2, TANK_SIZE * 2, 6);

        // 车身
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(-TANK_SIZE + 2, -TANK_SIZE + 4, TANK_SIZE * 2 - 4, TANK_SIZE * 2 - 8, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 炮塔
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, TANK_SIZE * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 炮管
        ctx.fillStyle = '#555';
        ctx.fillRect(TANK_SIZE * 0.3, -3, TANK_SIZE * 0.8, 6);
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 1;
        ctx.strokeRect(TANK_SIZE * 0.3, -3, TANK_SIZE * 0.8, 6);

        ctx.restore();

        // 血条
        const barWidth = isRealPlayer ? 44 : 36;
        const barY = y - TANK_SIZE - 16;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(x - barWidth/2 - 1, barY - 1, barWidth + 2, 7);
        const hpRatio = hp / hpMax;
        ctx.fillStyle = hpRatio > 0.6 ? '#00FF00' : hpRatio > 0.3 ? '#FFD700' : '#FF0000';
        ctx.fillRect(x - barWidth/2, barY, barWidth * hpRatio, 5);

        // 昵称
        const fontSize = isRealPlayer ? 12 : 9;
        ctx.font = `bold ${fontSize}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        if (isRealPlayer) {
          // 真人玩家：大型闪烁编号箭头（▼ + 编号）方便定位
          const pulse = 0.7 + Math.sin(Date.now() / 200) * 0.3;
          const arrowY = barY - 28;
          
          // 箭头背景
          ctx.globalAlpha = pulse;
          ctx.fillStyle = '#FFD700';
          ctx.font = 'bold 18px Arial';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 4;
          ctx.strokeText('▼', x, arrowY + 10);
          ctx.fillText('▼', x, arrowY + 10);
          
          // 编号圆圈
          ctx.beginPath();
          ctx.arc(x, arrowY - 6, 12, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = '#FFD700';
          ctx.lineWidth = 2;
          ctx.stroke();
          
          // 编号数字
          ctx.fillStyle = '#FFF';
          ctx.font = 'bold 12px Arial';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(player.playerNumber || '', x, arrowY - 6);
          ctx.globalAlpha = 1;
          
          // 金色昵称
          ctx.font = 'bold 12px Arial';
          ctx.textBaseline = 'bottom';
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 3;
          ctx.strokeText(nickname?.slice(0, 6) || '', x, barY - 3);
          ctx.fillStyle = '#FFD700';
          ctx.fillText(nickname?.slice(0, 6) || '', x, barY - 3);
        } else {
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 2;
          ctx.font = 'bold 9px Arial';
          ctx.textBaseline = 'bottom';
          ctx.strokeText(nickname?.slice(0, 5) || '', x, barY - 2);
          ctx.fillStyle = '#AAA';
          ctx.fillText(nickname?.slice(0, 5) || '', x, barY - 2);
        }
      });

      // 真人玩家数量标注（左上角）
      const realPlayers = gameState.players.filter(p => !p.isAI && p.alive);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(10, 10, 160, 26 + realPlayers.length * 18);
      ctx.fillStyle = '#FFD700';
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('真人玩家 (' + realPlayers.length + ')', 18, 14);
      realPlayers.forEach((p, i) => {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(26, 40 + i * 18, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF';
        ctx.font = '11px Arial';
        ctx.fillText(p.nickname?.slice(0, 8) + '  K:' + p.kills + ' D:' + p.deaths, 36, 34 + i * 18);
      });

      animationRef.current = requestAnimationFrame(render);
    };

    render();
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [gameState, canvasScale]);

  const formatTime = (s) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleReset = () => {
    socket.emit('tankReset');
  };

  return (
    <div className="h-screen bg-gray-950 flex overflow-hidden">
      {/* 左侧排行榜 */}
      <div className="w-48 bg-black/60 backdrop-blur-sm p-3 flex flex-col border-r border-green-500/20">
        <h2 className="text-sm font-bold text-green-400 mb-2 text-center">🏆 排行榜</h2>
        <div className="flex-1 overflow-y-auto space-y-1">
          {rankings.map((p, i) => (
            <div key={p.id} className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs
              ${i === 0 ? 'bg-yellow-500/20 text-yellow-300' :
                i === 1 ? 'bg-gray-400/20 text-gray-300' :
                i === 2 ? 'bg-amber-700/20 text-amber-400' :
                'bg-black/20 text-white/70'}`}>
              <span className="font-bold w-4">{i + 1}</span>
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
              <span className="truncate flex-1">{p.nickname?.slice(0, 5)}</span>
              <span className="font-mono text-green-400">{p.kills}</span>
              <span className="text-white/30">/</span>
              <span className="font-mono text-red-400">{p.deaths}</span>
            </div>
          ))}
        </div>

        {/* 游戏信息 */}
        <div className="mt-2 pt-2 border-t border-green-500/20 text-center">
          <div className={`text-2xl font-bold font-mono ${gameState.timeLeft < 30 ? 'text-red-400 animate-pulse' : 'text-green-400'}`}>
            {formatTime(gameState.timeLeft)}
          </div>
          <div className="text-xs text-green-200/50 mt-1">
            {gameState.players.length} 名战士
          </div>
          <button
            onClick={handleReset}
            className="mt-2 w-full text-xs bg-red-500/20 hover:bg-red-500/40 text-red-300 py-1.5 rounded border border-red-500/30 transition"
          >
            结束游戏
          </button>

          {/* 扫码加入 */}
          <div className="mt-3 pt-3 border-t border-green-500/20 text-center">
            <h3 className="text-xs font-bold text-cyan-400 mb-1">📱 扫码加入</h3>
            {qrCode ? (
              <img src={qrCode} alt="QR Code" className="w-24 h-24 mx-auto bg-white p-1 rounded-lg" />
            ) : (
              <div className="w-24 h-24 mx-auto bg-white/10 rounded-lg animate-pulse" />
            )}
            <p className="text-[10px] text-green-200/50 mt-1">随时加入战斗</p>
          </div>
        </div>
      </div>

      {/* 中间画布 */}
      <div ref={containerRef} className="flex-1 flex items-center justify-center bg-gray-950 p-2">
        <canvas ref={canvasRef} className="rounded-lg shadow-2xl shadow-green-500/10" />
      </div>

      {/* 右侧击杀播报 */}
      <div className="w-52 bg-black/60 backdrop-blur-sm p-3 flex flex-col border-l border-green-500/20">
        <h2 className="text-sm font-bold text-red-400 mb-2 text-center">💀 击杀播报</h2>
        <div className="flex-1 overflow-hidden space-y-1">
          <AnimatePresence mode="popLayout">
            {killFeed.map(feed => (
              <motion.div
                key={feed.id}
                initial={{ opacity: 0, x: 50, scale: 0.8 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -50, scale: 0.8 }}
                transition={{ duration: 0.2 }}
                className="bg-red-900/30 rounded px-2 py-1.5 text-xs border border-red-500/20"
              >
                <span className="text-green-300 font-bold">{feed.killerName?.slice(0, 6)}</span>
                <span className="text-white/40 mx-1">击杀</span>
                <span className="text-red-300">{feed.victimName?.slice(0, 6)}</span>
              </motion.div>
            ))}
          </AnimatePresence>
          {killFeed.length === 0 && (
            <div className="text-center text-white/20 text-xs py-4">
              等待战斗开始...
            </div>
          )}
        </div>
      </div>

      {/* 结算弹窗 */}
      <AnimatePresence>
        {showResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.8, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-gradient-to-b from-gray-900 to-gray-950 rounded-3xl p-8 max-w-lg w-full mx-4 border border-green-500/30 shadow-2xl"
            >
              <h2 className="text-4xl font-bold text-center mb-6 bg-gradient-to-r from-green-400 to-emerald-300 bg-clip-text text-transparent">
                🏆 战斗结束
              </h2>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {finalRankings.slice(0, 15).map((p, i) => (
                  <div key={p.id} className={`flex items-center gap-3 px-4 py-2 rounded-lg
                    ${i === 0 ? 'bg-yellow-500/20 border border-yellow-500/30' :
                      i === 1 ? 'bg-gray-400/20 border border-gray-400/30' :
                      i === 2 ? 'bg-amber-700/20 border border-amber-500/30' :
                      'bg-white/5'}`}>
                    <span className="text-2xl font-bold w-8 text-center">
                      {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}`}
                    </span>
                    <div className="w-6 h-6 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="flex-1 font-bold text-white">{p.nickname}</span>
                    <div className="text-right text-sm">
                      <span className="text-green-400 font-mono">{p.kills}杀</span>
                      <span className="text-white/30 mx-1">/</span>
                      <span className="text-red-400 font-mono">{p.deaths}死</span>
                    </div>
                    <span className="text-yellow-400 font-bold ml-2">{p.score}分</span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleReset}
                className="mt-6 w-full py-3 text-lg font-bold bg-gradient-to-r from-green-500 to-emerald-500 rounded-xl text-white hover:from-green-400 hover:to-emerald-400 transition"
              >
                返回大厅
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
