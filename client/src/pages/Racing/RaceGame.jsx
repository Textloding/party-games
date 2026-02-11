import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import socket from '../../socket'

function RaceGame() {
  const location = useLocation()
  const navigate = useNavigate()
  const { laps = 3, itemsEnabled = true } = location.state || {}
  
  const [gameStatus, setGameStatus] = useState('waiting')
  const [players, setPlayers] = useState([])
  const [qrCode, setQrCode] = useState('')
  const [mobileUrl, setMobileUrl] = useState('')
  const [countdown, setCountdown] = useState(3)
  const [rankings, setRankings] = useState([])
  
  const canvasRef = useRef(null)
  const audioRef = useRef(null)

  // 赛道配置 - 扩大场地
  const trackConfig = {
    centerX: 500,
    centerY: 350,
    radiusX: 420,
    radiusY: 280,
    width: 100
  }

  // 获取二维码
  useEffect(() => {
    fetch('/api/race-qrcode')
      .then(res => res.json())
      .then(data => {
        setQrCode(data.qrcode)
        setMobileUrl(data.url)
      })
      .catch(err => console.error('获取二维码失败:', err))
  }, [])

  // 设置游戏配置
  useEffect(() => {
    socket.emit('raceSetConfig', { laps, itemsEnabled })
  }, [laps, itemsEnabled])

  // Socket事件监听
  useEffect(() => {
    socket.on('racePlayerJoined', (data) => {
      setPlayers(prev => [...prev, data])
    })

    socket.on('racePlayerLeft', (data) => {
      setPlayers(prev => prev.filter(p => p.id !== data.playerId))
    })

    socket.on('raceGameStarted', () => {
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

    socket.on('raceUpdate', (data) => {
      setPlayers(data.players)
    })

    socket.on('racePlayerFinished', (data) => {
      setRankings(prev => [...prev, data])
    })

    socket.on('raceGameEnded', (data) => {
      setGameStatus('ended')
      setRankings(data.rankings)
    })

    socket.on('raceGameReset', () => {
      navigate('/racing')
    })

    return () => {
      socket.off('racePlayerJoined')
      socket.off('racePlayerLeft')
      socket.off('raceGameStarted')
      socket.off('raceUpdate')
      socket.off('racePlayerFinished')
      socket.off('raceGameEnded')
      socket.off('raceGameReset')
    }
  }, [navigate])

  // 绘制赛道
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      
      // 绘制赛道背景
      ctx.fillStyle = '#1a1a2e'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      
      // 绘制草地
      ctx.fillStyle = '#2d5a27'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      
      // 绘制外圈赛道
      ctx.beginPath()
      ctx.ellipse(trackConfig.centerX, trackConfig.centerY, 
                  trackConfig.radiusX + trackConfig.width/2, 
                  trackConfig.radiusY + trackConfig.width/2, 
                  0, 0, Math.PI * 2)
      ctx.fillStyle = '#444'
      ctx.fill()
      
      // 绘制内圈（草地）
      ctx.beginPath()
      ctx.ellipse(trackConfig.centerX, trackConfig.centerY, 
                  trackConfig.radiusX - trackConfig.width/2, 
                  trackConfig.radiusY - trackConfig.width/2, 
                  0, 0, Math.PI * 2)
      ctx.fillStyle = '#2d5a27'
      ctx.fill()
      
      // 绘制赛道线
      ctx.setLineDash([20, 20])
      ctx.beginPath()
      ctx.ellipse(trackConfig.centerX, trackConfig.centerY, 
                  trackConfig.radiusX, trackConfig.radiusY, 
                  0, 0, Math.PI * 2)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.setLineDash([])
      
      // 绘制起点/终点线
      const startX = trackConfig.centerX + trackConfig.radiusX
      ctx.fillStyle = '#fff'
      ctx.fillRect(startX - 5, trackConfig.centerY - trackConfig.width/2, 10, trackConfig.width)
      
      // 绘制格子旗图案
      const squareSize = 10
      for (let i = 0; i < trackConfig.width / squareSize; i++) {
        for (let j = 0; j < 1; j++) {
          if ((i + j) % 2 === 0) {
            ctx.fillStyle = '#000'
            ctx.fillRect(startX - 5 + j * squareSize, 
                        trackConfig.centerY - trackConfig.width/2 + i * squareSize, 
                        squareSize, squareSize)
          }
        }
      }
      
      // 绘制道具箱位置
      if (itemsEnabled && gameStatus === 'playing') {
        const itemBoxPositions = [0.25, 0.5, 0.75]
        itemBoxPositions.forEach(pos => {
          const angle = pos * Math.PI * 2
          const x = trackConfig.centerX + Math.cos(angle) * trackConfig.radiusX
          const y = trackConfig.centerY + Math.sin(angle) * trackConfig.radiusY
          
          ctx.fillStyle = '#ffd700'
          ctx.fillRect(x - 15, y - 15, 30, 30)
          ctx.strokeStyle = '#ff8c00'
          ctx.lineWidth = 3
          ctx.strokeRect(x - 15, y - 15, 30, 30)
          ctx.fillStyle = '#000'
          ctx.font = '16px Arial'
          ctx.textAlign = 'center'
          ctx.fillText('?', x, y + 5)
        })
      }
      
      // 绘制玩家
      players.forEach((player, index) => {
        const progress = player.progress || 0
        const angle = (progress % 1) * Math.PI * 2 - Math.PI / 2
        const x = trackConfig.centerX + Math.cos(angle) * trackConfig.radiusX
        const y = trackConfig.centerY + Math.sin(angle) * trackConfig.radiusY
        
        // 赛车身体
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle + Math.PI / 2)
        
        // 车身
        ctx.fillStyle = player.color || '#ff0000'
        ctx.beginPath()
        ctx.moveTo(0, -15)
        ctx.lineTo(-10, 15)
        ctx.lineTo(10, 15)
        ctx.closePath()
        ctx.fill()
        
        // 车窗
        ctx.fillStyle = '#333'
        ctx.beginPath()
        ctx.moveTo(0, -8)
        ctx.lineTo(-6, 5)
        ctx.lineTo(6, 5)
        ctx.closePath()
        ctx.fill()
        
        ctx.restore()
        
        // 玩家名称
        ctx.fillStyle = '#fff'
        ctx.font = 'bold 12px Arial'
        ctx.textAlign = 'center'
        ctx.fillText(player.nickname || `P${index + 1}`, x, y - 25)
        
        // 道具显示
        if (player.item && itemsEnabled) {
          ctx.font = '16px Arial'
          ctx.fillText(player.item.icon, x + 20, y - 10)
        }
        
        // 效果显示
        if (player.effect) {
          if (player.effect === 'frozen') {
            ctx.fillStyle = 'rgba(0, 200, 255, 0.5)'
            ctx.beginPath()
            ctx.arc(x, y, 20, 0, Math.PI * 2)
            ctx.fill()
          } else if (player.effect === 'boost') {
            ctx.strokeStyle = '#ff6600'
            ctx.lineWidth = 3
            ctx.beginPath()
            ctx.moveTo(x - 15, y + 20)
            ctx.lineTo(x, y + 35)
            ctx.lineTo(x + 15, y + 20)
            ctx.stroke()
          }
        }
      })
      
      requestAnimationFrame(draw)
    }
    
    draw()
  }, [players, gameStatus, itemsEnabled])

  const handleStartGame = () => {
    if (players.length < 1) {
      alert('至少需要1名玩家！')
      return
    }
    socket.emit('raceStartGame')
  }

  const handleResetGame = () => {
    socket.emit('raceResetGame')
  }

  return (
    <div className="min-h-screen bg-gray-900 relative overflow-hidden">
      <div className="relative z-10 h-screen flex flex-col">
        {/* 顶部状态栏 */}
        <div className="p-4 flex justify-between items-center bg-black/50">
          <div className="text-white">
            <span className="text-green-400 font-bold">🏎️ 玩家: {players.length}人</span>
          </div>
          <div className="text-center">
            <div className="text-white/60 text-sm">
              {laps}圈 | {itemsEnabled ? '道具模式' : '竞速模式'}
            </div>
          </div>
          <div className="text-white">
            {gameStatus === 'playing' && (
              <span className="text-yellow-400">比赛进行中</span>
            )}
          </div>
        </div>

        {/* 主游戏区域 */}
        <div className="flex-1 flex items-center justify-center p-4">
          {/* 等待界面 */}
          {gameStatus === 'waiting' && (
            <motion.div 
              className="text-center w-full max-w-2xl"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <h2 className="text-3xl font-black text-white mb-6">扫码加入比赛</h2>
              
              {qrCode && (
                <div className="bg-white p-4 rounded-2xl inline-block mb-4">
                  <img src={qrCode} alt="QR Code" className="w-48 h-48" />
                </div>
              )}
              
              <p className="text-white/60 mb-2">或访问</p>
              <p className="text-cyan-400 font-mono mb-8">{mobileUrl}</p>

              {/* 玩家列表 */}
              <div className="bg-white/10 rounded-xl p-4 mb-8">
                <h3 className="text-white font-bold mb-3">已加入的车手</h3>
                <div className="flex flex-wrap justify-center gap-3">
                  {players.map(player => (
                    <div 
                      key={player.id} 
                      className="flex items-center gap-2 bg-white/10 rounded-lg px-3 py-2"
                    >
                      <div 
                        className="w-4 h-4 rounded-full"
                        style={{ backgroundColor: player.color }}
                      />
                      <span className="text-white">{player.nickname}</span>
                    </div>
                  ))}
                  {players.length === 0 && (
                    <p className="text-white/40">等待玩家加入...</p>
                  )}
                </div>
              </div>

              <button
                className="btn-squid text-xl px-12"
                onClick={handleStartGame}
                disabled={players.length < 1}
              >
                🏁 开始比赛！
              </button>
            </motion.div>
          )}

          {/* 倒计时 */}
          {gameStatus === 'countdown' && countdown > 0 && (
            <motion.div 
              className="absolute inset-0 bg-black/80 flex items-center justify-center z-50"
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

          {/* 游戏画布 */}
          {(gameStatus === 'playing' || gameStatus === 'ended') && (
            <div className="relative">
              <canvas 
                ref={canvasRef} 
                width={1000} 
                height={700}
                className="rounded-xl border-4 border-white/20"
              />
              
              {/* 排行榜 */}
              <div className="absolute top-4 right-4 bg-black/70 rounded-lg p-3 min-w-[150px]">
                <h4 className="text-white font-bold text-sm mb-2">🏆 排名</h4>
                {players
                  .sort((a, b) => (b.progress || 0) - (a.progress || 0))
                  .map((player, i) => (
                    <div key={player.id} className="flex items-center gap-2 text-sm mb-1">
                      <span className={`font-bold ${i === 0 ? 'text-yellow-400' : 'text-white/60'}`}>
                        {i + 1}.
                      </span>
                      <div 
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: player.color }}
                      />
                      <span className="text-white/80">{player.nickname}</span>
                      <span className="text-white/40 text-xs ml-auto">
                        圈{Math.floor(player.progress || 0) + 1}
                      </span>
                    </div>
                  ))
                }
              </div>

              {/* 完赛玩家 */}
              {rankings.length > 0 && (
                <div className="absolute top-4 left-4 bg-black/70 rounded-lg p-3">
                  <h4 className="text-white font-bold text-sm mb-2">🏁 完赛</h4>
                  {rankings.map((player, i) => (
                    <div key={player.id} className="flex items-center gap-2 text-sm mb-1">
                      <span className={`font-bold ${
                        i === 0 ? 'text-yellow-400' : 
                        i === 1 ? 'text-gray-300' : 
                        i === 2 ? 'text-amber-600' : 'text-white/60'
                      }`}>
                        #{i + 1}
                      </span>
                      <span className="text-white">{player.nickname}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 游戏结束 */}
          {gameStatus === 'ended' && (
            <motion.div 
              className="absolute inset-0 bg-black/80 flex items-center justify-center z-40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <div className="text-center">
                <div className="text-6xl mb-4">🏆</div>
                <h2 className="text-4xl font-black text-yellow-400 mb-4">
                  比赛结束！
                </h2>
                {rankings[0] && (
                  <p className="text-2xl text-white mb-6">
                    冠军: <span className="text-yellow-400">{rankings[0].nickname}</span>
                  </p>
                )}
                <button
                  className="btn-squid text-xl px-12"
                  onClick={handleResetGame}
                >
                  再来一局
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  )
}

export default RaceGame
