import { useState, useEffect, useRef, useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import socket from '../../socket'

function TugGame() {
  const location = useLocation()
  const navigate = useNavigate()
  const { duration = 30, targetScore = 100 } = location.state || {}
  
  const [gameStatus, setGameStatus] = useState('waiting') // waiting, countdown, playing, ended
  const [redTeam, setRedTeam] = useState([])
  const [blueTeam, setBlueTeam] = useState([])
  const [ropePosition, setRopePosition] = useState(0) // -100 ~ 100, 0为中间
  const [qrCode, setQrCode] = useState('')
  const [mobileUrl, setMobileUrl] = useState('')
  const [countdown, setCountdown] = useState(3)
  const [timeLeft, setTimeLeft] = useState(duration)
  const [winner, setWinner] = useState(null)
  
  const audioRef = useRef(null)
  const cheerAudioRef = useRef(null)

  // 获取二维码
  useEffect(() => {
    fetch('/api/tug-qrcode')
      .then(res => res.json())
      .then(data => {
        setQrCode(data.qrcode)
        setMobileUrl(data.url)
      })
      .catch(err => console.error('获取二维码失败:', err))
  }, [])

  // 设置游戏配置
  useEffect(() => {
    socket.emit('tugSetConfig', { duration, targetScore })
  }, [duration, targetScore])

  // Socket事件监听
  useEffect(() => {
    socket.on('tugPlayerJoined', (data) => {
      if (data.team === 'red') {
        setRedTeam(prev => [...prev, data])
      } else {
        setBlueTeam(prev => [...prev, data])
      }
    })

    socket.on('tugPlayerLeft', (data) => {
      setRedTeam(prev => prev.filter(p => p.id !== data.playerId))
      setBlueTeam(prev => prev.filter(p => p.id !== data.playerId))
    })

    socket.on('tugGameStarted', (data) => {
      setGameStatus('countdown')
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

    socket.on('tugRopeUpdate', (data) => {
      setRopePosition(data.position)
    })

    socket.on('tugTimeUpdate', (data) => {
      setTimeLeft(data.timeLeft)
    })

    socket.on('tugGameEnded', (data) => {
      setGameStatus('ended')
      setWinner(data.winner)
      // 播放欢呼声
      if (cheerAudioRef.current) {
        cheerAudioRef.current.play()
      }
    })

    socket.on('tugGameReset', () => {
      navigate('/tug-of-war')
    })

    return () => {
      socket.off('tugPlayerJoined')
      socket.off('tugPlayerLeft')
      socket.off('tugGameStarted')
      socket.off('tugRopeUpdate')
      socket.off('tugTimeUpdate')
      socket.off('tugGameEnded')
      socket.off('tugGameReset')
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
    if (redTeam.length < 1 || blueTeam.length < 1) {
      alert('每队至少需要1名玩家！')
      return
    }
    socket.emit('tugStartGame')
  }

  const handleResetGame = () => {
    socket.emit('tugResetGame')
  }

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="min-h-screen bg-squid-dark relative overflow-hidden">
      {/* 音效 */}
      <audio ref={cheerAudioRef} src="/sounds/cheer.mp3" preload="auto" />

      {/* 背景 */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-0 w-1/2 h-full bg-gradient-to-r from-red-600/30 to-transparent" />
        <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-blue-600/30 to-transparent" />
      </div>

      <div className="relative z-10 h-screen flex flex-col">
        {/* 顶部状态栏 */}
        <div className="p-4 flex justify-between items-center">
          <div className="text-white">
            <span className="text-red-400 font-bold">🔴 红队: {redTeam.length}人</span>
          </div>
          <div className="text-center">
            {gameStatus === 'playing' && (
              <div className="text-4xl font-black text-white">{formatTime(timeLeft)}</div>
            )}
            {gameStatus === 'waiting' && (
              <div className="text-white/60">等待玩家加入...</div>
            )}
          </div>
          <div className="text-white">
            <span className="text-blue-400 font-bold">蓝队: {blueTeam.length}人 🔵</span>
          </div>
        </div>

        {/* 主游戏区域 */}
        <div className="flex-1 flex flex-col items-center justify-center px-4">
          {/* 等待界面 */}
          {gameStatus === 'waiting' && (
            <motion.div 
              className="text-center w-full max-w-2xl"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <h2 className="text-3xl font-black text-white mb-6">扫码加入游戏</h2>
              
              {/* 二维码 */}
              {qrCode && (
                <div className="bg-white p-4 rounded-2xl inline-block mb-4">
                  <img src={qrCode} alt="QR Code" className="w-48 h-48" />
                </div>
              )}
              
              <p className="text-white/60 mb-2">或访问</p>
              <p className="text-cyan-400 font-mono mb-8">{mobileUrl}</p>

              {/* 队伍显示 */}
              <div className="grid grid-cols-2 gap-8 mb-8">
                {/* 红队 */}
                <div className="bg-red-600/20 border border-red-500/50 rounded-xl p-4">
                  <h3 className="text-red-400 font-bold text-xl mb-3">🔴 红队</h3>
                  <div className="space-y-2 min-h-[100px]">
                    {redTeam.map(player => (
                      <div key={player.id} className="text-white/80 bg-red-600/30 rounded-lg px-3 py-1">
                        {player.nickname}
                      </div>
                    ))}
                    {redTeam.length === 0 && (
                      <p className="text-white/40 text-sm">等待玩家...</p>
                    )}
                  </div>
                </div>
                
                {/* 蓝队 */}
                <div className="bg-blue-600/20 border border-blue-500/50 rounded-xl p-4">
                  <h3 className="text-blue-400 font-bold text-xl mb-3">🔵 蓝队</h3>
                  <div className="space-y-2 min-h-[100px]">
                    {blueTeam.map(player => (
                      <div key={player.id} className="text-white/80 bg-blue-600/30 rounded-lg px-3 py-1">
                        {player.nickname}
                      </div>
                    ))}
                    {blueTeam.length === 0 && (
                      <p className="text-white/40 text-sm">等待玩家...</p>
                    )}
                  </div>
                </div>
              </div>

              {/* 开始按钮 */}
              <button
                className="btn-squid text-xl px-12"
                onClick={handleStartGame}
                disabled={redTeam.length < 1 || blueTeam.length < 1}
              >
                开始拔河！
              </button>
            </motion.div>
          )}

          {/* 倒计时 */}
          {gameStatus === 'countdown' && countdown > 0 && (
            <motion.div 
              className="text-center"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
            >
              <motion.div
                className="text-9xl font-black text-white"
                key={countdown}
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
              >
                {countdown}
              </motion.div>
              <p className="text-white/60 text-2xl mt-4">准备摇晃！</p>
            </motion.div>
          )}

          {/* 游戏中 - 拔河绳子 */}
          {(gameStatus === 'playing' || gameStatus === 'ended') && (
            <div className="w-full max-w-6xl">
              {/* 队伍标识 */}
              <div className="flex justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-red-400 font-bold text-xl">🔴 红队 ({redTeam.length}人)</span>
                </div>
                <div className="text-white/60 text-sm">
                  双方摇晃抵消，多出的次数拉动绳子
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-blue-400 font-bold text-xl">蓝队 ({blueTeam.length}人) 🔵</span>
                </div>
              </div>

              {/* 拔河场地 - 扩大 */}
              <div className="relative h-60 bg-gradient-to-r from-red-900/50 via-transparent to-blue-900/50 rounded-2xl border-4 border-white/20 overflow-hidden">
                {/* 中线 */}
                <div className="absolute top-0 bottom-0 left-1/2 w-1 bg-white/50 -translate-x-1/2" />
                
                {/* 获胜区域标记 */}
                <div className="absolute top-0 bottom-0 left-0 w-8 bg-red-500/30 border-r-2 border-red-500" />
                <div className="absolute top-0 bottom-0 right-0 w-8 bg-blue-500/30 border-l-2 border-blue-500" />

                {/* 绳子 */}
                <motion.div 
                  className="absolute top-1/2 -translate-y-1/2 w-full h-8"
                  animate={{ x: `${ropePosition * 3}px` }}
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                >
                  {/* 绳子本体 */}
                  <div className="absolute top-1/2 -translate-y-1/2 w-full h-4 bg-gradient-to-r from-amber-700 via-amber-600 to-amber-700 rounded-full shadow-lg" 
                       style={{ 
                         backgroundImage: 'repeating-linear-gradient(90deg, #92400e 0px, #b45309 10px, #92400e 20px)',
                       }}
                  />
                  
                  {/* 中间标记 */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 bg-yellow-400 rounded-full border-4 border-yellow-600 shadow-lg" />
                </motion.div>

                {/* 红队小人 */}
                <div className="absolute left-4 top-1/2 -translate-y-1/2 flex gap-1">
                  {redTeam.slice(0, 5).map((_, i) => (
                    <motion.div 
                      key={i} 
                      className="text-2xl"
                      animate={{ x: gameStatus === 'playing' ? [0, -5, 0] : 0 }}
                      transition={{ repeat: Infinity, duration: 0.3, delay: i * 0.1 }}
                    >
                      🏃
                    </motion.div>
                  ))}
                </div>

                {/* 蓝队小人 */}
                <div className="absolute right-4 top-1/2 -translate-y-1/2 flex gap-1">
                  {blueTeam.slice(0, 5).map((_, i) => (
                    <motion.div 
                      key={i} 
                      className="text-2xl transform -scale-x-100"
                      animate={{ x: gameStatus === 'playing' ? [0, 5, 0] : 0 }}
                      transition={{ repeat: Infinity, duration: 0.3, delay: i * 0.1 }}
                    >
                      🏃
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* 分数显示 */}
              <div className="flex justify-center mt-4">
                <div className={`text-2xl font-bold ${ropePosition < 0 ? 'text-red-400' : ropePosition > 0 ? 'text-blue-400' : 'text-white/60'}`}>
                  {ropePosition < 0 ? `红队领先 ${Math.abs(ropePosition).toFixed(0)}` : 
                   ropePosition > 0 ? `蓝队领先 ${ropePosition.toFixed(0)}` : '势均力敌！'}
                </div>
              </div>
            </div>
          )}

          {/* 游戏结束 */}
          {gameStatus === 'ended' && (
            <motion.div 
              className="text-center mt-8"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className={`text-6xl font-black mb-4 ${winner === 'red' ? 'text-red-400' : winner === 'blue' ? 'text-blue-400' : 'text-yellow-400'}`}>
                {winner === 'red' ? '🔴 红队获胜！' : winner === 'blue' ? '🔵 蓝队获胜！' : '🤝 平局！'}
              </div>
              <button
                className="btn-squid text-xl px-12 mt-4"
                onClick={handleResetGame}
              >
                再来一局
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}

export default TugGame
