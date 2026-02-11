import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import socket from '../socket'

function Mobile() {
  const [stage, setStage] = useState('join') // join, waiting, playing, finished, eliminated
  const [nickname, setNickname] = useState('')
  const [selectedColor, setSelectedColor] = useState('')
  const [colors, setColors] = useState([])
  const [gameStatus, setGameStatus] = useState('waiting')
  const [difficulty, setDifficulty] = useState('easy')
  const [dollFacing, setDollFacing] = useState('back')
  const [isMoving, setIsMoving] = useState(false)
  const [position, setPosition] = useState({ x: 400, y: 550 })
  const [rank, setRank] = useState(null)
  const [finishTime, setFinishTime] = useState(null)
  const [countdown, setCountdown] = useState(0)
  const [moveDirection, setMoveDirection] = useState('forward')
  const [livesRemaining, setLivesRemaining] = useState(null) // 剩余生命
  const [showHitEffect, setShowHitEffect] = useState(false) // 被击中特效
  const [isInvincible, setIsInvincible] = useState(false) // 无敌状态
  const [sensorPermission, setSensorPermission] = useState({ motion: false, orientation: false })
  const [permissionLoading, setPermissionLoading] = useState(false)
  const [showPermissionModal, setShowPermissionModal] = useState(false)
  
  // 陀螺仪和加速度计
  const lastShakeTime = useRef(0)
  const lastAcceleration = useRef({ x: 0, y: 0, z: 0 })
  const gyroRef = useRef({ alpha: 0, beta: 0, gamma: 0 })

  // 页面加载时检查并请求权限
  useEffect(() => {
    const needsPermission = typeof DeviceMotionEvent !== 'undefined' && 
                           typeof DeviceMotionEvent.requestPermission === 'function'
    if (needsPermission && !sensorPermission.motion) {
      setShowPermissionModal(true)
    }
  }, [])

  // 请求传感器权限
  const requestSensorPermission = async () => {
    setPermissionLoading(true)
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && 
          typeof DeviceMotionEvent.requestPermission === 'function') {
        const motionPermission = await DeviceMotionEvent.requestPermission()
        setSensorPermission(prev => ({ ...prev, motion: motionPermission === 'granted' }))
      }
      if (typeof DeviceOrientationEvent !== 'undefined' && 
          typeof DeviceOrientationEvent.requestPermission === 'function') {
        const orientationPermission = await DeviceOrientationEvent.requestPermission()
        setSensorPermission(prev => ({ ...prev, orientation: orientationPermission === 'granted' }))
      }
      setShowPermissionModal(false)
    } catch (e) {
      console.log('权限请求失败:', e)
      alert('请允许传感器权限以获得最佳游戏体验')
    }
    setPermissionLoading(false)
  }
  
  // 获取颜色列表
  useEffect(() => {
    fetch('/api/colors')
      .then(res => res.json())
      .then(data => {
        setColors(data.colors)
        setSelectedColor(data.colors[Math.floor(Math.random() * data.colors.length)])
      })
  }, [])

  // Socket事件监听
  useEffect(() => {
    socket.on('joinSuccess', (data) => {
      setPosition(data.position)
      // 如果游戏已在进行中，直接进入游戏界面
      if (data.gameStatus === 'playing') {
        setGameStatus('playing')
        setDollFacing(data.dollFacing || 'back')
        setStage('playing')
      } else {
        setStage('waiting')
      }
    })

    socket.on('joinError', (message) => {
      alert(message)
    })

    socket.on('configUpdated', (data) => {
      setDifficulty(data.difficulty)
    })

    socket.on('gameStarted', (data) => {
      setDifficulty(data.difficulty)
      setGameStatus('playing')
      // 只有已加入的玩家才进入倒计时和游戏，新玩家保持在join界面
      if (stage === 'waiting') {
        let count = 3
        setCountdown(count)
        const countdownInterval = setInterval(() => {
          count--
          setCountdown(count)
          if (count <= 0) {
            clearInterval(countdownInterval)
            setStage('playing')
          }
        }, 1000)
      }
    })

    socket.on('dollTurn', (data) => {
      setDollFacing(data.facing)
    })

    socket.on('playerMoved', (data) => {
      if (data.playerId === socket.id) {
        setPosition(data.position)
      }
    })

    socket.on('youWereHit', (data) => {
      // 被击中但还有生命，重置回起点
      setLivesRemaining(data.livesRemaining)
      setShowHitEffect(true)
      setIsInvincible(true)
      // 震动反馈
      if (navigator.vibrate) {
        navigator.vibrate([100, 50, 100])
      }
      // 2秒后隐藏击中特效
      setTimeout(() => {
        setShowHitEffect(false)
      }, 2000)
      // 无敌时间结束
      setTimeout(() => {
        setIsInvincible(false)
      }, data.invincibleDuration || 3000)
    })

    socket.on('youAreEliminated', () => {
      setStage('eliminated')
      setLivesRemaining(0)
      // 震动反馈
      if (navigator.vibrate) {
        navigator.vibrate([200, 100, 200, 100, 200])
      }
    })

    socket.on('youFinished', (data) => {
      setStage('finished')
      setRank(data.rank)
      setFinishTime(data.time)
      // 震动反馈
      if (navigator.vibrate) {
        navigator.vibrate([100, 50, 100])
      }
    })

    socket.on('gameEnded', () => {
      setGameStatus('ended')
    })

    socket.on('gameReset', () => {
      setStage('join')
      setGameStatus('waiting')
      setNickname('')
      setPosition({ x: 400, y: 550 })
    })

    return () => {
      socket.off('joinSuccess')
      socket.off('joinError')
      socket.off('configUpdated')
      socket.off('gameStarted')
      socket.off('dollTurn')
      socket.off('playerMoved')
      socket.off('youWereHit')
      socket.off('youAreEliminated')
      socket.off('youFinished')
      socket.off('gameEnded')
      socket.off('gameReset')
    }
  }, [])

  // 处理移动
  const handleMove = useCallback((direction = 'forward') => {
    if (stage !== 'playing' || gameStatus !== 'playing') return
    
    setIsMoving(true)
    socket.emit('playerMove', { direction })
    
    // 短暂延迟后停止移动状态
    setTimeout(() => {
      setIsMoving(false)
    }, 100)
  }, [stage, gameStatus])

  // 处理停止移动
  const handleStop = useCallback(() => {
    setIsMoving(false)
    socket.emit('playerStop')
  }, [])

  // 简单模式：点击屏幕
  const handleTap = useCallback(() => {
    if (difficulty === 'easy') {
      handleMove(moveDirection)
    }
  }, [difficulty, handleMove, moveDirection])

  // 中等模式：摇晃手机
  useEffect(() => {
    if (difficulty !== 'medium' || stage !== 'playing') return
    
    // iOS需要权限，检查是否已获取
    const needsPermission = typeof DeviceMotionEvent !== 'undefined' && 
                            typeof DeviceMotionEvent.requestPermission === 'function'
    if (needsPermission && !sensorPermission.motion) {
      console.log('中等模式需要加速度计权限，请点击“请求权限”按钮')
      return
    }

    const handleMotion = (event) => {
      const { accelerationIncludingGravity } = event
      if (!accelerationIncludingGravity) return

      const { x, y, z } = accelerationIncludingGravity
      const last = lastAcceleration.current
      
      const deltaX = Math.abs(x - last.x)
      const deltaY = Math.abs(y - last.y)
      const deltaZ = Math.abs(z - last.z)
      
      const shakeThreshold = 15
      const now = Date.now()
      
      if ((deltaX > shakeThreshold || deltaY > shakeThreshold || deltaZ > shakeThreshold) 
          && now - lastShakeTime.current > 100) {
        lastShakeTime.current = now
        handleMove(moveDirection)
      }
      
      lastAcceleration.current = { x, y, z }
    }

    window.addEventListener('devicemotion', handleMotion)
    return () => window.removeEventListener('devicemotion', handleMotion)
  }, [difficulty, stage, handleMove, moveDirection, sensorPermission.motion])

  // 困难模式：陀螺仪检测微小抖动
  useEffect(() => {
    if (difficulty !== 'hard' || stage !== 'playing') return
    
    // iOS需要权限，检查是否已获取
    const needsPermission = typeof DeviceOrientationEvent !== 'undefined' && 
                            typeof DeviceOrientationEvent.requestPermission === 'function'
    if (needsPermission && !sensorPermission.orientation) {
      console.log('困难模式需要陀螺仪权限，请点击“请求权限”按钮')
      return
    }

    const handleOrientation = (event) => {
      const { alpha, beta, gamma } = event
      const last = gyroRef.current
      
      const deltaAlpha = Math.abs(alpha - last.alpha)
      const deltaBeta = Math.abs(beta - last.beta)
      const deltaGamma = Math.abs(gamma - last.gamma)
      
      // 困难模式：很小的抖动就会触发移动
      const moveThreshold = 2
      const now = Date.now()
      
      if ((deltaAlpha > moveThreshold || deltaBeta > moveThreshold || deltaGamma > moveThreshold)
          && now - lastShakeTime.current > 50) {
        lastShakeTime.current = now
        handleMove(moveDirection)
      }
      
      gyroRef.current = { alpha, beta, gamma }
    }

    window.addEventListener('deviceorientation', handleOrientation)
    return () => window.removeEventListener('deviceorientation', handleOrientation)
  }, [difficulty, stage, handleMove, moveDirection, sensorPermission.orientation])

  // 加入游戏
  const handleJoin = () => {
    if (!nickname.trim()) {
      alert('请输入昵称')
      return
    }
    socket.emit('joinGame', {
      nickname: nickname.trim(),
      color: selectedColor
    })
  }

  const difficultyInfo = {
    easy: { name: '简单', desc: '疯狂点击屏幕前进！', color: '#22c55e' },
    medium: { name: '中等', desc: '摇晃手机前进！', color: '#eab308' },
    hard: { name: '困难', desc: '保持稳定，微小抖动前进！', color: '#ef4444' }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-squid-dark to-squid-teal flex flex-col">
      {/* 传感器权限弹窗 */}
      <AnimatePresence>
        {showPermissionModal && (
          <motion.div
            className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="bg-squid-dark border-2 border-squid-pink rounded-2xl p-6 max-w-sm w-full"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <div className="text-center">
                <div className="text-5xl mb-4">📱</div>
                <h3 className="text-2xl font-bold text-white mb-2">需要传感器权限</h3>
                <p className="text-white/70 mb-6">
                  为了获得最佳游戏体验，请允许访问设备的运动传感器（用于摇晃检测）
                </p>
                <button
                  className="btn-squid w-full mb-3"
                  onClick={requestSensorPermission}
                  disabled={permissionLoading}
                >
                  {permissionLoading ? '请求中...' : '✅ 允许访问传感器'}
                </button>
                <button
                  className="w-full py-2 text-white/50 text-sm"
                  onClick={() => setShowPermissionModal(false)}
                >
                  跳过（可能影响游戏体验）
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 加入游戏界面 */}
      {stage === 'join' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <h1 className="text-4xl font-black text-squid-pink mb-2 neon-text">鱿鱼游戏</h1>
          <h2 className="text-xl text-white/80 mb-8">123木头人</h2>
          
          <div className="card-squid w-full max-w-sm">
            <div className="mb-6">
              <label className="block text-white/80 mb-2">你的昵称</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="输入昵称"
                maxLength={10}
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-squid-pink"
              />
            </div>
            
            <div className="mb-6">
              <label className="block text-white/80 mb-2">选择颜色</label>
              <div className="grid grid-cols-5 gap-2">
                {colors.map((color) => (
                  <button
                    key={color}
                    className={`w-10 h-10 rounded-full transition-all cursor-pointer ${
                      selectedColor === color 
                        ? 'ring-4 ring-white scale-110 neon-box' 
                        : 'hover:scale-105 hover:ring-2 hover:ring-white/50'
                    }`}
                    style={{ backgroundColor: color, color: color }}
                    onClick={() => setSelectedColor(color)}
                  />
                ))}
              </div>
            </div>
            
            {/* 传感器权限授权 */}
            <div className="mb-6 p-4 bg-white/5 rounded-lg border border-white/10">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm">📱 传感器权限</p>
                  <p className="text-white/40 text-xs">中等/困难模式需要</p>
                </div>
                {sensorPermission.motion && sensorPermission.orientation ? (
                  <span className="text-green-400 text-sm">✅ 已授权</span>
                ) : permissionLoading ? (
                  <span className="text-white/60 text-sm">授权中...</span>
                ) : (
                  <button
                    className="bg-squid-pink hover:bg-pink-600 text-white px-4 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer active:scale-95 hover:shadow-lg hover:shadow-squid-pink/50"
                    onClick={requestSensorPermission}
                  >
                    点击授权
                  </button>
                )}
              </div>
            </div>
            
            <button
              className="btn-squid w-full"
              onClick={handleJoin}
            >
              加入游戏
            </button>
          </div>
        </motion.div>
      )}

      {/* 等待游戏开始 */}
      {stage === 'waiting' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="card-squid text-center">
            <div 
              className="w-24 h-24 rounded-full mx-auto mb-4 border-4 border-white/30"
              style={{ backgroundColor: selectedColor }}
            />
            <h2 className="text-2xl font-bold text-white mb-2">{nickname}</h2>
            <p className="text-white/60 mb-6">等待游戏开始...</p>
            
            <div className="animate-pulse">
              <div className="w-16 h-16 bg-squid-pink/30 rounded-full mx-auto flex items-center justify-center">
                <div className="w-12 h-12 bg-squid-pink/50 rounded-full flex items-center justify-center">
                  <div className="w-8 h-8 bg-squid-pink rounded-full" />
                </div>
              </div>
            </div>
            
            <p className="text-white/40 text-sm mt-6">
              难度: {difficultyInfo[difficulty]?.name || difficulty}
            </p>
          </div>
        </motion.div>
      )}

      {/* 倒计时 */}
      {stage === 'waiting' && countdown > 0 && (
        <motion.div 
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <motion.div
            className="text-9xl font-black text-squid-pink"
            key={countdown}
            initial={{ scale: 2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
          >
            {countdown}
          </motion.div>
        </motion.div>
      )}

      {/* 被击中特效 */}
      {showHitEffect && (
        <motion.div 
          className="fixed inset-0 bg-red-600/50 z-50 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="text-center"
            initial={{ scale: 0.5 }}
            animate={{ scale: 1 }}
          >
            <div className="text-6xl mb-4">💥</div>
            <div className="text-white text-2xl font-bold">被击中！</div>
            <div className="text-white/80 text-lg">剩余 {livesRemaining} ❤️</div>
            <div className="text-yellow-300 text-sm mt-2">重置回起点，3秒无敌</div>
          </motion.div>
        </motion.div>
      )}

      {/* 无敌状态提示 */}
      {isInvincible && !showHitEffect && stage === 'playing' && (
        <motion.div 
          className="fixed top-20 left-0 right-0 z-40 flex justify-center"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="bg-yellow-500/90 text-black font-bold px-6 py-2 rounded-full animate-pulse">
            🛡️ 无敌状态
          </div>
        </motion.div>
      )}

      {/* 游戏中界面 */}
      {stage === 'playing' && (
        <div className="flex-1 flex flex-col">
          {/* 状态栏 */}
          <div className={`p-4 text-center relative overflow-hidden ${
            dollFacing === 'front' ? 'danger-pulse' : 'safe-pulse'
          }`}>
            <div className="text-3xl font-black text-white neon-text relative z-10">
              {dollFacing === 'front' ? '停！不要动！' : '快跑！'}
            </div>
            {/* 显示剩余生命 */}
            {livesRemaining !== null && (
              <div className="absolute top-2 right-2 bg-black/50 px-2 py-1 rounded-full text-sm">
                {'❤️'.repeat(livesRemaining)}
              </div>
            )}
            <div className={`absolute inset-0 scanlines opacity-30`} />
          </div>

          {/* 难度提示 */}
          <div className="bg-black/70 p-3 text-center border-b border-white/10">
            <span 
              className="inline-block w-3 h-3 rounded-full mr-2 neon-box" 
              style={{ backgroundColor: difficultyInfo[difficulty]?.color, color: difficultyInfo[difficulty]?.color }}
            />
            <span className="text-white/90 font-medium">{difficultyInfo[difficulty]?.desc}</span>
          </div>

          {/* 操作区域 */}
          <div className="flex-1 flex flex-col">
            {/* 方向控制 */}
            <div className="flex justify-center gap-3 p-4 bg-black/50">
              <button
                className={`direction-btn px-6 py-3 rounded-xl text-white font-bold border-2 ${
                  moveDirection === 'left' 
                    ? 'bg-squid-pink border-squid-pink active' 
                    : 'bg-white/10 border-white/20 hover:border-white/40'
                }`}
                style={{ '--neon-color': '#ED1B76' }}
                onClick={() => setMoveDirection('left')}
              >
                ← 左
              </button>
              <button
                className={`direction-btn px-6 py-3 rounded-xl text-white font-bold border-2 ${
                  moveDirection === 'forward' 
                    ? 'bg-squid-pink border-squid-pink active' 
                    : 'bg-white/10 border-white/20 hover:border-white/40'
                }`}
                style={{ '--neon-color': '#ED1B76' }}
                onClick={() => setMoveDirection('forward')}
              >
                ↑ 前进
              </button>
              <button
                className={`direction-btn px-6 py-3 rounded-xl text-white font-bold border-2 ${
                  moveDirection === 'right' 
                    ? 'bg-squid-pink border-squid-pink active' 
                    : 'bg-white/10 border-white/20 hover:border-white/40'
                }`}
                style={{ '--neon-color': '#ED1B76' }}
                onClick={() => setMoveDirection('right')}
              >
                右 →
              </button>
            </div>

            {/* 点击区域（简单模式） */}
            {difficulty === 'easy' && (
              <motion.button
                className={`flex-1 flex items-center justify-center transition-all cursor-pointer ${
                  isMoving ? 'bg-squid-pink/30' : 'bg-gradient-to-b from-squid-dark to-black/80'
                } ${dollFacing === 'front' ? 'border-4 border-red-500 bg-red-900/30' : ''}`}
                onTouchStart={handleTap}
                onMouseDown={handleTap}
                whileTap={{ scale: 0.98, backgroundColor: 'rgba(237, 27, 118, 0.4)' }}
              >
                <div className="text-center">
                  <motion.div 
                    className="text-7xl mb-4"
                    animate={isMoving ? { scale: [1, 1.2, 1] } : {}}
                    transition={{ repeat: Infinity, duration: 0.3 }}
                  >
                    <svg className="w-20 h-20 mx-auto text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
                    </svg>
                  </motion.div>
                  <div className="text-2xl text-white font-bold neon-text">
                    {dollFacing === 'front' ? '不要点击！' : '疯狂点击！'}
                  </div>
                  {isMoving && (
                    <div className="text-squid-pink text-xl mt-3 font-bold">
                      <span className="inline-block w-2 h-2 bg-squid-pink rounded-full mr-1 animate-ping" />
                      移动中
                    </div>
                  )}
                </div>
              </motion.button>
            )}

            {/* 摇晃提示（中等模式） */}
            {difficulty === 'medium' && (
              <div className={`flex-1 flex items-center justify-center transition-all ${
                dollFacing === 'front' ? 'bg-red-900/40 border-4 border-red-500' : 'bg-gradient-to-b from-squid-dark to-black/80'
              }`}>
                <div className="text-center">
                  <motion.div 
                    className="mb-4"
                    animate={isMoving ? { rotate: [0, -15, 15, 0], scale: [1, 1.1, 1] } : {}}
                    transition={{ repeat: Infinity, duration: 0.3 }}
                  >
                    <svg className="w-20 h-20 mx-auto text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                  </motion.div>
                  <div className="text-2xl text-white font-bold neon-text">
                    {dollFacing === 'front' ? '保持静止！' : '摇晃手机！'}
                  </div>
                  {isMoving && (
                    <div className="text-squid-pink text-xl mt-3 font-bold">
                      <span className="inline-block w-2 h-2 bg-squid-pink rounded-full mr-1 animate-ping" />
                      移动中
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 陀螺仪提示（困难模式） */}
            {difficulty === 'hard' && (
              <div className={`flex-1 flex items-center justify-center transition-all ${
                dollFacing === 'front' ? 'bg-red-900/40 border-4 border-red-500' : 'bg-gradient-to-b from-squid-dark to-black/80'
              }`}>
                <div className="text-center">
                  <motion.div 
                    className="mb-4"
                    animate={isMoving ? { scale: [1, 1.05, 1] } : {}}
                    transition={{ repeat: Infinity, duration: 0.5 }}
                  >
                    <svg className="w-20 h-20 mx-auto text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </motion.div>
                  <div className="text-2xl text-white font-bold neon-text">
                    {dollFacing === 'front' ? '绝对不要动！' : '轻微抖动前进！'}
                  </div>
                  <div className="text-white/50 text-sm mt-2">
                    任何微小抖动都会被检测
                  </div>
                  {isMoving && (
                    <div className="text-squid-pink text-xl mt-3 font-bold">
                      <span className="inline-block w-2 h-2 bg-squid-pink rounded-full mr-1 animate-ping" />
                      移动中
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 警告 */}
          {dollFacing === 'front' && (
            <motion.div 
              className="bg-gradient-to-r from-red-700 via-red-600 to-red-700 p-4 text-center relative overflow-hidden"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="text-white font-bold text-xl neon-text relative z-10">
                娃娃正在看你！保持静止！
              </div>
              <motion.div 
                className="absolute inset-0 bg-red-500/30"
                animate={{ opacity: [0.3, 0.6, 0.3] }}
                transition={{ repeat: Infinity, duration: 0.5 }}
              />
            </motion.div>
          )}
        </div>
      )}

      {/* 被淘汰 */}
      {stage === 'eliminated' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-red-900/60 to-black/80 relative"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="absolute inset-0 scanlines opacity-20" />
          <motion.div
            initial={{ scale: 0, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 10 }}
            className="text-center relative z-10"
          >
            <motion.div 
              className="mb-6"
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ repeat: Infinity, duration: 2 }}
            >
              <svg className="w-24 h-24 mx-auto text-red-500" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" opacity="0" />
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
              </svg>
            </motion.div>
            <h2 className="text-4xl font-black text-red-500 mb-4 neon-text">你被淘汰了！</h2>
            <p className="text-white/60 text-lg">在娃娃转身时被发现移动</p>
          </motion.div>
        </motion.div>
      )}

      {/* 完成 */}
      {stage === 'finished' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-squid-dark to-green-900/30 relative"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="absolute inset-0 scanlines opacity-10" />
          <motion.div
            initial={{ scale: 0, y: 50 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', damping: 12 }}
            className="text-center relative z-10"
          >
            <motion.div 
              className="mb-6"
              animate={{ y: [0, -10, 0], rotate: [0, 5, -5, 0] }}
              transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
            >
              <svg className={`w-24 h-24 mx-auto ${rank === 1 ? 'text-yellow-400' : rank === 2 ? 'text-gray-300' : rank === 3 ? 'text-amber-600' : 'text-green-400'}`} fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
              </svg>
            </motion.div>
            <h2 className="text-4xl font-black text-green-400 mb-6 neon-text">恭喜到达终点！</h2>
            <div className="card-squid">
              <p className="text-4xl text-white font-black mb-3">第 {rank} 名</p>
              <div className="flex items-center justify-center gap-2 text-white/70">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>用时: {(finishTime / 1000).toFixed(1)} 秒</span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  )
}

export default Mobile
