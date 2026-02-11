import { useState, useEffect, useRef, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import socket from '../socket'

function Game() {
  const location = useLocation()
  const navigate = useNavigate()
  const { difficulty = 'easy', duration = 60, virtualPlayerCount = 1, lives = 1 } = location.state || {}
  
  const [gameStatus, setGameStatus] = useState('waiting') // waiting, countdown, playing, ended
  const [players, setPlayers] = useState([])
  const [dollFacing, setDollFacing] = useState('back')
  const [qrCode, setQrCode] = useState('')
  const [mobileUrl, setMobileUrl] = useState('')
  const [countdown, setCountdown] = useState(3)
  const [timeLeft, setTimeLeft] = useState(duration)
  const [finishedPlayers, setFinishedPlayers] = useState([])
  const [eliminatedPlayers, setEliminatedPlayers] = useState([])
  const [explosions, setExplosions] = useState([])
  const [speedMultiplier, setSpeedMultiplier] = useState(1)
  const [scanningPlayers, setScanningPlayers] = useState([]) // 扫描中的玩家
  const [playerMoving, setPlayerMoving] = useState({}) // 玩家移动状态
  
  const audioRef = useRef(null)
  const movingTimeoutRef = useRef({}) // 移动超时计时器
  const countdownAudioRef = useRef(null)
  const gunAudioRef = useRef(null)

  // 获取二维码
  useEffect(() => {
    fetch('/api/qrcode')
      .then(res => res.json())
      .then(data => {
        setQrCode(data.qrcode)
        setMobileUrl(data.url)
      })
      .catch(err => console.error('获取二维码失败:', err))
  }, [])

  // 设置游戏配置
  useEffect(() => {
    socket.emit('setGameConfig', { difficulty, duration, virtualPlayerCount, lives })
  }, [difficulty, duration, virtualPlayerCount, lives])

  // Socket事件监听
  useEffect(() => {
    socket.on('playerJoined', (data) => {
      setPlayers(prev => [...prev, {
        id: data.id,
        nickname: data.nickname,
        color: data.color,
        position: data.position,
        status: 'waiting'
      }])
    })

    socket.on('playerLeft', (data) => {
      setPlayers(prev => prev.filter(p => p.id !== data.playerId))
    })

    socket.on('playerMoved', (data) => {
      setPlayers(prev => prev.map(p => 
        p.id === data.playerId 
          ? { ...p, position: data.position }
          : p
      ))
      
      // 标记玩家正在移动
      setPlayerMoving(prev => ({ ...prev, [data.playerId]: true }))
      
      // 清除之前的超时
      if (movingTimeoutRef.current[data.playerId]) {
        clearTimeout(movingTimeoutRef.current[data.playerId])
      }
      
      // 300ms后标记为停止
      movingTimeoutRef.current[data.playerId] = setTimeout(() => {
        setPlayerMoving(prev => ({ ...prev, [data.playerId]: false }))
      }, 300)
    })

    socket.on('gameStarted', (data) => {
      setGameStatus('countdown')
      setTimeLeft(data.duration)
      // 倒计时
      let count = 3
      setCountdown(count)
      const countdownInterval = setInterval(() => {
        count--
        setCountdown(count)
        if (count <= 0) {
          clearInterval(countdownInterval)
          setGameStatus('playing')
        }
      }, 1000)
    })

    socket.on('dollTurn', (data) => {
      setDollFacing(data.facing)
      if (data.speedMultiplier) {
        setSpeedMultiplier(data.speedMultiplier)
      }
      
      // 播放音效
      if (audioRef.current) {
        if (data.facing === 'back') {
          // 重置到开头再播放
          audioRef.current.currentTime = 0
          audioRef.current.playbackRate = data.speedMultiplier || 1
          
          // 监听音频播放结束事件，通知服务器
          audioRef.current.onended = () => {
            socket.emit('audioEnded')
          }
          
          audioRef.current.play().catch(e => console.log('Audio play error:', e))
          // 清除扫描线
          setScanningPlayers([])
        } else {
          audioRef.current.pause()
          audioRef.current.onended = null // 清除监听器
          // 转头时触发扫描效果
          setScanningPlayers(players.filter(p => p.status === 'playing').map(p => p.id))
        }
      }
    })

    socket.on('playerRespawn', (data) => {
      // 玩家被击中但还有生命，重置位置
      setPlayers(prev => prev.map(p => 
        p.id === data.playerId 
          ? { ...p, position: data.position, lives: data.livesRemaining }
          : p
      ))
      
      // 添加爆炸效果（击中特效）
      setExplosions(prev => [...prev, {
        id: Date.now() + Math.random(),
        x: data.position.x,
        y: data.position.y
      }])
      
      // 播放枪声
      if (gunAudioRef.current) {
        gunAudioRef.current.currentTime = 0
        gunAudioRef.current.play()
      }
    })

    socket.on('playerEliminated', (data) => {
      setPlayers(prev => prev.map(p => 
        p.id === data.playerId 
          ? { ...p, status: 'eliminated' }
          : p
      ))
      setEliminatedPlayers(prev => [...prev, data])
      
      // 添加爆炸效果
      setExplosions(prev => [...prev, {
        id: Date.now(),
        x: data.position.x,
        y: data.position.y
      }])
      
      // 播放枪声
      if (gunAudioRef.current) {
        gunAudioRef.current.currentTime = 0
        gunAudioRef.current.play()
      }
      
      // 移除爆炸效果
      setTimeout(() => {
        setExplosions(prev => prev.filter(e => e.id !== Date.now()))
      }, 500)
    })

    socket.on('playerFinished', (data) => {
      setPlayers(prev => prev.map(p => 
        p.id === data.playerId 
          ? { ...p, status: 'finished' }
          : p
      ))
      setFinishedPlayers(prev => [...prev, data])
    })

    socket.on('gameEnded', (data) => {
      setGameStatus('ended')
      setFinishedPlayers(data.winners)
      if (audioRef.current) {
        audioRef.current.pause()
      }
    })

    socket.on('gameReset', () => {
      navigate('/')
    })

    return () => {
      socket.off('playerJoined')
      socket.off('playerLeft')
      socket.off('playerMoved')
      socket.off('gameStarted')
      socket.off('dollTurn')
      socket.off('playerRespawn')
      socket.off('playerEliminated')
      socket.off('playerFinished')
      socket.off('gameEnded')
      socket.off('gameReset')
    }
  }, [navigate])

  // 游戏计时器
  useEffect(() => {
    if (gameStatus !== 'playing') return
    
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [gameStatus])

  const handleStartGame = () => {
    if (players.length < 1) {
      alert('至少需要1名玩家才能开始游戏')
      return
    }
    socket.emit('startGame')
  }

  const handleBackHome = () => {
    socket.emit('resetGame')
    navigate('/')
  }

  const difficultyNames = {
    easy: '简单',
    medium: '中等',
    hard: '困难'
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* 音频元素 */}
      <audio ref={audioRef} src="/audio/mugunghwa.mp3" preload="auto" />
      <audio ref={countdownAudioRef} src="/audio/countdown.mp3" preload="auto" />
      <audio ref={gunAudioRef} src="/audio/gunshot.mp3" preload="auto" />

      {/* 顶部信息栏 */}
      <div className="bg-gradient-to-r from-black/70 via-black/50 to-black/70 backdrop-blur-md p-4 flex justify-between items-center border-b border-squid-pink/30">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold text-squid-pink neon-text">123木头人</h1>
          <span className="px-3 py-1 bg-squid-pink/20 border border-squid-pink/50 rounded-full text-squid-pink font-medium">
            {difficultyNames[difficulty]} 模式
          </span>
        </div>
        
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <svg className="w-5 h-5 text-squid-pink" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <span className="text-2xl font-bold text-squid-pink">{players.length}</span>
          </div>
          
          {gameStatus === 'playing' && (
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-white/60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className={`text-2xl font-bold ${timeLeft <= 10 ? 'text-red-500 neon-text animate-pulse' : 'text-green-400'}`}>
                {timeLeft}s
              </span>
            </div>
          )}
          
          <button 
            onClick={handleBackHome}
            className="px-4 py-2 bg-white/10 hover:bg-squid-pink/30 border border-white/20 hover:border-squid-pink/50 rounded-lg text-white transition-all cursor-pointer"
          >
            返回首页
          </button>
        </div>
      </div>

      <div className="flex-1 flex">
        {/* 游戏区域 */}
        <div className="flex-1 relative">
          {/* 扫描线效果 - 电影风格 */}
          {dollFacing === 'front' && players.filter(p => p.status === 'playing').length > 0 && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 9999 }}>
              <defs>
                <filter id="scanGlow">
                  <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                  <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
              </defs>
              {players.filter(p => p.status === 'playing').map((player) => {
                const dollX = 50;
                const dollY = 12;
                const playerX = (player.position.x / 800) * 100;
                const playerY = (player.position.y / 900) * 100;
                const isMoving = playerMoving[player.id];
                const lineColor = isMoving ? '#ff0000' : '#00ff00';
                
                return (
                  <g key={`scan-${player.id}`}>
                    <line
                      x1={`${dollX}%`}
                      y1={`${dollY}%`}
                      x2={`${playerX}%`}
                      y2={`${playerY}%`}
                      stroke={lineColor}
                      strokeWidth={isMoving ? 4 : 2}
                      opacity={isMoving ? 0.9 : 0.5}
                      filter="url(#scanGlow)"
                    />
                    <rect
                      x={`${playerX - 2}%`}
                      y={`${playerY - 3}%`}
                      width="4%"
                      height="6%"
                      fill="none"
                      stroke={lineColor}
                      strokeWidth={isMoving ? 3 : 1.5}
                      opacity={isMoving ? 1 : 0.6}
                      filter="url(#scanGlow)"
                    />
                    {isMoving && (
                      <text
                        x={`${playerX}%`}
                        y={`${playerY - 5}%`}
                        textAnchor="middle"
                        fill="#ff0000"
                        fontSize="12"
                        fontWeight="bold"
                        filter="url(#scanGlow)"
                      >
                        LOCKED
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
          {/* 游戏场地 */}
          <div className="game-arena sand-texture w-full h-full relative overflow-hidden">
            {/* 天空 - 渐变更丰富 */}
            <div className="absolute top-0 left-0 right-0 h-[25%] bg-gradient-to-b from-indigo-900 via-purple-800 to-orange-400">
              {/* 远处山脉 */}
              <div className="absolute bottom-0 left-0 right-0 h-16">
                <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 20">
                  <path d="M0 20 L0 15 Q10 5 20 12 Q30 8 40 14 Q50 6 60 10 Q70 4 80 12 Q90 8 100 15 L100 20 Z" fill="rgba(0,0,0,0.3)" />
                </svg>
              </div>
            </div>
            
            {/* 跑道标记线 */}
            <div className="absolute top-[30%] left-0 right-0 h-px bg-white/20" />
            <div className="absolute top-[45%] left-0 right-0 h-px bg-white/20" />
            <div className="absolute top-[60%] left-0 right-0 h-px bg-white/20" />
            <div className="absolute top-[75%] left-0 right-0 h-px bg-white/20" />
            
            {/* 状态指示牌 - 显眼位置 */}
            {gameStatus === 'playing' && (
              <motion.div 
                className="absolute top-[3%] right-[5%] z-50"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                key={dollFacing}
              >
                <div 
                  className={`text-4xl font-black py-4 px-10 rounded-2xl shadow-2xl border-4 ${
                    dollFacing === 'front' 
                      ? 'bg-gradient-to-br from-red-600 to-red-700 text-white border-red-400 animate-pulse' 
                      : 'bg-gradient-to-br from-green-500 to-green-600 text-white border-green-300'
                  }`}
                  style={{ 
                    textShadow: '2px 2px 4px rgba(0,0,0,0.5)',
                    boxShadow: dollFacing === 'front' 
                      ? '0 0 30px rgba(239,68,68,0.6), 0 10px 40px rgba(0,0,0,0.3)' 
                      : '0 0 30px rgba(34,197,94,0.6), 0 10px 40px rgba(0,0,0,0.3)'
                  }}
                >
                  {dollFacing === 'front' ? '停！' : '跑！'}
                </div>
              </motion.div>
            )}

            {/* 终点线 */}
            <div className="finish-line absolute top-[6%] left-0 right-0 h-6 z-10 shadow-lg" />
            <div className="absolute top-[1%] left-[5%] z-10">
              <div className="bg-gradient-to-r from-red-600 to-red-500 text-white text-lg font-bold py-2 px-4 rounded-lg shadow-lg border-2 border-white/50">
                🏁 终点
              </div>
            </div>

            {/* 娃娃 - 简洁设计 */}
            <motion.div 
              className="absolute top-[6%] left-1/2 -translate-x-1/2 z-20"
              animate={{ rotateY: dollFacing === 'front' ? 0 : 180 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
            >
              <div className={`relative ${dollFacing === 'back' ? 'doll-singing' : ''}`} style={{ transform: 'scale(0.65)' }}>
                {/* 娃娃身体 */}
                <div className="relative">
                  {/* 头发 */}
                  <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-16 h-5 bg-gray-900 rounded-t-full" />
                  <div className="absolute top-0 left-1 w-2 h-10 bg-gray-800 rounded-full transform -rotate-6" />
                  <div className="absolute top-0 right-1 w-2 h-10 bg-gray-800 rounded-full transform rotate-6" />
                  
                  {/* 头 */}
                  <div className="w-16 h-16 bg-gradient-to-b from-[#fcd9b6] to-[#f5c39b] rounded-full border-2 border-[#e8b88a] relative shadow-md">
                    {dollFacing === 'front' && (
                      <>
                        <div className="absolute top-5 left-3 w-3 h-3 bg-gray-900 rounded-full" />
                        <div className="absolute top-5 right-3 w-3 h-3 bg-gray-900 rounded-full" />
                        <div className="absolute top-7 left-1 w-2 h-1.5 bg-pink-300/60 rounded-full" />
                        <div className="absolute top-7 right-1 w-2 h-1.5 bg-pink-300/60 rounded-full" />
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-2 h-1 bg-red-400 rounded-full" />
                      </>
                    )}
                  </div>
                  
                  {/* 身体 */}
                  <div className="w-14 h-20 bg-gradient-to-b from-orange-500 to-orange-600 rounded-b-2xl mx-auto -mt-1 relative shadow-md">
                    <div className="absolute -left-2 top-1 w-3 h-10 bg-orange-500 rounded-full" />
                    <div className="absolute -right-2 top-1 w-3 h-10 bg-orange-500 rounded-full" />
                  </div>
                  
                  {/* 腿 */}
                  <div className="flex justify-center gap-1 -mt-0.5">
                    <div className="w-4 h-8 bg-[#fcd9b6] rounded-b-md" />
                    <div className="w-4 h-8 bg-[#fcd9b6] rounded-b-md" />
                  </div>
                </div>
                
              </div>
            </motion.div>

            {/* 玩家小人 */}
            <AnimatePresence>
              {players.map((player) => (
                <motion.div
                  key={player.id}
                  className={`absolute transform -translate-x-1/2 -translate-y-1/2 ${
                    player.status === 'eliminated' ? 'opacity-40 grayscale' : ''
                  }`}
                  style={{ 
                    left: `${(player.position.x / 800) * 100}%`,
                    top: `${(player.position.y / 900) * 100}%`,
                    zIndex: Math.floor(player.position.y)
                  }}
                  initial={{ scale: 0, y: 20 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0, rotate: 90 }}
                  transition={{ type: 'spring', damping: 12 }}
                >
                  {/* 小人 - 简洁圆点风格 */}
                  <div className="relative">
                    {/* 圆点代表玩家 */}
                    <div 
                      className="w-4 h-4 rounded-full border-2 border-white/80 shadow-lg"
                      style={{ 
                        backgroundColor: player.color,
                        boxShadow: `0 0 8px ${player.color}, 0 2px 4px rgba(0,0,0,0.3)`
                      }}
                    />
                    {/* 昵称 */}
                    <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs bg-black/80 text-white px-2 py-0.5 rounded-full whitespace-nowrap font-medium shadow-lg border border-white/20">
                      {player.nickname}
                    </div>
                    
                    {/* 完成标记 */}
                    {player.status === 'finished' && (
                      <motion.div 
                        className="absolute -top-8 left-1/2 -translate-x-1/2"
                        animate={{ y: [0, -3, 0] }}
                        transition={{ repeat: Infinity, duration: 1 }}
                      >
                        <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                        </svg>
                      </motion.div>
                    )}
                    
                    {/* 淘汰标记 */}
                    {player.status === 'eliminated' && (
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2">
                        <svg className="w-5 h-5 text-red-500" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                        </svg>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {/* 爆炸效果 - 增强 */}
            <AnimatePresence>
              {explosions.map((exp) => (
                <motion.div
                  key={exp.id}
                  className="absolute pointer-events-none z-30"
                  style={{ 
                    left: `${(exp.x / 800) * 100}%`,
                    top: `${(exp.y / 900) * 100}%`,
                    transform: 'translate(-50%, -50%)'
                  }}
                  initial={{ scale: 0, opacity: 1 }}
                  animate={{ scale: 4, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6 }}
                >
                  <div className="w-20 h-20 relative">
                    <div className="absolute inset-0 bg-red-500 rounded-full" />
                    <div className="absolute inset-2 bg-orange-400 rounded-full" />
                    <div className="absolute inset-4 bg-yellow-300 rounded-full" />
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {/* 起跑线 - 增强 */}
            <div className="absolute bottom-[6%] left-0 right-0">
              <div className="h-3 bg-gradient-to-r from-white/30 via-white/60 to-white/30" />
              <div className="h-1 bg-white/80" />
            </div>
            <div className="absolute bottom-[2%] left-1/2 -translate-x-1/2">
              <div className="bg-black/60 text-white text-lg font-bold py-1 px-4 rounded-full border border-white/30">
                起跑线
              </div>
            </div>
          </div>

          {/* 倒计时覆盖层 */}
          {gameStatus === 'countdown' && (
            <motion.div 
              className="absolute inset-0 bg-black/80 flex items-center justify-center z-50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="text-center">
                <motion.div
                  className="text-[12rem] font-black text-squid-pink neon-text"
                  key={countdown}
                  initial={{ scale: 2, opacity: 0, rotate: -10 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={{ type: 'spring', damping: 10 }}
                >
                  {countdown > 0 ? countdown : 'GO!'}
                </motion.div>
                <motion.p 
                  className="text-white/60 text-2xl mt-4"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.2 }}
                >
                  准备开始...
                </motion.p>
              </div>
            </motion.div>
          )}

          {/* 游戏结束覆盖层 */}
          {gameStatus === 'ended' && (
            <motion.div 
              className="absolute inset-0 bg-gradient-to-b from-black/90 to-black/80 flex items-center justify-center z-50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="absolute inset-0 scanlines opacity-20" />
              <motion.div 
                className="card-squid max-w-2xl w-full mx-4 text-center relative z-10"
                initial={{ scale: 0.8, y: 50 }}
                animate={{ scale: 1, y: 0 }}
                transition={{ type: 'spring', damping: 12 }}
              >
                <h2 className="text-5xl font-black text-squid-pink mb-8 neon-text">游戏结束!</h2>
                
                <div className="grid grid-cols-2 gap-6 mb-6">
                  {/* 完成玩家 */}
                  <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4">
                    <div className="flex items-center justify-center gap-2 mb-3">
                      <svg className="w-6 h-6 text-green-400" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                      </svg>
                      <h3 className="text-xl text-green-400 font-bold">完成 ({finishedPlayers.length})</h3>
                    </div>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {finishedPlayers.length > 0 ? finishedPlayers.map((p, i) => (
                        <div 
                          key={i}
                          className="flex items-center justify-between bg-white/5 rounded-lg p-2"
                        >
                          <div className="flex items-center gap-2">
                            <span className={`font-bold text-sm ${
                              i === 0 ? 'text-yellow-400' : i === 1 ? 'text-gray-300' : i === 2 ? 'text-amber-600' : 'text-white/60'
                            }`}>
                              #{i + 1}
                            </span>
                            <div 
                              className="w-5 h-5 rounded-full border border-white/30"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="text-white text-sm font-medium">{p.nickname}</span>
                          </div>
                          <span className="text-white/50 text-xs">
                            {(p.time / 1000).toFixed(1)}s
                          </span>
                        </div>
                      )) : (
                        <p className="text-white/40 text-sm py-2">无人完成</p>
                      )}
                    </div>
                  </div>
                  
                  {/* 淘汰玩家 */}
                  <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4">
                    <div className="flex items-center justify-center gap-2 mb-3">
                      <svg className="w-6 h-6 text-red-400" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                      </svg>
                      <h3 className="text-xl text-red-400 font-bold">淘汰 ({eliminatedPlayers.length})</h3>
                    </div>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {eliminatedPlayers.length > 0 ? eliminatedPlayers.map((p, i) => (
                        <div 
                          key={i}
                          className="flex items-center gap-2 bg-white/5 rounded-lg p-2"
                        >
                          <div 
                            className="w-5 h-5 rounded-full border border-white/30 opacity-50"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="text-white/60 text-sm">{p.nickname}</span>
                        </div>
                      )) : (
                        <p className="text-white/40 text-sm py-2">无人淘汰</p>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* 统计 */}
                <div className="flex justify-center gap-8 mb-6 text-white/60">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-green-400">{finishedPlayers.length}</div>
                    <div className="text-sm">完成</div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-red-400">{eliminatedPlayers.length}</div>
                    <div className="text-sm">淘汰</div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-white">{players.length}</div>
                    <div className="text-sm">总人数</div>
                  </div>
                </div>
                
                <button 
                  onClick={handleBackHome}
                  className="btn-squid cursor-pointer"
                >
                  返回首页
                </button>
              </motion.div>
            </motion.div>
          )}
        </div>

        {/* 右侧面板 */}
        <div className="w-80 bg-gradient-to-b from-black/60 to-black/40 backdrop-blur-md p-4 flex flex-col border-l border-squid-pink/20">
          {/* 二维码 */}
          <div className="card-squid mb-4 text-center">
            <div className="flex items-center justify-center gap-2 mb-3">
              <svg className="w-5 h-5 text-squid-pink" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
              </svg>
              <h3 className="text-lg font-bold text-white">扫码加入</h3>
            </div>
            {qrCode ? (
              <img src={qrCode} alt="QR Code" className="w-44 h-44 mx-auto bg-white p-2 rounded-xl shadow-lg" />
            ) : (
              <div className="w-44 h-44 mx-auto bg-white/10 rounded-xl animate-pulse" />
            )}
            <p className="text-white/40 text-xs mt-2 break-all px-2">{mobileUrl}</p>
          </div>

          {/* 玩家列表 */}
          <div className="card-squid flex-1 overflow-hidden flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-squid-pink" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <h3 className="text-lg font-bold text-white">玩家列表</h3>
              </div>
              <span className="bg-squid-pink/20 text-squid-pink text-sm font-bold px-2 py-0.5 rounded-full">
                {players.length}
              </span>
            </div>
            <div className="overflow-y-auto space-y-2" style={{ maxHeight: '220px' }}>
              {players.map((player) => (
                <motion.div 
                  key={player.id}
                  className={`flex items-center gap-2 p-2 rounded-lg transition-all ${
                    player.status === 'eliminated' 
                      ? 'bg-red-500/20 border border-red-500/30' 
                      : player.status === 'finished'
                      ? 'bg-green-500/20 border border-green-500/30'
                      : 'bg-white/5 border border-white/10 hover:border-white/20'
                  }`}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                >
                  <div 
                    className="w-7 h-7 rounded-full flex-shrink-0 border-2 border-white/30"
                    style={{ backgroundColor: player.color }}
                  />
                  <span className="text-white truncate flex-1 font-medium">{player.nickname}</span>
                  {player.status === 'eliminated' && (
                    <svg className="w-4 h-4 text-red-400" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                    </svg>
                  )}
                  {player.status === 'finished' && (
                    <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
                    </svg>
                  )}
                </motion.div>
              ))}
              {players.length === 0 && (
                <div className="text-center py-8">
                  <svg className="w-12 h-12 text-white/20 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-white/40">等待玩家加入...</p>
                </div>
              )}
            </div>
          </div>

          {/* 开始按钮 */}
          {gameStatus === 'waiting' && (
            <motion.button
              className="btn-squid w-full mt-4 text-lg cursor-pointer flex items-center justify-center gap-2"
              onClick={handleStartGame}
              disabled={players.length < 1}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              开始游戏
            </motion.button>
          )}
        </div>
      </div>
    </div>
  )
}

export default Game
