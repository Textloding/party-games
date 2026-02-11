import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'

function RaceHome() {
  const navigate = useNavigate()
  const [laps, setLaps] = useState(3) // 圈数
  const [itemsEnabled, setItemsEnabled] = useState(true) // 是否启用道具

  const handleStartGame = () => {
    navigate('/racing/game', { 
      state: { laps, itemsEnabled } 
    })
  }

  const items = [
    { icon: '🚀', name: '加速', desc: '短暂加速冲刺' },
    { icon: '🍌', name: '香蕉皮', desc: '放置陷阱让后车打滑' },
    { icon: '❄️', name: '冰冻', desc: '冻结前方玩家1秒' },
    { icon: '🛡️', name: '护盾', desc: '抵挡一次攻击' },
    { icon: '⚡', name: '闪电', desc: '让所有前方玩家减速' },
  ]

  return (
    <div className="min-h-screen bg-squid-dark relative overflow-hidden">
      {/* 背景 - 赛道主题 */}
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900" />
        {/* 赛道线条 */}
        <div className="absolute inset-0 opacity-10">
          {[...Array(10)].map((_, i) => (
            <div 
              key={i}
              className="absolute h-full w-1 bg-white"
              style={{ left: `${10 + i * 10}%` }}
            />
          ))}
        </div>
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
          <div className="text-6xl mb-4">🏎️</div>
          <h1 className="text-4xl md:text-5xl font-black text-white mb-2">
            道具赛车
          </h1>
          <p className="text-white/60">Item Racing</p>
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
              <span className="text-green-500">1.</span>
              <span><strong>摇晃手机</strong>或<strong>连续点击</strong>加速赛车</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-green-500">2.</span>
              <span>撞到<strong>道具箱</strong>获得随机道具</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-green-500">3.</span>
              <span>点击<strong>道具按钮</strong>使用道具攻击对手</span>
            </p>
            <p className="flex items-start gap-2">
              <span className="text-green-500">4.</span>
              <span>最先完成所有圈数的玩家获胜！</span>
            </p>
          </div>
        </motion.div>

        {/* 道具介绍 */}
        {itemsEnabled && (
          <motion.div 
            className="card-squid mb-6 max-w-lg mx-auto"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <h3 className="text-xl font-bold text-white mb-4 text-center">📦 道具一览</h3>
            <div className="grid grid-cols-5 gap-2">
              {items.map((item, i) => (
                <div key={i} className="text-center group relative">
                  <div className="text-3xl mb-1 transform group-hover:scale-125 transition-transform cursor-help">
                    {item.icon}
                  </div>
                  <p className="text-white/60 text-xs">{item.name}</p>
                  {/* 悬停提示 */}
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-black/90 rounded text-xs text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {item.desc}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {/* 设置 */}
        <motion.div 
          className="card-squid max-w-lg mx-auto w-full"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          {/* 圈数 */}
          <div className="mb-6">
            <h3 className="text-xl font-bold text-white mb-4 text-center">🏁 比赛圈数</h3>
            <div className="flex items-center justify-center gap-4">
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setLaps(Math.max(1, laps - 1))}
              >
                -
              </button>
              <span className="text-3xl font-bold text-green-400 w-16 text-center">{laps}</span>
              <button
                className="w-10 h-10 bg-white/20 hover:bg-white/30 rounded-lg text-white font-bold text-xl transition-colors"
                onClick={() => setLaps(Math.min(10, laps + 1))}
              >
                +
              </button>
            </div>
            <div className="flex justify-center gap-2 mt-3">
              {[1, 3, 5, 7].map((l) => (
                <button
                  key={l}
                  className={`px-3 py-1 rounded-lg text-sm transition-colors ${
                    laps === l 
                      ? 'bg-green-500 text-white' 
                      : 'bg-white/10 text-white/60 hover:bg-white/20'
                  }`}
                  onClick={() => setLaps(l)}
                >
                  {l}圈
                </button>
              ))}
            </div>
          </div>

          {/* 道具开关 */}
          <div className="mb-8">
            <div className="flex items-center justify-center gap-4">
              <span className="text-white/80">道具模式</span>
              <button
                className={`w-14 h-8 rounded-full transition-colors relative ${
                  itemsEnabled ? 'bg-green-500' : 'bg-white/20'
                }`}
                onClick={() => setItemsEnabled(!itemsEnabled)}
              >
                <div className={`absolute top-1 w-6 h-6 bg-white rounded-full transition-transform ${
                  itemsEnabled ? 'translate-x-7' : 'translate-x-1'
                }`} />
              </button>
            </div>
            <p className="text-white/40 text-xs text-center mt-2">
              {itemsEnabled ? '道具已启用 - 可以使用道具攻击对手' : '道具已禁用 - 纯粹竞速'}
            </p>
          </div>

          {/* 开始按钮 */}
          <button
            className="btn-squid w-full text-xl"
            onClick={handleStartGame}
          >
            🏎️ 创建房间
          </button>
        </motion.div>
      </div>
    </div>
  )
}

export default RaceHome
