import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'

function TugHome() {
  const navigate = useNavigate()
  const [duration, setDuration] = useState(30) // 游戏时长（秒）
  const [targetScore, setTargetScore] = useState(100) // 目标分数

  const handleStartGame = () => {
    navigate('/tug-of-war/game', { 
      state: { duration, targetScore } 
    })
  }

  return (
    <div className="min-h-screen bg-squid-dark relative overflow-hidden">
      {/* 背景 - 拔河主题 */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-0 w-1/2 h-full bg-gradient-to-r from-red-600/20 to-transparent" />
        <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-blue-600/20 to-transparent" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-full bg-white/10" />
      </div>

      <div className="absolute inset-0 scanlines opacity-20 pointer-events-none" />

      <div className="relative z-10 container mx-auto px-4 py-8 min-h-screen flex flex-col">
        {/* 返回按钮 */}
        <motion.button
          className="self-start mb-6 text-white/60 hover:text-white flex items-center gap-2 transition-colors"
          onClick={() => navigate('/')}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          ← 返回游戏选择
        </motion.button>

        {/* 标题 */}
        <motion.div 
          className="text-center mb-8"
          initial={{ opacity: 0, y: -30 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex justify-center items-center gap-4 mb-4">
            <span className="text-5xl">🔴</span>
            <span className="text-6xl">💪</span>
            <span className="text-5xl">🔵</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-black text-white mb-2">
            摇晃拔河
          </h1>
          <p className="text-white/60">Shake Tug of War</p>
        </motion.div>

        {/* 游戏说明 */}
        <motion.div 
          className="card-squid mb-6 max-w-lg mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h3 className="text-xl font-bold text-white mb-4 text-center">🎮 游戏规则</h3>
          <div className="space-y-3 text-white/70">
            <p className="flex items-start gap-2">
              <span className="text-red-500">1.</span>
              玩家分成 <span className="text-red-400 font-bold">红队</span> 和 <span className="text-blue-400 font-bold">蓝队</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-red-500">2.</span>
              疯狂摇晃手机为你的队伍增加力量！
            </p>
            <p className="flex items-start gap-2">
              <span className="text-red-500">3.</span>
              绳子中间的标记被拉到一方即获胜
            </p>
            <p className="flex items-start gap-2">
              <span className="text-red-500">4.</span>
              时间结束时，绳子在哪边，哪队获胜！
            </p>
          </div>
        </motion.div>

        {/* 设置 */}
        <motion.div 
          className="card-squid max-w-lg mx-auto w-full"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          {/* 游戏时长 */}
          <div className="mb-6">
            <h3 className="text-xl font-bold text-white mb-4 text-center">⏱️ 游戏时长</h3>
            <div className="flex items-center justify-center gap-4">
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setDuration(Math.max(10, duration - 10))}
              >
                -
              </button>
              <span className="text-3xl font-bold text-cyan-400 w-20 text-center">{duration}秒</span>
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setDuration(Math.min(120, duration + 10))}
              >
                +
              </button>
            </div>
            <div className="flex justify-center gap-2 mt-3">
              {[15, 30, 45, 60].map((t) => (
                <button
                  key={t}
                  className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                    duration === t 
                      ? 'bg-cyan-500 text-white' 
                      : 'bg-white/10 text-white/60 hover:bg-white/20'
                  }`}
                  onClick={() => setDuration(t)}
                >
                  {t}秒
                </button>
              ))}
            </div>
          </div>

          {/* 目标分数 */}
          <div className="mb-8">
            <h3 className="text-xl font-bold text-white mb-4 text-center">🎯 获胜距离</h3>
            <div className="flex items-center justify-center gap-4">
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setTargetScore(Math.max(25, targetScore - 25))}
              >
                -
              </button>
              <input
                type="number"
                min="25"
                value={targetScore}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 25
                  setTargetScore(Math.max(25, val))
                }}
                className="w-24 px-2 py-1 bg-white/10 border border-white/20 rounded-lg text-center text-3xl font-bold text-yellow-400 focus:outline-none focus:border-yellow-400"
              />
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setTargetScore(targetScore + 25)}
              >
                +
              </button>
            </div>
            <div className="flex justify-center gap-2 mt-3">
              {[50, 100, 200, 500, 1000].map((t) => (
                <button
                  key={t}
                  className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                    targetScore === t 
                      ? 'bg-yellow-500 text-white' 
                      : 'bg-white/10 text-white/60 hover:bg-white/20'
                  }`}
                  onClick={() => setTargetScore(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <p className="text-white/40 text-xs text-center mt-2">绳子移动此距离即可获胜（可自由输入）</p>
          </div>

          {/* 开始按钮 */}
          <button
            className="btn-squid w-full text-xl"
            onClick={handleStartGame}
          >
            🎮 创建房间
          </button>
        </motion.div>
      </div>
    </div>
  )
}

export default TugHome
