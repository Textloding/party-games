import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import socket from '../../socket'

function TugMobile() {
  const [stage, setStage] = useState('join') // join, waiting, playing, ended
  const [nickname, setNickname] = useState('')
  const [team, setTeam] = useState(null) // red, blue
  const [gameStatus, setGameStatus] = useState('waiting')
  const [countdown, setCountdown] = useState(0)
  const [shakeCount, setShakeCount] = useState(0)
  const [winner, setWinner] = useState(null)
  const [isShaking, setIsShaking] = useState(false)
  const [myTeamWon, setMyTeamWon] = useState(null)
  const [showPermissionModal, setShowPermissionModal] = useState(false)
  const [permissionLoading, setPermissionLoading] = useState(false)
  
  const lastShakeTime = useRef(0)
  const lastAcceleration = useRef({ x: 0, y: 0, z: 0 })
  const shakeThreshold = 15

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

  // 请求传感器权限
  const requestPermission = useCallback(async () => {
    if (typeof DeviceMotionEvent !== 'undefined' && 
        typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const permission = await DeviceMotionEvent.requestPermission()
        return permission === 'granted'
      } catch (e) {
        console.error('传感器权限请求失败:', e)
        return false
      }
    }
    return true
  }, [])

  // Socket事件监听
  useEffect(() => {
    socket.on('tugJoinSuccess', (data) => {
      setTeam(data.team)
      setStage('waiting')
    })

    socket.on('tugJoinError', (message) => {
      alert(message)
    })

    socket.on('tugGameStarted', () => {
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

    socket.on('tugGameEnded', (data) => {
      setStage('ended')
      setWinner(data.winner)
      setMyTeamWon(data.winner === team)
      // 震动反馈
      if (navigator.vibrate) {
        if (data.winner === team) {
          navigator.vibrate([100, 50, 100, 50, 100])
        } else {
          navigator.vibrate([500])
        }
      }
    })

    socket.on('tugGameReset', () => {
      setStage('join')
      setGameStatus('waiting')
      setNickname('')
      setTeam(null)
      setShakeCount(0)
      setWinner(null)
    })

    return () => {
      socket.off('tugJoinSuccess')
      socket.off('tugJoinError')
      socket.off('tugGameStarted')
      socket.off('tugGameEnded')
      socket.off('tugGameReset')
    }
  }, [team])

  // 摇晃检测
  useEffect(() => {
    if (stage !== 'playing') return

    const handleMotion = (event) => {
      const { accelerationIncludingGravity } = event
      if (!accelerationIncludingGravity) return

      const { x, y, z } = accelerationIncludingGravity
      const deltaX = Math.abs(x - lastAcceleration.current.x)
      const deltaY = Math.abs(y - lastAcceleration.current.y)
      const deltaZ = Math.abs(z - lastAcceleration.current.z)
      
      const totalDelta = deltaX + deltaY + deltaZ
      
      if (totalDelta > shakeThreshold) {
        const now = Date.now()
        if (now - lastShakeTime.current > 100) { // 防抖
          lastShakeTime.current = now
          setShakeCount(prev => prev + 1)
          setIsShaking(true)
          
          // 发送摇晃事件
          socket.emit('tugShake', { power: totalDelta })
          
          // 震动反馈
          if (navigator.vibrate) {
            navigator.vibrate(30)
          }
          
          setTimeout(() => setIsShaking(false), 100)
        }
      }
      
      lastAcceleration.current = { x, y, z }
    }

    window.addEventListener('devicemotion', handleMotion)
    return () => window.removeEventListener('devicemotion', handleMotion)
  }, [stage])

  // 点击也可以触发（备用）
  const handleTap = useCallback(() => {
    if (stage !== 'playing') return
    
    const now = Date.now()
    if (now - lastShakeTime.current > 50) {
      lastShakeTime.current = now
      setShakeCount(prev => prev + 1)
      setIsShaking(true)
      socket.emit('tugShake', { power: 20 })
      if (navigator.vibrate) {
        navigator.vibrate(20)
      }
      setTimeout(() => setIsShaking(false), 100)
    }
  }, [stage])

  const handleJoin = async (selectedTeam) => {
    if (!nickname.trim()) {
      alert('请输入昵称')
      return
    }
    
    await requestPermission()
    socket.emit('tugJoinGame', { nickname: nickname.trim(), team: selectedTeam })
  }

  return (
    <div className={`min-h-screen flex flex-col ${
      team === 'red' ? 'bg-gradient-to-b from-red-900 to-red-950' : 
      team === 'blue' ? 'bg-gradient-to-b from-blue-900 to-blue-950' : 
      'bg-squid-dark'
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
              className="bg-gray-900 border-2 border-yellow-500 rounded-2xl p-6 max-w-sm w-full"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <div className="text-center">
                <div className="text-5xl mb-4">📱</div>
                <h3 className="text-2xl font-bold text-white mb-2">需要传感器权限</h3>
                <p className="text-white/70 mb-6">
                  摇晃手机为队伍加油！请允许访问运动传感器
                </p>
                <button
                  className="w-full py-3 bg-yellow-500 hover:bg-yellow-600 text-black font-bold rounded-xl mb-3 transition-colors"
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
              💪 摇晃拔河
            </h1>
            
            <input
              type="text"
              placeholder="输入你的昵称"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:outline-none focus:border-squid-pink mb-6"
              maxLength={10}
            />
            
            <p className="text-white/60 text-center mb-4">选择你的队伍</p>
            
            <div className="grid grid-cols-2 gap-4">
              <button
                className="bg-red-600 hover:bg-red-500 text-white font-bold py-6 rounded-xl text-xl transition-all active:scale-95"
                onClick={() => handleJoin('red')}
              >
                🔴 红队
              </button>
              <button
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-6 rounded-xl text-xl transition-all active:scale-95"
                onClick={() => handleJoin('blue')}
              >
                🔵 蓝队
              </button>
            </div>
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
            <div className="text-6xl mb-4">
              {team === 'red' ? '🔴' : '🔵'}
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">{nickname}</h2>
            <p className={`text-xl font-bold mb-4 ${team === 'red' ? 'text-red-400' : 'text-blue-400'}`}>
              {team === 'red' ? '红队' : '蓝队'}
            </p>
            <p className="text-white/60 mb-6">等待游戏开始...</p>
            
            <div className="animate-pulse">
              <div className="w-16 h-16 bg-white/20 rounded-full mx-auto flex items-center justify-center">
                <div className="w-12 h-12 bg-white/30 rounded-full flex items-center justify-center">
                  <div className="w-8 h-8 bg-white/40 rounded-full" />
                </div>
              </div>
            </div>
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
            className={`text-9xl font-black ${team === 'red' ? 'text-red-400' : 'text-blue-400'}`}
            key={countdown}
            initial={{ scale: 2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
          >
            {countdown}
          </motion.div>
        </motion.div>
      )}

      {/* 游戏中 - 摇晃界面 */}
      {stage === 'playing' && (
        <motion.div 
          className={`flex-1 flex flex-col items-center justify-center p-6 ${isShaking ? 'shake-animation' : ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          onClick={handleTap}
        >
          <div className="text-center">
            <motion.div 
              className="text-8xl mb-4"
              animate={{ 
                scale: isShaking ? [1, 1.3, 1] : 1,
                rotate: isShaking ? [0, -10, 10, 0] : 0
              }}
              transition={{ duration: 0.2 }}
            >
              {team === 'red' ? '🔴' : '🔵'}
            </motion.div>
            
            <h2 className="text-4xl font-black text-white mb-4">
              疯狂摇晃！
            </h2>
            
            <p className="text-white/60 text-lg mb-8">
              摇晃手机或点击屏幕
            </p>
            
            <div className={`text-6xl font-black mb-4 ${team === 'red' ? 'text-red-400' : 'text-blue-400'}`}>
              {shakeCount}
            </div>
            <p className="text-white/40">摇晃次数</p>
          </div>
          
          {/* 摇晃提示动画 */}
          <motion.div 
            className="absolute bottom-20 text-white/30 text-6xl"
            animate={{ 
              x: [-20, 20, -20],
              rotate: [-15, 15, -15]
            }}
            transition={{ 
              repeat: Infinity, 
              duration: 0.5,
              ease: 'easeInOut'
            }}
          >
            📱
          </motion.div>
        </motion.div>
      )}

      {/* 游戏结束 */}
      {stage === 'ended' && (
        <motion.div 
          className="flex-1 flex flex-col items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        >
          <div className="card-squid text-center">
            <div className="text-8xl mb-4">
              {myTeamWon ? '🎉' : winner === 'draw' ? '🤝' : '😢'}
            </div>
            
            <h2 className={`text-4xl font-black mb-4 ${
              winner === 'red' ? 'text-red-400' : 
              winner === 'blue' ? 'text-blue-400' : 
              'text-yellow-400'
            }`}>
              {winner === 'red' ? '红队获胜！' : 
               winner === 'blue' ? '蓝队获胜！' : 
               '平局！'}
            </h2>
            
            <p className="text-white/60 text-xl mb-4">
              {myTeamWon ? '恭喜你！你的队伍赢了！' : 
               winner === 'draw' ? '势均力敌！' :
               '下次再接再厉！'}
            </p>
            
            <div className="text-white/40">
              你的摇晃次数: <span className="text-white font-bold">{shakeCount}</span>
            </div>
          </div>
        </motion.div>
      )}

      <style>{`
        .shake-animation {
          animation: shake 0.1s ease-in-out;
        }
        
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-5px); }
          75% { transform: translateX(5px); }
        }
      `}</style>
    </div>
  )
}

export default TugMobile
