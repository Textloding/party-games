import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import socket from '../../socket'

function RaceMobile() {
  const [stage, setStage] = useState('join') // join, waiting, playing, finished
  const [nickname, setNickname] = useState('')
  const [selectedColor, setSelectedColor] = useState('#ff0000')
  const [gameStatus, setGameStatus] = useState('waiting')
  const [countdown, setCountdown] = useState(0)
  const [currentItem, setCurrentItem] = useState(null)
  const [speed, setSpeed] = useState(0)
  const [lap, setLap] = useState(1)
  const [totalLaps, setTotalLaps] = useState(3)
  const [rank, setRank] = useState(null)
  const [effect, setEffect] = useState(null)
  const [itemsEnabled, setItemsEnabled] = useState(true)
  const [showPermissionModal, setShowPermissionModal] = useState(false)
  const [permissionLoading, setPermissionLoading] = useState(false)
  
  const lastTapTime = useRef(0)
  const lastShakeTime = useRef(0)
  const lastAcceleration = useRef({ x: 0, y: 0, z: 0 })

  // 页面加载时检查并请求权限
  useEffect(() => {
    const needsPermission = typeof DeviceMotionEvent !== 'undefined' && 
                           typeof DeviceMotionEvent.requestPermission === 'function'
    if (needsPermission) {
      setShowPermissionModal(true)
    }
  }, [])

  // 请求传感器权限
  const requestSensorPermission = async () => {
    setPermissionLoading(true)
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && 
          typeof DeviceMotionEvent.requestPermission === 'function') {
        await DeviceMotionEvent.requestPermission()
      }
      setShowPermissionModal(false)
    } catch (e) {
      console.log('权限请求失败:', e)
      alert('请允许传感器权限以获得最佳游戏体验')
    }
    setPermissionLoading(false)
  }

  const colors = [
    '#ff0000', '#00ff00', '#0088ff', '#ffff00', 
    '#ff00ff', '#00ffff', '#ff8800', '#8800ff'
  ]

  const itemInfo = {
    boost: { icon: '🚀', name: '加速', color: 'bg-orange-500' },
    banana: { icon: '🍌', name: '香蕉皮', color: 'bg-yellow-500' },
    freeze: { icon: '❄️', name: '冰冻', color: 'bg-cyan-500' },
    shield: { icon: '🛡️', name: '护盾', color: 'bg-blue-500' },
    lightning: { icon: '⚡', name: '闪电', color: 'bg-purple-500' },
  }

  // 请求传感器权限
  const requestPermission = useCallback(async () => {
    if (typeof DeviceMotionEvent !== 'undefined' && 
        typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        await DeviceMotionEvent.requestPermission()
      } catch (e) {
        console.log('传感器权限请求失败')
      }
    }
  }, [])

  // Socket事件监听
  useEffect(() => {
    socket.on('raceJoinSuccess', (data) => {
      setTotalLaps(data.laps || 3)
      setItemsEnabled(data.itemsEnabled !== false)
      setStage('waiting')
    })

    socket.on('raceJoinError', (message) => {
      alert(message)
    })

    socket.on('raceGameStarted', (data) => {
      setTotalLaps(data.laps || 3)
      setItemsEnabled(data.itemsEnabled !== false)
      setGameStatus('playing')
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
    })

    socket.on('raceItemPickup', (data) => {
      setCurrentItem(data.item)
      if (navigator.vibrate) navigator.vibrate(50)
    })

    socket.on('raceEffectApplied', (data) => {
      setEffect(data.effect)
      if (navigator.vibrate) {
        if (data.effect === 'frozen') navigator.vibrate([200, 100, 200])
        else if (data.effect === 'slowed') navigator.vibrate([100, 50, 100])
      }
      setTimeout(() => setEffect(null), data.duration || 2000)
    })

    socket.on('raceSpeedUpdate', (data) => {
      setSpeed(data.speed)
      setLap(data.lap)
    })

    socket.on('raceYouFinished', (data) => {
      setStage('finished')
      setRank(data.rank)
      if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 100])
    })

    socket.on('raceGameEnded', () => {
      setGameStatus('ended')
    })

    socket.on('raceGameReset', () => {
      setStage('join')
      setGameStatus('waiting')
      setNickname('')
      setCurrentItem(null)
      setSpeed(0)
      setLap(1)
      setRank(null)
      setEffect(null)
    })

    return () => {
      socket.off('raceJoinSuccess')
      socket.off('raceJoinError')
      socket.off('raceGameStarted')
      socket.off('raceItemPickup')
      socket.off('raceEffectApplied')
      socket.off('raceSpeedUpdate')
      socket.off('raceYouFinished')
      socket.off('raceGameEnded')
      socket.off('raceGameReset')
    }
  }, [])

  // 加速逻辑 - 摇晃检测
  useEffect(() => {
    if (stage !== 'playing' || effect === 'frozen') return

    const handleMotion = (event) => {
      const { accelerationIncludingGravity } = event
      if (!accelerationIncludingGravity) return

      const { x, y, z } = accelerationIncludingGravity
      const deltaX = Math.abs(x - lastAcceleration.current.x)
      const deltaY = Math.abs(y - lastAcceleration.current.y)
      const deltaZ = Math.abs(z - lastAcceleration.current.z)
      
      const totalDelta = deltaX + deltaY + deltaZ
      
      if (totalDelta > 12) {
        const now = Date.now()
        if (now - lastShakeTime.current > 80) {
          lastShakeTime.current = now
          socket.emit('raceAccelerate', { power: Math.min(30, totalDelta) })
          if (navigator.vibrate) navigator.vibrate(15)
        }
      }
      
      lastAcceleration.current = { x, y, z }
    }

    window.addEventListener('devicemotion', handleMotion)
    return () => window.removeEventListener('devicemotion', handleMotion)
  }, [stage, effect])

  // 点击加速
  const handleTap = useCallback(() => {
    if (stage !== 'playing' || effect === 'frozen') return
    
    const now = Date.now()
    if (now - lastTapTime.current > 50) {
      lastTapTime.current = now
      socket.emit('raceAccelerate', { power: 15 })
      if (navigator.vibrate) navigator.vibrate(10)
    }
  }, [stage, effect])

  // 使用道具
  const handleUseItem = useCallback(() => {
    if (!currentItem || stage !== 'playing') return
    socket.emit('raceUseItem')
    setCurrentItem(null)
    if (navigator.vibrate) navigator.vibrate([30, 20, 30])
  }, [currentItem, stage])

  const handleJoin = async () => {
    if (!nickname.trim()) {
      alert('请输入昵称')
      return
    }
    await requestPermission()
    socket.emit('raceJoinGame', { nickname: nickname.trim(), color: selectedColor })
  }

  return (
    <div className={`min-h-screen flex flex-col bg-gradient-to-b from-gray-900 to-gray-950 ${
      effect === 'frozen' ? 'frozen-effect' : ''
    }`}>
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
              className="bg-gray-900 border-2 border-green-500 rounded-2xl p-6 max-w-sm w-full"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <div className="text-center">
                <div className="text-5xl mb-4">🏎️</div>
                <h3 className="text-2xl font-bold text-white mb-2">需要传感器权限</h3>
                <p className="text-white/70 mb-6">
                  摇晃手机加速赛车！请允许访问运动传感器
                </p>
                <button
                  className="w-full py-3 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl mb-3 transition-colors"
                  onClick={requestSensorPermission}
                  disabled={permissionLoading}
                >
                  {permissionLoading ? '请求中...' : '✅ 允许访问传感器'}
                </button>
                <button
                  className="w-full py-2 text-white/50 text-sm"
                  onClick={() => setShowPermissionModal(false)}
                >
                  跳过（可点击屏幕代替）
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 加入游戏 */}
      {stage === 'join' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="card-squid w-full max-w-sm">
            <h1 className="text-3xl font-black text-white text-center mb-6">
              🏎️ 道具赛车
            </h1>
            
            <input
              type="text"
              placeholder="输入你的车手名"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-green-500 mb-4"
              maxLength={10}
            />
            
            <p className="text-white/60 text-center mb-3">选择赛车颜色</p>
            
            <div className="flex flex-wrap justify-center gap-2 mb-6">
              {colors.map(color => (
                <button
                  key={color}
                  className={`w-10 h-10 rounded-full transition-all ${
                    selectedColor === color 
                      ? 'ring-4 ring-white scale-110' 
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                  onClick={() => setSelectedColor(color)}
                />
              ))}
            </div>
            
            <button
              className="btn-squid w-full"
              onClick={handleJoin}
            >
              加入比赛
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
              className="w-20 h-20 rounded-full mx-auto mb-4 flex items-center justify-center text-4xl"
              style={{ backgroundColor: selectedColor }}
            >
              🏎️
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">{nickname}</h2>
            <p className="text-white/60 mb-6">等待比赛开始...</p>
            
            <div className="animate-pulse">
              <div className="w-16 h-16 bg-green-500/30 rounded-full mx-auto flex items-center justify-center">
                <div className="w-12 h-12 bg-green-500/50 rounded-full flex items-center justify-center">
                  <div className="w-8 h-8 bg-green-500 rounded-full" />
                </div>
              </div>
            </div>
            
            <p className="text-white/40 text-sm mt-6">
              {totalLaps}圈 | {itemsEnabled ? '道具模式' : '竞速模式'}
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
            className="text-9xl font-black text-green-400"
            key={countdown}
            initial={{ scale: 2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
          >
            {countdown}
          </motion.div>
        </motion.div>
      )}

      {/* 游戏中 - 控制界面 */}
      {stage === 'playing' && (
        <div className="flex-1 flex flex-col" onClick={handleTap}>
          {/* 顶部信息栏 */}
          <div className="p-4 bg-black/50 flex justify-between items-center">
            <div className="text-white">
              <span className="text-green-400 font-bold">圈 {lap}/{totalLaps}</span>
            </div>
            <div className="text-white font-mono">
              速度: <span className="text-yellow-400">{speed.toFixed(0)}</span>
            </div>
          </div>

          {/* 效果提示 */}
          <AnimatePresence>
            {effect && (
              <motion.div 
                className={`p-3 text-center text-white font-bold ${
                  effect === 'frozen' ? 'bg-cyan-600' : 
                  effect === 'slowed' ? 'bg-purple-600' : 
                  effect === 'boost' ? 'bg-orange-600' : 'bg-blue-600'
                }`}
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                {effect === 'frozen' && '❄️ 被冰冻了！'}
                {effect === 'slowed' && '⚡ 被闪电击中！'}
                {effect === 'boost' && '🚀 加速中！'}
                {effect === 'shield' && '🛡️ 护盾保护中'}
              </motion.div>
            )}
          </AnimatePresence>

          {/* 主加速区域 */}
          <div className={`flex-1 flex flex-col items-center justify-center ${
            effect === 'frozen' ? 'opacity-50' : ''
          }`}>
            <motion.div 
              className="text-center"
              animate={{ scale: effect === 'frozen' ? 1 : [1, 1.05, 1] }}
              transition={{ repeat: Infinity, duration: 0.5 }}
            >
              <div className="text-8xl mb-4">🏎️</div>
              <h2 className="text-3xl font-black text-white mb-2">
                {effect === 'frozen' ? '被冰冻！' : '疯狂点击！'}
              </h2>
              <p className="text-white/60">
                {effect === 'frozen' ? '等待解冻...' : '摇晃手机或点击屏幕加速'}
              </p>
            </motion.div>
          </div>

          {/* 道具栏 */}
          {itemsEnabled && (
            <div className="p-4 bg-black/50">
              <div className="flex justify-center">
                {currentItem ? (
                  <motion.button
                    className={`w-20 h-20 rounded-xl flex flex-col items-center justify-center ${itemInfo[currentItem.type]?.color || 'bg-gray-600'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleUseItem()
                    }}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    whileTap={{ scale: 0.9 }}
                  >
                    <span className="text-3xl">{itemInfo[currentItem.type]?.icon || '?'}</span>
                    <span className="text-white text-xs mt-1">{itemInfo[currentItem.type]?.name || '道具'}</span>
                  </motion.button>
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-white/10 border-2 border-dashed border-white/30 flex items-center justify-center">
                    <span className="text-white/40 text-sm">无道具</span>
                  </div>
                )}
              </div>
              <p className="text-white/40 text-xs text-center mt-2">
                {currentItem ? '点击道具使用' : '撞道具箱获取'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* 完赛 */}
      {stage === 'finished' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="card-squid text-center">
            <div className="text-8xl mb-4">
              {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : '🏁'}
            </div>
            
            <h2 className="text-4xl font-black text-white mb-2">
              {rank === 1 ? '冠军！' : rank === 2 ? '亚军！' : rank === 3 ? '季军！' : '完赛！'}
            </h2>
            
            <p className="text-white/60 text-xl mb-4">
              第 {rank} 名
            </p>
            
            <p className="text-white/40">
              等待其他选手完赛...
            </p>
          </div>
        </motion.div>
      )}

      <style>{`
        .frozen-effect {
          animation: freeze-shake 0.1s infinite;
          filter: hue-rotate(180deg) saturate(1.5);
        }
        
        @keyframes freeze-shake {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(2px); }
        }
      `}</style>
    </div>
  )
}

export default RaceMobile
